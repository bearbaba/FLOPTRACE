#!/usr/bin/env node
// FLOPTRACE signer-free Testnet offer verification. Zero payment methods.
import {FlopClient,connectFlopApi,getFlopNetworkProfile,listDirectSessionOffers} from '@flop-labs/sdk';

const MODEL_URL='https://gateway.testnet.flop.network/v1/models';
const OFFER_URL='https://flopmesh.com/api/session-offers'; // Third-party metadata, NOT official FLOP Labs.
const INDEXER_URL='https://flopmesh.com';
const PROFILE=getFlopNetworkProfile('testnet');
const HASH=/^0x[0-9a-f]{64}$/i;
const SS58=/^5[1-9A-HJ-NP-Za-km-z]{45,50}$/;
const RAW=/^(0|[1-9]\d{0,38})$/;
async function getJson(url){
  const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(9000)});
  if(!res.ok)throw Error('HTTP '+res.status+' from '+new URL(url).host);
  return res.json();
}
function collect(catalog,feed,limit=5){
  const models=new Map();
  for(const m of (catalog?.data||[])){
    const x=m?.['x-flop'];
    if(HASH.test(x?.model_hash||'')&&Number.isInteger(x?.precision))
      models.set(x.model_hash.toLowerCase()+':'+x.precision,m.id);
  }
  const candidates=[],seen=new Set();
  for(const row of (feed?.data||[])){
    const o=row?.offer;
    if(!o||!HASH.test(o.modelHash||'')||!SS58.test(o.miner||'')||!RAW.test(o.minEscrow||''))continue;
    const model=models.get(o.modelHash.toLowerCase()+':'+o.precision);
    if(!model)continue;
    const key=o.miner+'|'+model;
    if(seen.has(key))continue;
    seen.add(key);
    candidates.push({miner:o.miner,model,modelHash:o.modelHash,precision:o.precision,minEscrow:o.minEscrow});
  }
  candidates.sort((a,b)=>BigInt(a.minEscrow)<BigInt(b.minEscrow)?-1:BigInt(a.minEscrow)>BigInt(b.minEscrow)?1:0);
  return candidates.slice(0,limit);
}
export async function probe({limit=5}={}){
  const [catalog,feed]=await Promise.all([getJson(MODEL_URL),getJson(OFFER_URL)]);
  const candidates=collect(catalog,feed,limit);
  const summary={mode:'READ_ONLY',chain:'testnet',source:INDEXER_URL,
    catalogModels:Array.isArray(catalog?.data)?catalog.data.length:0,
    metadataRows:Array.isArray(feed?.data)?feed.data.length:0,
    examined:candidates.length,matched:0,unverified:0,errors:[],
    paymentAttempted:false,endpointProofChecked:false,settlementChecked:false};
  let api;
  try{
    api=await connectFlopApi(PROFILE.rpc,undefined,{expectedGenesisHash:PROFILE.expectedGenesisHash});
    for(const c of candidates){
      try{
        const check=await listDirectSessionOffers({
          api:FlopClient.fromApiReadOnly(api).api,
          indexerUrl:INDEXER_URL,
          miner:c.miner,
          modelHash:Buffer.from(c.modelHash.slice(2),'hex'),
          precision:c.precision,
          maxFlop:BigInt(c.minEscrow),
        });
        const hits=check?.offers||[];
        if(hits.length)summary.matched++;
        else summary.unverified++;
        console.log(JSON.stringify({miner:c.miner.slice(0,10)+'…',model:c.model,minEscrowRaw:c.minEscrow,
          signatureAndNonceVerified:hits.length>0,offers:hits.length,endpointProofVerified:false,
          paymentSafe:false,finalizedBlock:check?.finalizedBlock?.toString?.()||null}));
      }catch(e){summary.unverified++;summary.errors.push(String(e?.message||e).slice(0,150));}
    }
  }finally{try{await api?.disconnect()}catch{}}
  return summary;
}
if(process.argv[1]&&import.meta.url.endsWith(process.argv[1].replaceAll('\\','/'))){
  probe().then(x=>{console.log(JSON.stringify({summary:x}));
    if(x.errors.length)process.exitCode=1;
  }).catch(e=>{console.error('VERIFY_FAILED: '+String(e?.message||e).slice(0,220));process.exitCode=1});
}
