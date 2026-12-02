// FLOPTRACE community paid Testnet session relay.
// No keystore, seed phrase or server wallet; all chain signatures require SubWallet approval.
// Only signed offers, finalized on-chain identity and live miner proof can reach payment.
const http=require('node:http');
const {WebSocketServer}=require('ws');
const {randomBytes}=require('node:crypto');
const NET_GENESIS='0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800';
const MAX_FLOP=5000000000000000000n, FEE_RESERVE=100000000000000000n;
const INDEX='https://flopmesh.com',CATALOG='https://gateway.testnet.flop.network/v1/models';
const {hostAllowed,reviewedOperatorMiner,OPERATOR_INDEX}=require('../lib/miner-hosts.cjs');
const SS58=/^5[1-9A-HJ-NP-Za-km-z]{45,50}$/,HEX=/^0x[0-9a-f]{64}$/i,SIG=/^0x[0-9a-f]{128}$/i;
const activeIPs=new Map();
function fromDecimal(v){
 if(typeof v!=='string'||!/^(?:0|[1-9]\d{0,2})(?:\.\d{1,18})?$/.test(v))throw Error('Invalid FLOP amount');
 const [a,b='']=v.split('.');return BigInt(a)*10n**18n+BigInt(b.padEnd(18,'0'));
}
function bytes(x){if(!HEX.test(x||''))throw Error('Invalid on-chain identity hash');return Buffer.from(x.slice(2),'hex')}
function toHex(x){return typeof x==='string'?x.toLowerCase():'0x'+Buffer.from(x).toString('hex')}
function send(ws,x){if(ws.readyState===1)ws.send(JSON.stringify(x))}
function jsonSafe(v){return JSON.stringify(v,(_,x)=>typeof x==='bigint'?x.toString():x)}
async function getJson(url){
 const r=await fetch(url,{signal:AbortSignal.timeout(8000),redirect:'error'});
 if(!r.ok)throw Error('Offer feed HTTP '+r.status);
 const text=await r.text();if(text.length>1500000)throw Error('Feed too large');return JSON.parse(text);
}
function precisionCode(x){
 const s=String(x).toLowerCase().replace(/[^a-z0-9]/g,'');
 return {fp32:0,fp16:1,bf16:2,int8:3,int4:4,mixed:5}[s];
}
function textField(v){return v?.toUtf8?.()||v?.toString?.()||String(v)}
async function identityAtFinality(api,model,hash,precision){
 const finalized=await api.rpc.chain.getFinalizedHead();
 const at=await api.at(finalized);
 const registry=at.query.modelRegistry;
 const entries=await registry.models.entries(),identities=[];
 for(const [storageKey,raw] of entries){
  if(!raw.isSome)continue;
  const modelHash=Buffer.from(storageKey.args[0].toU8a());
  if(toHex(modelHash)!==hash.toLowerCase())continue;
  const entry=raw.unwrap();
  if(String(entry.status)!=='Verified')continue;
  const entryName=textField(entry.get?.('modelName')??entry.modelName);
  if(entryName.toLowerCase()!==model.toLowerCase()&&entryName.split('/').pop().toLowerCase()!==model.split('/').pop().toLowerCase())continue;
  const policies=await registry.allowedDecodePolicies(modelHash);
  if(!policies.isSome||policies.unwrap().length!==1)throw Error('Ambiguous or unavailable decode policy');
  const policy=Buffer.from(policies.unwrap()[0].toU8a());
  for(const p of entry.supportedPrecisions){
   if(precisionCode(p.toString())!==precision)continue;
   const root=await registry.measuredRoots(modelHash,p);
   if(!root.isSome)continue;
   identities.push({requestedSlug:model,registryModel:entryName,
     registryVersion:textField(entry.get?.('version')??entry.version),
     modelHash,measuredRoot:Buffer.from(root.unwrap().toU8a()),decodePolicyHash:policy,precision,
     backendModelName:entryName});
  }
 }
 if(identities.length!==1)throw Error('Model identity not unique and verified at finalized head');
 return {identity:identities[0],at,finalized};
}
async function preflight(data,api,sdk,util,options={}){
 if(!data||!SS58.test(data.wallet||'')||!SS58.test(data.miner||'')||typeof data.model!=='string'||data.model.length>110)throw Error('Invalid wallet/miner/model');
 if(!hostAllowed(data.endpoint))throw Error('Miner endpoint is not in the reviewed HTTPS host list. No payment made.');
 if(!SIG.test(data.minerSignature||'')||!HEX.test(data.modelHash||'')||!HEX.test(data.enclaveKey||''))throw Error('Malformed signed-offer identity. No payment made.');
 if(!Number.isInteger(data.precision)||data.precision<0||data.precision>5||typeof data.prompt!=='string'||!data.prompt.trim()||data.prompt.length>1000)throw Error('Invalid prompt/precision');
 const escrow=fromDecimal(data.flop);
 if(escrow>MAX_FLOP||escrow<10000000000000000n)throw Error('Allowed escrow: 0.01–5 FLOP. No payment made');
 const wallet=util.encodeAddress(util.decodeAddress(data.wallet),42);
 const miner=util.encodeAddress(util.decodeAddress(data.miner),42);
 if(wallet!==data.wallet||miner!==data.miner)throw Error('Invalid SS58 checksum/prefix');
 const operator=reviewedOperatorMiner(data.endpoint,miner);
 const indexerUrl=operator?OPERATOR_INDEX:INDEX;
 const [feed,catalogue]=await Promise.all([getJson(indexerUrl+'/api/session-offers'),getJson(CATALOG)]);
 const x=catalogue.data?.find(x=>x.id===data.model)?.['x-flop'];
 if(x?.model_hash?.toLowerCase()!==data.modelHash.toLowerCase()||x.precision!==data.precision)throw Error('Model identity changed in official catalogue');
 const row=(feed.data||[]).find(x=>x?.offer?.miner===miner&&x.endpoint===data.endpoint&&
  x?.offer?.modelHash?.toLowerCase()===data.modelHash.toLowerCase()&&x.offer.precision===data.precision&&
  x.minerSignature?.toLowerCase()===data.minerSignature.toLowerCase()&&String(x.offer.nonce)===String(data.offerNonce));
 if(!row||row.offer.enclaveKey?.toLowerCase()!==data.enclaveKey.toLowerCase()||
    (!operator&&(row.routable!==true||row.capacity_fits!==true||!(row.capacity_free_slots>0))))
  throw Error('Selected offer is absent or no longer available. No payment made; the miner refreshed its signed nonce before SubWallet approval. Refresh miner and verify again.');
 const minimum=BigInt(row.offer.minEscrow);
 if(minimum>escrow)throw Error('Escrow below signed minimum; no payment made');
 const head=await api.rpc.chain.getFinalizedHead();
 const at=await api.at(head);
 const slot=await at.query.hwCalibration.benchmarkBurstCaps(miner);
 const lease=BigInt(at.consts.hwCalibration.calibrationLeaseBlocks.toString());
 const number=BigInt((await api.rpc.chain.getHeader(head)).number.toString());
 if(!slot.isSome||number>=BigInt(slot.unwrap().acceptedAt.toString())+lease)throw Error('Miner calibration is not active at finality');
 const verified=await sdk.listDirectSessionOffers({api:sdk.FlopClient.fromApiReadOnly(api).api,indexerUrl,
  miner,modelHash:bytes(data.modelHash),precision:data.precision,maxFlop:escrow});
 const chosen=(verified.offers||[]).find(x=>toHex(x.minerSignature)===data.minerSignature.toLowerCase()&&
  BigInt(x.offer.nonce.toString())===BigInt(row.offer.nonce));
 if(!chosen)throw Error('Offer signature or nonce not valid at finalized head. No payment made');
 const {identity}=await identityAtFinality(api,data.model,data.modelHash,data.precision);
 await sdk.computeChannel.ready();
 const expected={genesisHash:bytes(NET_GENESIS),account:util.decodeAddress(miner),
    enclaveKey:bytes(data.enclaveKey),modelIdentity:identity};
 const evidence=await sdk.computeChannel.fetchSessionInfoEvidence(data.endpoint,expected,fetch,AbortSignal.timeout(13000));
 if(!evidence)throw Error('Miner failed a fresh signed endpoint challenge');
 if(options.skipBalance!==true){
  const balance=(await api.query.system.account(wallet)).data.free.toBigInt();
  if(balance<escrow+FEE_RESERVE)throw Error('Not enough Test FLOP for escrow plus 0.1 FLOP fee buffer');
 }
 return {wallet,miner,escrow,offer:chosen.offer,signature:data.minerSignature.toLowerCase(),identity,indexerUrl,operator};
}
function createServer(){
 const server=http.createServer((req,res)=>{res.writeHead(426,{'content-type':'text/plain','cache-control':'no-store'});res.end('WebSocket required')});
 const wss=new WebSocketServer({server,maxPayload:16000,perMessageDeflate:false,
   verifyClient({origin,req}){
     const host=String(req.headers.host||'').toLowerCase();
     return typeof origin==='string'&&origin==='https://'+host&&host.endsWith('.vercel.app');
   }});
 wss.on('connection',(ws,req)=>{
  const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim();
  const n=(activeIPs.get(ip)||0)+1;activeIPs.set(ip,n);
  if(n>3){ws.close(1013,'Too many sessions');activeIPs.set(ip,n-1);return}
  let running=false,pending=null,confirmIntent=null,api=null,closeAfter=false,connectedWallet='';
  const reset=()=>{if(pending){clearTimeout(pending.timer);pending.reject(Error('Connection ended while signature pending'));pending=null}
    if(confirmIntent){clearTimeout(confirmIntent.timer);confirmIntent.reject(Error('Connection ended before durable journal'));confirmIntent=null}};
  ws.on('close',()=>{activeIPs.set(ip,Math.max(0,(activeIPs.get(ip)||1)-1));reset();closeAfter=true});
  function ask(kind,payload){
   if(ws.readyState!==1||pending)throw Error('Wallet connection unavailable');
   const id=randomBytes(12).toString('hex');
   return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{if(pending?.id===id){pending=null;reject(Error('SubWallet signature timeout'))}},120000);
    pending={id,kind,payload,resolve,reject,timer};send(ws,{type:'sign-request',id,kind,payload});
   });
  }
  function requirePersisted(intent){
   if(confirmIntent||ws.readyState!==1)throw Error('Journal unavailable');
   const id=randomBytes(12).toString('hex');
   return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{if(confirmIntent?.id===id){confirmIntent=null;reject(Error('Journal acknowledgement timeout; payment blocked'))}},15000);
    confirmIntent={id,resolve,reject,timer};send(ws,{type:'intent',id,intent});
   });
  }
  async function run(data){
   if(running)throw Error('Another session is running');
   running=true;let localApi;
   try{
    if(process.env.FLOPTRACE_PAID_ENABLED!=='true')throw Error('Paid Testnet trial paused for offer synchronization fixes. No channel opened.');
    const sdk=await import('@flop-labs/sdk');
    const util=await import('@polkadot/util-crypto');
    await util.cryptoWaitReady();
    const profile=sdk.getFlopNetworkProfile('testnet');
    localApi=await sdk.connectFlopApi(profile.rpc,undefined,{expectedGenesisHash:NET_GENESIS});
    api=localApi;
    send(ws,{type:'stage',stage:'verifying',message:'Checking finalized offers, miner proof and wallet balance…'});
    const t=await preflight(data,localApi,sdk,util);
    if(process.env.FLOPTRACE_PAID_ENABLED!=='true')throw Error('Paid pilot is not enabled. No channel opened.');
    if(!process.env.FLOPTRACE_ALLOWED_WALLET || t.wallet!==process.env.FLOPTRACE_ALLOWED_WALLET)throw Error('This paid Testnet pilot is restricted to the test wallet owner. No channel opened.');
    if(t.escrow>5000000000000000000n)throw Error('Pilot escrow cap is 5 Test FLOP. No channel opened.');
    connectedWallet=t.wallet;
    send(ws,{type:'stage',stage:'ready',message:'Miner offer, calibration and endpoint proof checked. Please review every SubWallet signature.'});
    if(typeof sdk.computeChannel.channelIdV1!=='function')throw Error('SDK cannot persist offer channel intent safely; no payment made');
    const signer={address:t.wallet,signer:{
     signPayload:async payload=>{
      if(payload.address!==t.wallet||String(payload.genesisHash).toLowerCase()!==NET_GENESIS)throw Error('Wallet/genesis mismatch in SDK signer');
      const call=localApi.registry.createType('Call',payload.method);
      if(String(call.section)!=='computeChannel'||!['openChannelWithOffer','openChannelWithProfiledOffer','settle','forceSettle','finalize','timeout','expireForceOpen'].includes(String(call.method)))throw Error('Non-computeChannel signing request rejected');
      if(['openChannelWithOffer','openChannelWithProfiledOffer'].includes(String(call.method))){
       const signedOffer=call.args[1]?.toHex?.()?.toLowerCase();
       if(signedOffer!==t.signature)throw Error('SDK selected a different offer: payment signature refused');
      }
      return ask('payload',payload);
     },
     signRaw:async payload=>{
      if(payload.address!==t.wallet||!/^0x[0-9a-f]+$/i.test(payload.data||''))throw Error('Unknown channel signing request');
      return ask('raw',payload);
     }
    }};
    let predictedChannelId='';
    let verifiedReply='';
    const result=await sdk.runDirectSession({api:localApi,signer,miner:t.miner,model:data.model,
     endpoint:data.endpoint,indexerUrl:t.indexerUrl,via:'offer',maxFlop:t.escrow,
     maxTokens:64,maxDurationSeconds:t.operator?1200:120,chat:{version:'flop.chat-turn.v2',model:data.model,
       messages:[{role:'system',content:'Answer concisely and accurately.'},{role:'user',content:data.prompt.trim()}],max_tokens:64},
     beforeOpen:async(method,args)=>{
      if(!['openChannelWithOffer','openChannelWithProfiledOffer'].includes(method)||
        toHex(args[1])!==t.signature||
        BigInt(args[0]?.nonce?.toString?.()??'-1')!==BigInt(t.offer.nonce.toString()))
       throw Error('SDK offer changed before payment. No wallet signature requested.');
      predictedChannelId=toHex(sdk.computeChannel.channelIdV1(localApi.genesisHash.toU8a(),
        util.decodeAddress(t.wallet),util.decodeAddress(t.miner),BigInt(t.offer.nonce.toString())));
      // Refuse to prompt for payment if the signed offer is almost expired.
      const finalHash=await localApi.rpc.chain.getFinalizedHead();
      const height=BigInt((await localApi.rpc.chain.getHeader(finalHash)).number.toString());
      if(BigInt(t.offer.expiry.toString())-height<16n)
       throw Error('Offer expires too soon to request a wallet signature. No payment made. Refresh miner.');
      await requirePersisted({channelId:predictedChannelId,wallet:t.wallet,miner:t.miner,model:data.model,
        escrowFlop:data.flop,offerNonce:t.offer.nonce.toString(),offerSignature:t.signature,genesis:NET_GENESIS});
     },
     onVerified:async receipt=>{
      try{const raw=new TextDecoder().decode(receipt.output),obj=JSON.parse(raw.slice(raw.indexOf('{')));
        verifiedReply=String(obj?.content??obj?.message?.content??obj?.choices?.[0]?.message?.content??'').slice(0,10000);
      }catch{verifiedReply='Miner output was cryptographically verified; raw text unavailable.'}
      send(ws,{type:'stage',stage:'inference-verified',message:'Response receipt verified; awaiting settlement…'});
     }
    });
    send(ws,{type:'stage',stage:'settlement-reported',message:'SDK reported settlement. Checking finalized chain…'});
    const id=toHex(result.channelId);
    if(id!==predictedChannelId)throw Error('SDK returned unexpected channel id; keep recovery journal locked');
    const final=await confirmSettlement(localApi,id,result.settleTx||result.settlement?.txHash);
    send(ws,{type:'result',finalized:final,channelId:id,reply:String(result.reply||verifiedReply||'').slice(0,10000),
      settleTx:String(result.settleTx||result.settlement?.txHash||''),
      message:final?'Finalized Settled event verified':'SDK returned a result but finalized settlement not independently found. Keep journal locked.'});
   }catch(e){
    const id=typeof e?.channelId==='string'?e.channelId:null;
    send(ws,{type:'error',error:String(e?.message||e).slice(0,280),channelId:id,requiresReview:true});
   }finally{running=false;api=null;try{await localApi?.disconnect()}catch{}}
  }
  ws.on('message',raw=>{
   let p;try{p=JSON.parse(String(raw));if(!p||typeof p!=='object')throw Error()}catch{send(ws,{type:'error',error:'Malformed message'});return}
   if(p.type==='signed'&&pending&&p.id===pending.id){
    const x=pending;pending=null;clearTimeout(x.timer);
    if(p.error){x.reject(Error('Wallet rejected the request'));return}
    if(!/^0x[0-9a-f]{128,260}$/i.test(p.signature||'')){x.reject(Error('Invalid wallet signature'));return}
    x.resolve({id:Number.isSafeInteger(p.signerId)?p.signerId:(Number.isSafeInteger(x.payload?.id)?x.payload.id:0),signature:p.signature,...(typeof p.signedTransaction==='string'?{signedTransaction:p.signedTransaction}:{})});
   }else if(p.type==='intent-persisted'&&confirmIntent&&p.id===confirmIntent.id){
    const x=confirmIntent;confirmIntent=null;clearTimeout(x.timer);
    p.ok===true?x.resolve():x.reject(Error('Browser could not persist recovery journal'));
   }else if(p.type==='start'&&!running){void run(p)}
  });
 });
 return server;
}
async function confirmSettlement(api,id,txHash){
 try{
  if(!HEX.test(id))return false;
  const headHash=await api.rpc.chain.getFinalizedHead(),head=(await api.rpc.chain.getHeader(headHash)).number.toNumber();
  for(let b=head;b>=Math.max(0,head-28);b-=4){
   const nums=Array.from({length:Math.min(4,b+1)},(_,i)=>b-i);
   const found=await Promise.all(nums.map(async n=>{
    const hash=n===head?headHash:await api.rpc.chain.getBlockHash(n);
    const [block,events]=await Promise.all([api.rpc.chain.getBlock(hash),api.query.system.events.at(hash)]);
    for(let i=0;i<block.block.extrinsics.length;i++){
     const tx=block.block.extrinsics[i];if(txHash&&String(tx.hash)!==String(txHash))continue;
     const success=events.some(x=>x.phase.isApplyExtrinsic&&x.phase.asApplyExtrinsic.toNumber()===i&&
        String(x.event.section)==='system'&&String(x.event.method)==='ExtrinsicSuccess');
     const settled=events.some(x=>x.phase.isApplyExtrinsic&&x.phase.asApplyExtrinsic.toNumber()===i&&
        String(x.event.section)==='computeChannel'&&String(x.event.method)==='Settled'&&
        [...x.event.data].some(y=>String(y).toLowerCase()===id.toLowerCase()));
     if(success&&settled)return true;
    }
    return false;
   }));
   if(found.some(Boolean))return true;
  }
 }catch{}
 return false;
}
const server=createServer();
module.exports=server;
module.exports.createServer=createServer;
module.exports.fromDecimal=fromDecimal;
module.exports.hostAllowed=hostAllowed;

module.exports.preflight=preflight;
