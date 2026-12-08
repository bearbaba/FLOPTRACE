import {inspectFinalizedChain} from './homeclaim-rpc.mjs';
// Browser-only public diagnostics. No wallet access, claim POST, or automatic retry.
export const BASE='https://faucet.flop.network';
export const GENESIS='0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800';
const paths=['/limits','/health','/chain'];
export function retryAt(header,seconds,now=Date.now()){
 const h=String(header??'').trim();
 const fromHeader=!h?0:/^\d+$/.test(h)?now+Number(h)*1000:Date.parse(h);
 const n=Number(seconds);
 return Math.max(0,Number.isFinite(fromHeader)?fromHeader:0,Number.isFinite(n)&&n>=0?now+n*1000:0);
}
export async function readPublic(path,{fetchImpl=fetch,now=Date.now()}={}){
 if(!paths.includes(path))throw Error('Unknown public endpoint');
 try{
  const r=await fetchImpl(BASE+path,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',headers:{accept:'application/json'},signal:AbortSignal.timeout(10000)});
  const type=r.headers.get('content-type')||'';
  const header=r.headers.get('retry-after');
  let data=null,kind='HTTP_'+r.status;
  if(/application\/(?:json|[^;]+\+json)(?:;|$)/i.test(type)){
   try{data=await r.json();if(r.ok)kind='JSON_OK'}catch{kind='INVALID_JSON'}
  }else if(r.ok)kind='NON_JSON';
  if(r.status===429)kind='RATE_LIMITED';
  if(r.status===503)kind='SERVICE_UNAVAILABLE';
  // Do not infer a submission result from a GET response.
  return {path,status:r.status,kind,retryAt:retryAt(header,data?.retryAfterSeconds??data?.retry_after_seconds,now),data:r.ok&&kind==='JSON_OK'?data:null};
 }catch{return {path,status:null,kind:'NETWORK_OR_CORS',retryAt:0,data:null}}
}
export function summarize(rows,now=Date.now()){
 const l=rows.find(x=>x.path==='/limits')?.data,c=rows.find(x=>x.path==='/chain')?.data;
 const f=l?.faucet,a=f?.agent;
 const genesisVerified=c?.network==='testnet'&&c?.genesisHash===GENESIS&&l?.network==='testnet'&&l?.claimService?.genesisHash===GENESIS;
 const stamp=Date.parse(l?.asOf??'');
 const fresh=l?.stale===false&&Number.isFinite(stamp)&&stamp<=now+30000&&now-stamp<=300000;
 const serviceReady=!!(genesisVerified&&fresh&&f?.status==='open'&&f?.funded===true&&l?.signingHeld===false&&l?.claimService?.indexerReady===true);
 return {genesisVerified:!!genesisVerified,fresh:!!fresh,serviceReady,asOf:l?.asOf??null,remaining:a?.pools?.refill?.remainingFlop??null,pending:f?.pendingGrants??null,minimum:a?.minimumRefillSpendFlop??null,refill:a?.refillFlop??null,cooldown:a?.cooldownSeconds??null,retryAt:Math.max(0,...rows.map(x=>x.retryAt||0)),eligibility:'UNKNOWN',grantFinality:'UNKNOWN',spendFinality:'UNKNOWN'};
}
export async function checkPublic(options={}){
 const [rows,chain]=await Promise.all([Promise.all(paths.map(path=>readPublic(path,options))),inspectFinalizedChain({fetchImpl:options.rpcFetchImpl??options.fetchImpl,expectedGenesis:GENESIS})]);
 const summary=summarize(rows,options.now??Date.now());
 const limits=rows.find(x=>x.path==='/limits')?.data;
 const health=rows.find(x=>x.path==='/health');
 const claimPathVerified=limits?.faucet?.agent?.claimPath==='/v1/testnet/agent-claims';
 return {rows:rows.map(({data,...r})=>r),summary:{...summary,claimPathVerified,serviceReady:summary.serviceReady&&chain.verified&&claimPathVerified&&health?.kind==='JSON_OK',rpc:chain}};
}
