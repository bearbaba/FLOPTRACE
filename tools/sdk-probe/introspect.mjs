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
