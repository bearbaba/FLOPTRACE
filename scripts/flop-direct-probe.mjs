#!/usr/bin/env node
// FLOPTRACE - Testnet discovery only. No wallet, no signer, no transaction.
const GENESIS='0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800';
const CATALOG='https://gateway.testnet.flop.network/v1/models';
const INDEX='https://flopmesh.com/api/session-offers'; // Third party, NOT FLOP Labs
const RPC='https://testnet.flop.network/';
const UNIT=10n**18n;
const HASH=/^0x[0-9a-f]{64}$/i;
const SIGNATURE=/^0x[0-9a-f]{128}$/i;
const SS58=/^[1-9A-HJ-NP-Za-km-z]{42,60}$/;

export function amount(raw) {
  if(typeof raw!=='string'||!/^(?:0|[1-9]\d{0,18})(?:\.\d{1,18})?$/.test(raw))throw Error('Invalid FLOP decimal amount');
  const parts=raw.split('.');
  return BigInt(parts[0])*UNIT+BigInt((parts[1]||'').padEnd(18,'0'));
}
export function format(raw) {
  const n=BigInt(raw),d=(n%UNIT).toString().padStart(18,'0').replace(/0+$/,'');
  return String(n/UNIT)+(d?'.'+d:'');
}
function uint(x){
  return typeof x==='string'&&/^(?:0|[1-9]\d{0,39})$/.test(x)?BigInt(x):null;
}
function endpoint(raw){
  if(typeof raw!=='string')return false;
  try {
    const u=new URL(raw),h=u.hostname.toLowerCase();
    return u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&!u.port&&!u.search&&u.pathname==='/' &&
      h.includes('.')&&!h.endsWith('.local')&&!h.endsWith('.internal')&&h!=='localhost'&&
      !/^\d+\.\d+\.\d+\.\d+$/.test(h)&&!h.includes(':');
  }catch{return false;}
}
export function inspect(catalogue,index,{budget='1',model='qwen/qwen3-8b',head}={}) {
  const limit=amount(budget);
  const item=catalogue?.data?.find(x=>x?.id===model)?.['x-flop'];
  if(!HASH.test(item?.model_hash||'')||!Number.isInteger(item?.precision))return {status:'MODEL_IDENTITY_UNVERIFIED',candidates:[]};
  if(!Array.isArray(index?.data))return {status:'INDEX_UNAVAILABLE',candidates:[]};
  if(typeof head!=='bigint'||head<0n)return {status:'HEAD_UNVERIFIED',candidates:[]};
  const candidates=[];
  for(const row of index.data.slice(0,500)) {
    const o=row?.offer;
    if(!o)continue;
    const escrow=uint(o.minEscrow),expiry=uint(o.expiry),nonce=uint(o.nonce);
    if(!escrow||!expiry||nonce===null||expiry<=head)continue;
    if(o.modelHash?.toLowerCase()!==item.model_hash.toLowerCase()||o.precision!==item.precision)continue;
    if(!SS58.test(o.miner||'')||!HASH.test(o.enclaveKey||'')||!SIGNATURE.test(row.minerSignature||''))continue;
    if(!endpoint(row.endpoint)||row.routable!==true||row.capacity_fits!==true||!(row.capacity_free_slots>0))continue;
    if(!Number.isInteger(o.maxTurns)||o.maxTurns<1||!Number.isInteger(o.reattestEvery)||o.reattestEvery<1)continue;
    const duration=uint(o.maxDuration);
    if(!duration||duration>100000n)continue;
    candidates.push({miner:o.miner,endpoint:row.endpoint,minimumFlop:format(escrow),expiryBlock:o.expiry,
      affordable:escrow<=limit,signatureVerified:false,endpointProofVerified:false});
  }
  candidates.sort((a,b)=>amount(a.minimumFlop)<amount(b.minimumFlop)?-1:amount(a.minimumFlop)>amount(b.minimumFlop)?1:0);
  return {status:candidates.length?'OFFERS_UNVERIFIED':'NO_MATCHING_OFFERS',examined:Math.min(index.data.length,500),
    candidateCount:candidates.length,affordable:candidates.filter(x=>x.affordable).length,candidates:candidates.slice(0,10)};
}
async function json(url,options={},request=fetch) {
  const res=await request(url,{redirect:'error',signal:AbortSignal.timeout(6500),...options});
  if(!res?.ok)throw Error('Upstream HTTP '+(res?.status||'unknown'));
  const body=await res.text();
  if(body.length>1500000)throw Error('Response too large');
  return JSON.parse(body);
}
async function rpc(method,params,request) {
  const r=await json(RPC,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})},request);
  if(r?.id!==1||r.error||r.result===undefined)throw Error('RPC response invalid');
  return r.result;
}
export async function run({budget='1',model='qwen/qwen3-8b',request=fetch}={}) {
  amount(budget);
  if(!/^[a-zA-Z0-9._/-]{3,120}$/.test(model))throw Error('Model invalid');
  const [g,h,c,o]=await Promise.allSettled([rpc('chain_getBlockHash',[0],request),
    rpc('chain_getHeader',[],request),json(CATALOG,{method:'GET'},request),json(INDEX,{method:'GET'},request)]);
  const genesisVerified=g.status==='fulfilled'&&String(g.value).toLowerCase()===GENESIS;
  const block=h.status==='fulfilled'?h.value?.number:null;
  const head=typeof block==='string'&&/^0x[0-9a-f]+$/i.test(block)?BigInt(block):null;
  const discovery=genesisVerified?inspect(c.status==='fulfilled'?c.value:null,o.status==='fulfilled'?o.value:null,{budget,model,head}):
    {status:'GENESIS_UNVERIFIED',candidates:[]};
  return {network:'testnet',mode:'READ_ONLY',checkedAt:new Date().toISOString(),
    origins:{catalogue:CATALOG,indexer:INDEX,rpc:RPC},rpcGenesisVerified:genesisVerified,
    catalogueReachable:c.status==='fulfilled',indexerReachable:o.status==='fulfilled',
    headFinalized:false,discovery,signatureVerified:false,minerEndpointVerified:false,
    inferenceVerified:false,settlementVerified:false,voucherVerified:false,
    safeToFund:false,transactionBroadcast:false};
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href) {
  const args=process.argv.slice(2);
  if(args.length%2||args.some((x,i)=>i%2===0&&!['--max-flop','--model'].includes(x))){
    console.error('Usage: node scripts/flop-direct-probe.mjs [--max-flop 1] [--model qwen/qwen3-8b]');
    process.exitCode=2;
  } else {
    let budget='1',model='qwen/qwen3-8b';
    for(let i=0;i<args.length;i+=2){if(args[i]==='--max-flop')budget=args[i+1];else model=args[i+1];}
    run({budget,model}).then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{console.error(e.message);process.exitCode=2;});
  }
}
