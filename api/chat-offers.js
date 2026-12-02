// FLOPTRACE community chat: read-only miner offer discovery.
// NO wallet, signer, prompt forwarding, session opening, or paid inference.
const RPC='https://testnet.flop.network/';
const MODELS='https://gateway.testnet.flop.network/v1/models';
const INDEX='https://flopmesh.com/api/session-offers'; // Independent, not FLOP Labs.
const GENESIS='0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800';
const SCALE=10n**18n;
const HASH=/^0x[0-9a-f]{64}$/i;
const SIG=/^0x[0-9a-f]{128}$/i;
const SS58=/^5[1-9A-HJ-NP-Za-km-z]{45,50}$/;
const {hostAllowed,reviewedOperatorMiner,OPERATOR_INDEX}=require('../lib/miner-hosts.cjs');
const MODEL=/^[a-z0-9./_-]{3,100}$/i;
function decimalUnits(x) {
  if(typeof x!=='string'||!/^(0|[1-9]\d{0,38})$/.test(x))return null;
  return BigInt(x);
}
function decimal(n){
  const whole=n/SCALE,frac=String(n%SCALE).padStart(18,'0').replace(/0+$/,'');
  return whole.toString()+(frac?'.'+frac:'');
}
function safeUrl(value){
  try {
    const url=new URL(value);
    if(url.protocol!=='https:'||url.username||url.password||url.hash||url.search||url.port||url.pathname!=='/')return false;
    const host=url.hostname.toLowerCase();
    return host.includes('.')&&!host.endsWith('.local')&&!host.endsWith('.internal')&&!host.endsWith('.onion')&&!host.endsWith('.test')&&!host.endsWith('.invalid')&&!host.endsWith('.localhost')&&
      !/^\d+\.\d+\.\d+\.\d+$/.test(host)&&!host.includes(':');
  }catch{return false;}
}
async function readJson(url,init={}){
  const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(6500)});
  if(!r.ok)throw Error('upstream '+r.status);
  const text=await r.text();
  if(text.length>1500000)throw Error('response too large');
  return JSON.parse(text);
}
async function rpc(method,params){
  const body=await readJson(RPC,{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
  if(body?.id!==1||body.error||body.result===undefined)throw Error('invalid RPC response');
  return body.result;
}
function parse(catalog,index,head){
  if(!Array.isArray(catalog?.data)||!Array.isArray(index?.data)||!Number.isSafeInteger(head)||head<0)return [];
  const models=new Map();
  for(const row of catalog.data.slice(0,100)){
    const m=row?.['x-flop'];
    if(MODEL.test(row?.id||'')&&HASH.test(m?.model_hash||'')&&Number.isInteger(m?.precision)){
      models.set(m.model_hash.toLowerCase()+':'+m.precision,row.id);
    }
  }
  const results=[],seen=new Set();
  for(const row of index.data.slice(0,250)){
    const o=row?.offer;
    if(!o||!SS58.test(o.miner||'')||!HASH.test(o.modelHash||'')||!HASH.test(o.enclaveKey||'')||!SIG.test(row.minerSignature||''))continue;
    const model=models.get(o.modelHash.toLowerCase()+':'+o.precision);
    const escrow=decimalUnits(o.minEscrow),expiry=decimalUnits(o.expiry),nonce=decimalUnits(o.nonce);
    if(!model||escrow===null||escrow===0n||expiry===null||expiry<=BigInt(head)||nonce===null)continue;
    if(!safeUrl(row.endpoint)||!hostAllowed(row.endpoint)||row.routable!==true||row.capacity_fits!==true||
        !Number.isFinite(row.capacity_free_slots)||row.capacity_free_slots<1)continue;
    const key=o.miner+'|'+o.modelHash+'|'+row.endpoint;
    if(seen.has(key))continue;seen.add(key);
    results.push({miner:o.miner,model,endpoint:row.endpoint,minimumFlop:decimal(escrow),
      minEscrowRaw:o.minEscrow,modelHash:o.modelHash,precision:o.precision,
      enclaveKey:o.enclaveKey,minerSignature:row.minerSignature,offerNonce:String(o.nonce),
      expiryBlock:expiry.toString(),capacityFreeSlots:Math.min(999,Math.floor(row.capacity_free_slots)),
      signatureVerified:false,endpointVerified:false,paymentEnabled:false});
  }
  results.sort((a,b)=>{
    const aVal=decimalToUnits(a.minimumFlop),bVal=decimalToUnits(b.minimumFlop);
    return aVal<bVal?-1:aVal>bVal?1:0;
  });
  return results.slice(0,40);
}
function decimalToUnits(value) {
  const [whole,part='']=value.split('.');
  return BigInt(whole)*SCALE+BigInt(part.padEnd(18,'0'));
}
async function discover(){
  const [genesis,header,catalog,index]=await Promise.allSettled([
    rpc('chain_getBlockHash',[0]),rpc('chain_getHeader',[]),readJson(MODELS),readJson(INDEX)]);
  if(genesis.status!=='fulfilled'||String(genesis.value).toLowerCase()!==GENESIS)
    return {status:'GENESIS_UNVERIFIED',offers:[]};
  const block=header.status==='fulfilled'?header.value?.number:null;
  const head=typeof block==='string'&&/^0x[0-9a-f]+$/i.test(block)?Number(BigInt(block)):null;
  if(!Number.isSafeInteger(head)||catalog.status!=='fulfilled'||index.status!=='fulfilled')
    return {status:'UPSTREAM_UNAVAILABLE',offers:[]};
  return {status:'READ_ONLY',offers:parse(catalog.value,index.value,head),
    observedAt:new Date().toISOString(),headBlock:head,examined:Math.min(index.value?.data?.length||0,250)};
}
async function handler(req,res) {
  res.setHeader('Cache-Control','public, s-maxage=30, stale-while-revalidate=30');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  if(req.method!=='GET')return res.status(405).json({error:'GET only'});
  try{
    const state=await discover();
    return res.status(200).json({...state,source:'third-party-unsigned-view',
      disclaimer:'Miner offers shown use reviewed HTTPS host patterns but have NOT yet been cryptographically verified; read-only discovery never charges a wallet.',
      paymentEnabled:false,chatEnabled:false});
  }catch{return res.status(503).json({status:'UNAVAILABLE',offers:[],paymentEnabled:false,chatEnabled:false});}
}

// An independent miner operator publishes signer-supplied offers in a different
// index format. Never interpret the indexer's assertions as verification.
function parseOperator(catalog,index,head){
 if(!Array.isArray(catalog?.data)||!Array.isArray(index?.data)||!Number.isSafeInteger(head))return [];
 const models=new Map();
 for(const m of catalog.data.slice(0,120)){
  const x=m?.['x-flop'];
  if(MODEL.test(m?.id||'')&&HASH.test(x?.model_hash||'')&&Number.isInteger(x?.precision))
   models.set(x.model_hash.toLowerCase()+':'+x.precision,m.id);
 }
 const out=[],seen=new Set();
 for(const row of index.data.slice(0,40)){
  const o=row?.offer;
  if(!o||!SS58.test(o.miner||'')||!HASH.test(o.modelHash||'')||!HASH.test(o.enclaveKey||'')||
     !SIG.test(row.minerSignature||'')||!reviewedOperatorMiner(row.endpoint,o.miner))continue;
  const model=models.get(o.modelHash.toLowerCase()+':'+o.precision);
  const min=decimalUnits(o.minEscrow),expiry=decimalUnits(o.expiry),nonce=decimalUnits(o.nonce);
  if(!model||min===null||min<=0n||expiry===null||expiry<=BigInt(head)||nonce===null)continue;
  const key=o.miner+'|'+o.modelHash+'|'+row.endpoint;
  if(seen.has(key))continue;seen.add(key);
  // Starter offers for new wallets may say 0.9 FLOP. Established wallets need >=3.5.
  const effectiveMin=min>3500000000000000000n?min:3500000000000000000n;
  out.push({miner:o.miner,model,endpoint:row.endpoint,minimumFlop:decimal(effectiveMin),
    minEscrowRaw:o.minEscrow,modelHash:o.modelHash,precision:o.precision,
    enclaveKey:o.enclaveKey,minerSignature:row.minerSignature,offerNonce:String(o.nonce),
    expiryBlock:expiry.toString(),source:'reviewed-operator',
    signatureVerified:false,endpointVerified:false,paymentEnabled:false});
 }
 return out;
}
async function discoverOperator(){
 const [genesis,header,catalog,index]=await Promise.allSettled([
  rpc('chain_getBlockHash',[0]),rpc('chain_getHeader',[]),readJson(MODELS),
  readJson(OPERATOR_INDEX+'/api/session-offers?limit=20')]);
 if(genesis.status!=='fulfilled'||String(genesis.value).toLowerCase()!==GENESIS)
  return {status:'GENESIS_UNVERIFIED',offers:[]};
 const block=header.status==='fulfilled'?header.value?.number:null;
 const head=typeof block==='string'&&/^0x[0-9a-f]+$/i.test(block)?Number(BigInt(block)):null;
 if(!Number.isSafeInteger(head)||catalog.status!=='fulfilled'||index.status!=='fulfilled')
  return {status:'UPSTREAM_UNAVAILABLE',offers:[]};
 return {status:'READ_ONLY',offers:parseOperator(catalog.value,index.value,head),
  observedAt:new Date().toISOString(),headBlock:head,source:'reviewed-operator'};
}

module.exports=handler;
module.exports.discoverOperator=discoverOperator;
module.exports.parseOperator=parseOperator;
module.exports.parse=parse;
module.exports.discover=discover;
module.exports.decimalToUnits=decimalToUnits;
