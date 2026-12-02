import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const relay=require('../../api/chat-ws.js');
const data=await (await fetch('https://flopmesh.com/api/session-offers',{signal:AbortSignal.timeout(9000)})).json();
let seen=new Set();
for(const row of data.data||[]){
 const endpoint=row.endpoint;
 if(!relay.hostAllowed(endpoint)||seen.has(endpoint))continue;
 seen.add(endpoint);
 const c=randomBytes(32).toString('hex');
 try{
  const res=await fetch(endpoint.replace(/\/$/,'')+'/session/info-proof',{method:'POST',
    headers:{'content-type':'application/json'},body:JSON.stringify({challenge:c,version:2}),redirect:'error',signal:AbortSignal.timeout(10000)});
  const raw=await res.text();
  let body;try{body=JSON.parse(raw)}catch{}
  const p=body?.proof||body;
  const id=p?.model_identity;
  console.log('PROOF_INSPECT',JSON.stringify({host:new URL(endpoint).host,status:res.status,
    bodyKeys:body&&Object.keys(body).slice(0,20),ready:p?.ready,
    accountMatchesMiner:p?.account_id?.toLowerCase()===row.offer?.miner?.toLowerCase(),
    enclaveMatchesOffer:p?.enclave_key?.toLowerCase()===row.offer?.enclaveKey?.replace(/^0x/,'').toLowerCase(),
    identityKeys:id&&Object.keys(id),identity:id,
    backend:p?.backend, image:p?.image,hasSig:!!p?.signature,
    bytes:raw.length,snippet:raw.slice(0,110)}));
 }catch(e){console.log('PROOF_FAILED',{host:new URL(endpoint).host,error:String(e?.message||e).slice(0,170)})}
 if(seen.size>=3)break;
}
