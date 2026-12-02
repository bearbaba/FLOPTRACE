// Real Testnet prepayment checks ONLY; no signer, no channel open, no transaction.
import {createRequire} from 'node:module';
import * as sdk from '@flop-labs/sdk';
import {cryptoWaitReady,decodeAddress,encodeAddress} from '@polkadot/util-crypto';
const require=createRequire(import.meta.url);
const relay=require('../../api/chat-ws.js');
const RPC_PROFILE=sdk.getFlopNetworkProfile('testnet');
await cryptoWaitReady();
const fetchJson=async url=>{
 const r=await fetch(url,{signal:AbortSignal.timeout(9000),redirect:'error'});
 if(!r.ok)throw Error(url+' status='+r.status);
 return r.json();
};
const [feed,catalogue]=await Promise.all([
 fetchJson('https://flopmesh.com/api/session-offers'),
 fetchJson('https://gateway.testnet.flop.network/v1/models')
]);
const catalog=new Map((catalogue.data||[]).map(x=>[x['x-flop']?.model_hash?.toLowerCase()+':'+x['x-flop']?.precision,x.id]));
const all=(feed.data||[]).filter(r=>{
 const o=r?.offer;
 const model=catalog.get(o?.modelHash?.toLowerCase()+':'+o?.precision);
 return model&&relay.hostAllowed(r.endpoint)&&
  /^\d+$/.test(o.minEscrow||'')&&BigInt(o.minEscrow)<=5000000000000000000n&&
  /^0x[0-9a-f]{128}$/i.test(r.minerSignature||'')&&
  /^5[1-9A-HJ-NP-Za-km-z]{45,50}$/.test(o.miner);
}).sort((a,b)=>BigInt(a.offer.minEscrow)<BigInt(b.offer.minEscrow)?-1:1);
console.log('CANDIDATES',all.length,all.slice(0,5).map(x=>({
 miner:x.offer.miner.slice(0,11)+'...',host:new URL(x.endpoint).host,min:x.offer.minEscrow,model:catalog.get(x.offer.modelHash.toLowerCase()+':'+x.offer.precision)
})));
const seen=new Set();let passed=0,failed=0,api;
try{
 api=await sdk.connectFlopApi(RPC_PROFILE.rpc,undefined,{expectedGenesisHash:RPC_PROFILE.expectedGenesisHash});
 for(const row of all){
  if(seen.size>=5)break;
  const o=row.offer,key=o.miner+'|'+o.modelHash;
  if(seen.has(key))continue;seen.add(key);
  const model=catalog.get(o.modelHash.toLowerCase()+':'+o.precision);
  const data={
   wallet:o.miner,miner:o.miner,endpoint:row.endpoint,model,modelHash:o.modelHash,
   precision:o.precision,enclaveKey:o.enclaveKey,minerSignature:row.minerSignature,
   offerNonce:String(o.nonce),flop:'5',prompt:'Read-only probe. Do not send this question.'
  };
  try{
   const result=await relay.preflight(data,api,sdk,{decodeAddress,encodeAddress});
   passed++;
   console.log('PREFLIGHT_PASS',{miner:o.miner.slice(0,11)+'...',model,endpoint:row.endpoint,escrow:'5 Test FLOP max',txSent:false,proof:!!result});
  }catch(e){failed++;console.log('PREFLIGHT_BLOCK',{miner:o.miner.slice(0,11)+'...',model,reason:String(e?.message||e).slice(0,250),txSent:false});}
 }
}finally{await api?.disconnect()}
console.log('SUMMARY',{inspected:seen.size,passed,failed,txSent:false});
if(!passed)process.exitCode=1;
