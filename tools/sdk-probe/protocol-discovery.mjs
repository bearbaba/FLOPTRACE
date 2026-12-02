import fs from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const root=require.resolve('@flop-labs/sdk').split('/dist/')[0];
for(const part of ['dist/compute-channel/session-info.js','dist/compute-channel/index.js','dist/compute-channel/direct-session.js']){
 const file=root+'/'+part;
 try{
  const text=fs.readFileSync(file,'utf8');
  for(const term of ['function modelIdentityHash','function verifySessionInfoProof','function fetchSessionInfoProof','async function runDirectSession','function buildModelIdentity']){
   const pos=text.indexOf(term);
   if(pos>=0)console.log('CODE',part,term,JSON.stringify(text.slice(pos,pos+2400)));
  }
 }catch(e){console.log('FILE_MISSING',part)}
}
for(const url of ['https://flopmesh.com/api/session-offers?limit=1','https://flopmesh.com/api/endpoint-ads?limit=1','https://mailbox.testnet.flop.network/api/endpoint-ads?limit=1']){
 try{
  const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(6000)});
  const raw=await r.text();
  let j;try{j=JSON.parse(raw)}catch{}
  const row=j?.data?.[0];
  console.log('FEED',new URL(url).host+new URL(url).pathname,JSON.stringify({status:r.status,
    keys:j?Object.keys(j).slice(0,20):[],rowKeys:row?Object.keys(row):[],
    offerKeys:row?.offer?Object.keys(row.offer):[],endpointAdKeys:row?.endpointAd?Object.keys(row.endpointAd):[],
    sample:typeof raw==='string'?raw.slice(0,140):''}));
 }catch(e){console.log('FEED_ERR',new URL(url).host,String(e?.message||e).slice(0,140))}
}

const base=root+'/dist/compute-channel';
for(const name of fs.readdirSync(base,{recursive:true}).filter(x=>x.endsWith('.js'))){
 try{
  const source=fs.readFileSync(base+'/'+name,'utf8');
  for(const needle of ['function modelIdentityHash(','function verifySessionInfoProof(','async function createDirectSessionRuntime(']){
   const pos=source.indexOf(needle);
   if(pos>=0)console.log('SDK_IMPL',name,needle,JSON.stringify(source.slice(pos,pos+3000)));
  }
  if(name==='direct-session.js'){
   const pos=source.indexOf('const signed =');
   if(pos>=0)console.log('OFFER_FLOW',JSON.stringify(source.slice(pos,pos+5500)));
  }
 }catch(e){}
}

for(const name of fs.readdirSync(base,{recursive:true}).filter(x=>x.endsWith('.js'))){
  try{
    const content=fs.readFileSync(base+'/'+name,'utf8');
    for(const term of ['modelIdentityHash','verifySessionInfoEvidence','resolveIdentity()']){
      const pos=content.indexOf(term);
      if(pos>=0 && (name.includes('session-info')||name.includes('direct-session-chain')))
        console.log('MODEL_CODE',name,term,JSON.stringify(content.slice(Math.max(0,pos-450),pos+4200)));
    }
  }catch{}
}

const dist=root+'/dist';
let found=0;
for(const name of fs.readdirSync(dist,{recursive:true}).filter(x=>x.endsWith('.js')&&!x.includes('bundle'))){
 try{
  const c=fs.readFileSync(dist+'/'+name,'utf8');
  for(const pattern of ['function verifySessionInfoProof(','function modelIdentityHash(','async function fetchSessionInfoProof(',
    'function verifyReadyInfoProof(','function verifySessionInfoEvidence(']){
   let i=c.indexOf(pattern);
   if(i!==-1){console.log('PROOF_IMPL',name,pattern,JSON.stringify(c.slice(i,i+5000)));found++}
  }
 }catch{}
}
console.log('PROOF_MATCHES',found);
