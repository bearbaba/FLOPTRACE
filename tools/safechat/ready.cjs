#!/usr/bin/env node
// Local SafeChat preflight list. Never requests a signature or spends Test FLOP.
(async()=>{
 const x=await require('../../api/chat-ready.js').findReady();
 console.log('FLOP SafeChat | verified offers only | no wallet required');
 console.log('Preflight verified: '+x.offers.length+' / inspected '+x.examined);
 for(const o of x.offers){
  console.log(o.model+' | '+o.minimumFlop+' Test FLOP escrow | '+o.miner);
  console.log('  '+o.endpoint);
 }
 if(!x.offers.length)console.log('No verified miner right now. Do not send funds.');
 console.log('Verified offer/endpoint does not guarantee an AI reply or settlement.');
})().catch(e=>{console.error('CHECK_FAILED '+String(e?.message||e).slice(0,160));process.exitCode=1});
