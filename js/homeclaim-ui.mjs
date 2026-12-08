import {checkPublic} from './homeclaim-core.mjs';
const $=id=>document.getElementById(id);
let blockedUntil=0,busy=false;
const show=(id,value)=>{$(id).textContent=value==null?'Unknown':String(value)};
try{const stored=Number(localStorage.getItem('floptrace:public-faucet-read-after'));if(Number.isFinite(stored)&&stored>0)blockedUntil=stored}catch{}
function sync(){const left=Math.max(0,Math.ceil((blockedUntil-Date.now())/1000));$('check').disabled=busy||left>0;show('wait',left?'Respecting retry window: '+left+' seconds. No automatic requests.':'Manual check only.')}
async function run(){
 if(busy||Date.now()<blockedUntil)return;
 busy=true;sync();show('state','Checking public endpoints from this browser…');
 try{
  const {rows,summary:s}=await checkPublic();
  blockedUntil=Math.max(blockedUntil,Date.now()+30000,s.retryAt);
  if(rows.some(r=>r.kind==='RATE_LIMITED'||r.kind==='SERVICE_UNAVAILABLE'||r.kind==='NETWORK_OR_CORS'))blockedUntil=Math.max(blockedUntil,Date.now()+60000);
  try{localStorage.setItem('floptrace:public-faucet-read-after',String(blockedUntil))}catch{}
  show('state',s.serviceReady?'Public service looks ready — wallet eligibility UNKNOWN':'Public service not verified — do not assume claim readiness');
  show('rpc',s.rpc?.verified?'Finalized block '+s.rpc.block:s.rpc?.reason);show('claimpath',s.claimPathVerified?'Official path matched':'Not verified');show('asof',s.asOf);show('genesis',s.genesisVerified?'Matched both official endpoints':'Not verified');show('pool',s.remaining);show('pending',s.pending);show('minimum',s.minimum);show('refill',s.refill);show('cooldown',s.cooldown==null?null:s.cooldown/3600+' hours');
  const list=$('endpoints');list.replaceChildren();
  for(const r of rows){const li=document.createElement('li');li.textContent=r.path+' · '+(r.status??'no HTTP status')+' · '+r.kind;list.append(li)}
 }catch{show('state','Diagnostics unavailable. No claim was sent.');blockedUntil=Math.max(blockedUntil,Date.now()+60000)}
 finally{busy=false;sync()}
}
$('check').addEventListener('click',run);sync();setInterval(sync,1000);
