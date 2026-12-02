import fs from 'node:fs';
import {createRequire} from 'node:module';
import * as sdk from '@flop-labs/sdk';
const require=createRequire(import.meta.url);
const sdkPath=require.resolve('@flop-labs/sdk');
const root=sdkPath.slice(0,sdkPath.lastIndexOf('/dist/'))||sdkPath.slice(0,sdkPath.lastIndexOf('/lib/'));
const pkg=JSON.parse(fs.readFileSync(root+'/package.json','utf8'));
console.log('PKG',JSON.stringify({version:pkg.version,module:pkg.module,main:pkg.main,browser:pkg.browser,exports:pkg.exports}));
console.log('FUNCTIONS',Object.keys(sdk).filter(x=>/browser|compute|session|flop|connect/i.test(x)).slice(0,80));
console.log('COMPUTE_CHANNEL_KEYS',Object.keys(sdk.computeChannel||{}).filter(x=>/info|proof|ready|offer|fetch/i.test(x)));
console.log('PROOF_FUNC',String(sdk.computeChannel?.fetchSessionInfoEvidence).slice(0,2600));
for(const sub of ['@flop-labs/sdk/browser','@flop-labs/sdk/react']){
  try {const m=await import(sub);console.log('SUBPATH',sub,'works',Object.keys(m).slice(0,25));}
  catch(e){console.log('SUBPATH',sub,'ERROR',String(e.message).slice(0,240));}
}

const browserFile=root+'/'+(pkg.browser||'dist/bundle/index.esm.js');
const stat=fs.statSync(browserFile);
const bundleStart=fs.readFileSync(browserFile,'utf8').slice(0,650);
console.log('BROWSER_BUNDLE',JSON.stringify({bytes:stat.size,first:bundleStart.slice(0,350),
  browserFile,hasDirectSession:bundleStart.includes('runDirectSession')}));
const mod=await import('@flop-labs/sdk/browser');
console.log('BROWSER_RUNTIME',JSON.stringify({
  hasRunDirectSession:typeof mod.runDirectSession==='function',
  hasOffers:typeof mod.listDirectSessionOffers==='function',
  hasProof:typeof mod.computeChannel?.fetchSessionInfoEvidence==='function',
  hasConnect:typeof mod.connectFlopApi==='function',
}));
console.log('PROOF_VERIFY_FUNC',String(sdk.computeChannel.verifySessionInfoEvidence).slice(0,6500));

console.log('CHANNEL_ID_API',JSON.stringify({inNamespace:typeof sdk.computeChannel?.channelIdV1,topLevel:typeof sdk.channelIdV1}));

console.log('OFFER_OPEN_CALL',String(sdk.computeChannel.offerOpenCall).slice(0,2500));

console.log('RUNTIME_EXPORTS',JSON.stringify({root:typeof sdk.createDirectSessionRuntime,nested:typeof sdk.computeChannel?.createDirectSessionRuntime,modelHash:typeof sdk.computeChannel?.modelIdentityHash}));

const directFile=root+'/dist/compute-channel/direct-session.js';
const d=fs.readFileSync(directFile,'utf8');
for(const term of ['const signed = offers.find','const signed=','if (signed) {','via === "offer"','onVerified','const result =','onPrepared']){
 const k=d.indexOf(term);if(k>=0)console.log('DIRECT_IMPL',JSON.stringify({term,code:d.slice(Math.max(0,k-400),Math.min(d.length,k+3600))}));
}
console.log('CHANNEL_ID_FN',String(sdk.computeChannel.channelIdV1).slice(0,1400));
