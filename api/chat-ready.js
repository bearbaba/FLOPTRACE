// Read-only FLOP Testnet inventory: fail closed, never advertise unverified offers.
// Validates cryptographic miner consent, finalized nonce/calibration, registered
// model and fresh signed endpoint challenge. Does NOT prove inference or settlement.
'use strict';
const relay=require('./chat-ws.js');
const discovery=require('./chat-offers.js');
const MAX_FLOP=5n*10n**18n;
// Signed Testnet offer lifetimes in the index feed are often only 40–60 blocks.
const MIN_BLOCKS_BEFORE_PROOF=30n;
const MIN_BLOCKS_AFTER_PROOF=16n;
let active=0;
const recent=new Map();
async function findReady(){
 let api;
 const [sdk,util]=await Promise.all([import('@flop-labs/sdk'),import('@polkadot/util-crypto')]);
 await util.cryptoWaitReady();
 try{
  const p=sdk.getFlopNetworkProfile('testnet');
  api=await sdk.connectFlopApi(p.rpc,undefined,{expectedGenesisHash:p.expectedGenesisHash});
  const scans=await Promise.allSettled([discovery.discoverOperator(),discovery.discover()]);
  const sources=scans.filter(x=>x.status==='fulfilled'&&x.value.status==='READ_ONLY').map(x=>x.value);
  if(!sources.length)throw Error('All offer sources unavailable');
  const head=Math.max(...sources.map(x=>x.headBlock));
  const all=sources.flatMap(x=>x.offers.map(o=>({...o,source:o.source||x.source||'flopmesh'})));
  const affordable=all.filter(o=>discovery.decimalToUnits(o.minimumFlop)<=MAX_FLOP);
  const candidates=affordable.filter(o=>
   BigInt(o.expiryBlock)-BigInt(head)>=MIN_BLOCKS_BEFORE_PROOF).slice(0,8);
  const verified=[];
  for(let i=0;i<candidates.length&&verified.length<3;i+=2){
   const result=await Promise.allSettled(candidates.slice(i,i+2).map(async offer=>{
    await relay.preflight({
     wallet:offer.miner,miner:offer.miner,endpoint:offer.endpoint,model:offer.model,
     modelHash:offer.modelHash,precision:offer.precision,enclaveKey:offer.enclaveKey,
     minerSignature:offer.minerSignature,offerNonce:offer.offerNonce,
     flop:offer.minimumFlop,prompt:'READ_ONLY_NO_INFERENCE'
    },api,sdk,util,{skipBalance:true});
    return {...offer,signatureVerified:true,endpointVerified:true,finalizedChainChecked:true,
     preflightVerifiedAt:new Date().toISOString(),paymentEnabled:false};
   }));
   const finalHash=await api.rpc.chain.getFinalizedHead();
   const lastBlock=BigInt((await api.rpc.chain.getHeader(finalHash)).number.toString());
   for(const item of result)if(item.status==='fulfilled'&&verified.length<3){
    const offer=item.value;
    // Ensure a human can still inspect and authorize a signed offer before expiry.
    // A pass with only a dozen remaining blocks must never be advertised as ready.
    if(BigInt(offer.expiryBlock)-lastBlock<MIN_BLOCKS_AFTER_PROOF)continue;
    verified.push({...offer,remainingBlocksAtCheck:(BigInt(offer.expiryBlock)-lastBlock).toString()});
   }
  }
  return {status:verified.length?'VERIFIED_READ_ONLY':'NONE_VERIFIED',
   offers:verified,examined:candidates.length,observedAt:new Date().toISOString(),
   discovery:{candidateOffers:all.length,underBudget:affordable.length,
      safeExpiryCandidates:candidates.length,verifiedCount:verified.length},
   minRemainingBlocksForDisplay:MIN_BLOCKS_AFTER_PROOF.toString(),
   headBlock:head,source:'verified signed offers and miner proofs',
   statement:'Only preflight verified; no inference/settlement claimed',paymentAttempted:false};
 }finally{try{await api?.disconnect()}catch{}}
}
async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET')return res.status(405).json({status:'ERROR',offers:[],reason:'GET_ONLY'});
 const ip=String(req.headers?.['x-forwarded-for']||req.socket?.remoteAddress||'anonymous').split(',')[0].slice(0,64);
 const now=Date.now();
 if(now-(recent.get(ip)||0)<8000)return res.status(429).json({status:'RETRY_LATER',offers:[],reason:'RATE_LIMIT'});
 if(active>=2)return res.status(503).json({status:'RETRY_LATER',offers:[],reason:'CAPACITY'});
 recent.set(ip,now);
 if(recent.size>1000)for(const [key,t]of recent)if(now-t>60000)recent.delete(key);
 active++;
 try{return res.status(200).json(await findReady())}
 catch(e){console.warn('[chat-ready] verification unavailable:',String(e?.message||e).slice(0,170));return res.status(503).json({status:'UPSTREAM_UNAVAILABLE',offers:[],
    reason:'Cannot verify current live miner offers',paymentAttempted:false})}
 finally{active--}
}
module.exports=handler;
module.exports.findReady=findReady;
