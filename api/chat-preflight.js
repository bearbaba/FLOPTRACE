// Read-only, wallet-free-signature miner verification endpoint.
// Never opens a channel, requests signing, forwards a prompt or spends Test FLOP.
const relay=require('./chat-ws.js');
const SDK_NETWORK='testnet';
const GENESIS='0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800';
const MAX_BYTES=3800;
const MAX_ACTIVE=2;
let active=0;
const recent=new Map();
const safeError=e=>{
 const s=String(e?.message||e||'');
 if(/not in the reviewed HTTPS host list|endpoint is not/i.test(s))return ['ENDPOINT_UNSUPPORTED','Endpoint HTTPS của miner chưa được hỗ trợ. Không có giao dịch.'];
 if(/malformed signed-offer identity/i.test(s))return ['OFFER_INVALID','Offer thiếu thông tin chữ ký/danh tính hợp lệ. Không có giao dịch.'];
 if(/not enough|balance|fee buffer/i.test(s))return ['BALANCE_INSUFFICIENT','Ví chưa đủ Test FLOP để trả ký quỹ và dự phòng phí mạng.'];
 if(/nonce|offer|capacity|calibration|expiry|expired|routable|matching/i.test(s))return ['OFFER_NOT_CURRENT','Offer hết hạn hoặc chưa được xác minh tại block finalized.'];
 if(/proof|enclave|session.info|endpoint/i.test(s))return ['ENDPOINT_UNVERIFIED','Không xác minh được bằng chứng endpoint của miner.'];
 if(/model|decode|precision|registry/i.test(s))return ['MODEL_UNVERIFIED','Không xác minh được danh tính model tại block finalized.'];
 if(/rpc|timeout|disconnected|fetch failed|network|unavailable/i.test(s))return ['NETWORK_UNAVAILABLE','RPC hoặc miner đang không phản hồi; chưa có xác nhận.'];
 return ['UNVERIFIED','Chưa thể xác minh offer này.'];
};
const isOriginAllowed=(origin,host)=>typeof origin==='string'&&typeof host==='string'&&
 /^[-a-z0-9.]{5,180}$/i.test(host)&&origin==='https://'+host;
async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Access-Control-Allow-Origin','null');
 if(req.method!=='POST')return res.status(405).json({status:'ERROR',reason:'POST_ONLY'});
 const hostname=String(req.headers['x-forwarded-host']||req.headers.host||'').toLowerCase();
 if(!isOriginAllowed(req.headers.origin,hostname))return res.status(403).json({status:'ERROR',reason:'SAME_ORIGIN_ONLY'});
 const n=Number(req.headers['content-length']||0);
 if(!Number.isSafeInteger(n)||n<0||n>MAX_BYTES)return res.status(413).json({status:'ERROR',reason:'BODY_TOO_LARGE'});
 let input;
 try{
  input=typeof req.body==='string'?JSON.parse(req.body):req.body;
  if(!input||Array.isArray(input)||typeof input!=='object'||JSON.stringify(input).length>MAX_BYTES)throw Error('invalid body');
  if(typeof input.wallet!=='string'||typeof input.miner!=='string'||typeof input.model!=='string'||
    typeof input.endpoint!=='string'||typeof input.flop!=='string'||typeof input.offerNonce!=='string')throw Error('invalid fields');
 }catch{return res.status(400).json({status:'ERROR',reason:'INVALID_SELECTION'})}
 const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'anon').split(',')[0].trim().slice(0,64);
 const key=ip+'|'+input.miner;
 const now=Date.now();
 const old=recent.get(key)||0;
 if(now-old<10000)return res.status(429).json({status:'RETRY_LATER',reason:'RATE_LIMITED'});
 if(active>=MAX_ACTIVE)return res.status(503).json({status:'RETRY_LATER',reason:'AT_CAPACITY'});
 recent.set(key,now);
 if(recent.size>1000)for(const [k,v] of recent)if(now-v>60000)recent.delete(k);
 active++;
 let api;
 try{
  const [sdk,util]=await Promise.all([import('@flop-labs/sdk'),import('@polkadot/util-crypto')]);
  await util.cryptoWaitReady();
  const p=sdk.getFlopNetworkProfile(SDK_NETWORK);
  api=await sdk.connectFlopApi(p.rpc,undefined,{expectedGenesisHash:GENESIS});
  const verified=await relay.preflight({...input,prompt:'READ_ONLY_PREFLIGHT_NO_INFERENCE'},api,sdk,util);
  return res.status(200).json({status:'VERIFIED_READ_ONLY',
   miner:verified.miner,model:input.model,observedAt:new Date().toISOString(),
   offerSignatureVerified:true,finalizedChainChecked:true,endpointProofVerified:true,
   walletBalanceCheck:true,paymentsEnabled:false,
   message:'Offer and miner proved at a finalized state. No inference or transaction occurred. This is not a settlement guarantee.'});
 }catch(e){
  const [reason,message]=safeError(e);
  return res.status(reason==='NETWORK_UNAVAILABLE'?503:422).json({status:'NOT_VERIFIED',
   reason,message,transactionSent:false});
 }finally{
  active--;
  try{await api?.disconnect()}catch{}
 }
}
module.exports=handler;
module.exports.safeError=safeError;
module.exports.isOriginAllowed=isOriginAllowed;
