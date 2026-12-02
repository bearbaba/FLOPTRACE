import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const backend=require('../api/chat-ws.js');
test('5 Test FLOP hard cap can be compared in exact raw units',()=>{
 assert.equal(backend.fromDecimal('2.5'),2500000000000000000n);
 assert.equal(backend.fromDecimal('5'),5000000000000000000n);
 for(const x of ['-1','NaN','1e4','2.','0.0000000000000000001',5])assert.throws(()=>backend.fromDecimal(x));
});
test('never connect server to localhost, private host, IP, URL with credentials or unsupported origins',()=>{
 for(const url of ['http://miner-01.technocore-lab.com/','https://localhost/','https://127.0.0.1/',
  'https://miner.evil.com/','https://user:pass@miner-01.technocore-lab.com/',
  'https://miner-01.technocore-lab.com/path','https://miner-01.technocore-lab.com/?key=x',
  'https://miner-01.technocore-lab.com.attacker.example/'])assert.equal(backend.hostAllowed(url),false,url);
 assert.equal(backend.hostAllowed('https://miner-01.technocore-lab.com/'),true);
});
test('web client requires user-approved SubWallet signatures and persists journal before paying',async()=>{
 const js=await readFile(new URL('../chat/pay.js',import.meta.url),'utf8');
 const api=await readFile(new URL('../api/chat-ws.js',import.meta.url),'utf8');
 assert.match(js,/window\.confirm/);
 assert.match(js,/ext\.signer\.signPayload/);
 assert.match(js,/localStorage\.setItem\(JOURNAL/);
 assert.match(js,/intent-persisted/);
 assert.match(api,/await requirePersisted/);
 assert.match(api,/args\[0\]\?\.nonce/);
 assert.match(api,/predictedChannelId=toHex/);
 assert.match(api,/signedOffer!==t.signature/);
 assert.match(api,/beforeOpen:async/);
 assert.match(api,/via:'offer'/);
 assert.match(api,/fetchSessionInfoEvidence/);
 assert.match(api,/listDirectSessionOffers/);
 assert.match(api,/confirmSettlement/);
 assert.doesNotMatch(js,/seedPhrase|import-phrase|mnemonicToMiniSecret|privateKey/);
});
test('socket server module exports a Node HTTP server',()=>{
 assert.equal(typeof backend.createServer,'function');
 const server=backend.createServer();
 assert.equal(typeof server.listen,'function');
 server.close();
});
test('no production secret wallet or central payment is ever configured',async()=>{
 const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
 assert.equal(pkg.dependencies['@flop-labs/sdk'],'0.14.1');
 assert.equal(pkg.dependencies.ws,'8.23.1');
 const js=await readFile(new URL('../api/chat-ws.js',import.meta.url),'utf8');
 assert.doesNotMatch(js,/addFromUri|addFromSeed|privateKey:|mnemonic:|new Keyring/);
});

test('WebSocket relay accepts same-origin visitor only and rejects malformed messages',async()=>{
 const wsPkg=require('ws');
 const server=backend.createServer();
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const port=server.address().port;
 try{
  const connection=new wsPkg.WebSocket('ws://127.0.0.1:'+port+'/',{
   origin:'https://demo.vercel.app',headers:{Host:'demo.vercel.app'}
  });
  const out=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('websocket message deadline')),1500);
   connection.on('error',reject);
   connection.on('open',()=>connection.send('not-json'));
   connection.on('message',raw=>{clearTimeout(timer);resolve(JSON.parse(String(raw)))});
  });
  assert.equal(out.type,'error');
  assert.equal(out.error,'Malformed message');
  connection.close();
 }finally{await new Promise(resolve=>server.close(resolve))}
});
test('WebSocket has no auto-sign or auto-payment route',async()=>{
 const code=await readFile(new URL('../api/chat-ws.js',import.meta.url),'utf8');
 assert.match(code,/maxPayload:16000/);
 assert.match(code,/origin==='https:\/\/'\+host/);
 assert.match(code,/requiresReview:true/);
 assert.doesNotMatch(code,/Keyring\(|mnemonicToMiniSecret|signAndSend\(.*privateKey/);
});

test('public read-only offer preflight is same-origin and never signs a wallet',async()=>{
 const check=require('../api/chat-preflight.js');
 assert.equal(check.isOriginAllowed('https://flops.example.vercel.app','flops.example.vercel.app'),true);
 assert.equal(check.isOriginAllowed('https://malicious.example','flops.example.vercel.app'),false);
 assert.equal(check.isOriginAllowed('http://flops.example.vercel.app','flops.example.vercel.app'),false);
 const responses=[];
 const mock=()=>{
  const res={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(body){responses.push({code:this.code,body});return this}};
  return res;
 };
 await check({method:'GET',headers:{}},mock());
 await check({method:'POST',headers:{origin:'https://evil.example',host:'flops.example.vercel.app'}},mock());
 await check({method:'POST',headers:{origin:'https://flops.example.vercel.app',host:'flops.example.vercel.app'},body:{wallet:'bad'}},mock());
 assert.deepEqual(responses.map(x=>x.code),[405,403,400]);
 const js=await readFile(new URL('../chat/verify.js',import.meta.url),'utf8');
 assert.match(js,/api\/chat-preflight/);
 assert.match(js,/ĐÃ XÁC MINH/);
 assert.doesNotMatch(js,/\.signPayload|\.signRaw|signAndSend/);
});

test('paid pilot locked to exact Testnet address and 5 FLOP maximum',async()=>{
 const api=await readFile(new URL('../api/chat-ws.js',import.meta.url),'utf8');
 const browser=await readFile(new URL('../chat/pay.js',import.meta.url),'utf8');
 const config=await readFile(new URL('../api/chat-config.js',import.meta.url),'utf8');
 assert.match(api,/FLOPTRACE_ALLOWED_WALLET/);
 assert.match(api,/5000000000000000000n/);
 assert.match(browser,/amount<=5n\*10n\*\*18n/);
 assert.match(config,/wallet===process.env.FLOPTRACE_ALLOWED_WALLET/);
});

test('pilot host policy allows only exact reviewed new endpoint and rejects lookalikes',async()=>{
 const offer=require('../api/chat-offers.js');
 assert.equal(backend.hostAllowed('https://neuf-05.trenddddd.com/'),true);
 for(const x of [
   'https://neuf-04.trenddddd.com/',
   'https://ada-02.trenddddd.com/',
   'https://neuf-05.trenddddd.com.evil.example/',
   'https://neuf-05.trenddddd.com:8080/',
   'http://neuf-05.trenddddd.com/',
   'https://neuf-05.trenddddd.com/steal',
   'https://127.0.0.1/',
   'https://miner-01.technocore-lab.com.attacker.net/'
 ])assert.equal(backend.hostAllowed(x),false,x);
 const src=await readFile(new URL('../api/chat-offers.js',import.meta.url),'utf8');
 assert.match(src,/!hostAllowed\(row\.endpoint\)/);
 assert.equal(typeof offer.parse,'function');
});
test('UI requires fresh preflight proof; no speculative chat bubble before a confirmed reply',async()=>{
 const pay=await readFile(new URL('../chat/pay.js',import.meta.url),'utf8');
 const verify=await readFile(new URL('../chat/verify.js',import.meta.url),'utf8');
 const app=await readFile(new URL('../chat/app.js',import.meta.url),'utf8');
 assert.match(pay,/proofMatches\(offer,wallet/);
 assert.match(pay,/Date\.now\(\)-p\.verifiedAt<25000/);
 assert.match(pay,/if\(!proofMatches\(o,wallet,budget\)\)/);
 assert.doesNotMatch(pay,/status\('Đang kết nối phiên Testnet…'\);\s*message\('user',prompt\)/);
 assert.match(pay,/if\(data\.reply\)\{/);
 assert.match(verify,/window\.FLOPTRACE_VERIFIED=/);
 assert.match(app,/floptrace:offers-refreshed/);
});

test('SafeChat shows verified current miner candidates only (read-only)',async()=>{
 const source=await readFile(new URL('../api/chat-ready.js',import.meta.url),'utf8');
 const client=await readFile(new URL('../chat/app.js',import.meta.url),'utf8');
 assert.match(source,/relay\.preflight/);
 assert.match(source,/skipBalance:true/);
 assert.match(source,/verified\.length<3/);
 assert.match(source,/signatureVerified:true,endpointVerified:true/);
 assert.match(source,/paymentAttempted:false/);
 assert.match(client,/fetch\('\/api\/chat-ready'/);
 assert.match(client,/data\.status==='VERIFIED_READ_ONLY'/);
 assert.doesNotMatch(client,/fetch\('\/api\/chat-offers'/);
 const handler=require('../api/chat-ready.js');
 const calls=[];
 await handler({method:'POST',headers:{}},{setHeader(){},status(n){this.code=n;return this},json(x){calls.push({code:this.code,...x});return this}});
 assert.equal(calls[0].code,405);
 assert.deepEqual(calls[0].offers,[]);
});

test('live SafeChat inventory refuses signed offers too close to block expiry',async()=>{
 const source=await readFile(new URL('../api/chat-ready.js',import.meta.url),'utf8');
 assert.match(source,/BigInt\(o\.expiryBlock\)-BigInt\(head\)>=MIN_BLOCKS_BEFORE_PROOF/);
 assert.match(source,/BigInt\(offer\.expiryBlock\)-lastBlock<MIN_BLOCKS_AFTER_PROOF/);
 assert.match(source,/MIN_BLOCKS_BEFORE_PROOF=30n/);
 assert.match(source,/MIN_BLOCKS_AFTER_PROOF=16n/);
});

test('pilot signer rejects expiring offer before SubWallet approval',async()=>{
 const server=await readFile(new URL('../api/chat-ws.js',import.meta.url),'utf8');
 assert.match(server,/BigInt\(t\.offer\.expiry\.toString\(\)\)-height<16n/);
 assert.match(server,/No payment made\. Refresh miner/);
});

test('Auto-scanner retries only free read-only discovery; no automatic payment',async()=>{
 const js=await readFile(new URL('../chat/app.js',import.meta.url),'utf8');
 const backend=await readFile(new URL('../api/chat-ready.js',import.meta.url),'utf8');
 assert.match(js,/MAX_EMPTY_SCANS=12,SCAN_INTERVAL_MS=16000/);
 assert.match(js,/if\(scanAttempts>=MAX_EMPTY_SCANS\)/);
 assert.match(js,/if\(scanBusy\|\|window\.FLOPTRACE_VERIFY_PENDING\|\|window\.FLOPTRACE_PAYMENT_ACTIVE/);
 assert.match(js,/if\(document\.hidden\|\|window\.FLOPTRACE_VERIFY_PENDING\|\|window\.FLOPTRACE_PAYMENT_ACTIVE\|\|verifiedSelectionIsFresh\(\)\)/);
 assert.match(js,/fetch\('\/api\/chat-ready'/);
 assert.match(js,/scanStatus\(data\)/);
 assert.match(backend,/discovery:\{candidateOffers:all\.length,underBudget:affordable\.length/);
 assert.doesNotMatch(js,/fetch\('\/api\/chat-ws'/);
});

test('Paid pilot miner selection stays stable during verification or signing and follows nonce refresh',async()=>{
 const app=await readFile(new URL('../chat/app.js',import.meta.url),'utf8');
 const pay=await readFile(new URL('../chat/pay.js',import.meta.url),'utf8');
 const verify=await readFile(new URL('../chat/verify.js',import.meta.url),'utf8');
 assert.match(app,/sameMiner=previous\?offers\.findIndex/);
 assert.match(app,/const nextIndex=kept>=0/);
 assert.match(app,/!window\.FLOPTRACE_VERIFY_PENDING&&!window\.FLOPTRACE_PAYMENT_ACTIVE/);
 assert.match(app,/void refreshOffers\(true\)/);
 assert.doesNotMatch(app,/renderOffers\(\{status:'NONE_VERIFIED',offers:\[\]\}\)/);
 assert.match(pay,/window\.FLOPTRACE_PAYMENT_ACTIVE=true/);
 assert.match(verify,/window\.FLOPTRACE_VERIFY_PENDING=true/);
});

test('verified alternative operator endpoints are exact account bindings',async()=>{
 const policy=require('../lib/miner-hosts.cjs'), offers=require('../api/chat-offers.js');
 const host='https://m2.138-201-203-184.sslip.io/';
 assert.equal(policy.reviewedOperatorMiner(host,'5GdiJAZLRpB4Ps3N8XsXCALwLgyrsSb5beV9xuZQsKevZmA3'),true);
 assert.equal(policy.reviewedOperatorMiner(host,'5GHMyjJepG8u31p5GfMTV4sTLtixSFuoRCuPF9XNzeyVtQ1m'),false);
 for(const url of ['https://m2.138-201-203-184.sslip.io.evil.net/',
 'https://evil.138-201-203-184.sslip.io/',
 'https://m2.138-201-203-184.sslip.io:3000/',
 'http://m2.138-201-203-184.sslip.io/'])
  assert.equal(policy.hostAllowed(url),false,url);
 assert.equal(typeof offers.discoverOperator,'function');
 assert.equal(typeof offers.parseOperator,'function');
});
test('operator path uses independently verified signed offers and adequate duration',async()=>{
 const relay=await readFile(new URL('../api/chat-ws.js',import.meta.url),'utf8');
 const ready=await readFile(new URL('../api/chat-ready.js',import.meta.url),'utf8');
 assert.match(relay,/indexerUrl:t.indexerUrl,via:'offer'/);
 assert.match(relay,/maxDurationSeconds:t.operator\?1200:120/);
 assert.match(relay,/fetchSessionInfoEvidence/);
 assert.match(ready,/discovery\.discoverOperator/);
 assert.match(ready,/MAX_FLOP=5n\*10n\*\*18n/);
});

test('short-lived verified offer is frozen during the explicit wallet approval window',async()=>{
 const ui=await readFile(new URL('../chat/app.js',import.meta.url),'utf8');
 const pay=await readFile(new URL('../chat/pay.js',import.meta.url),'utf8');
 assert.match(ui,/function verifiedSelectionIsFresh\(\)/);
 assert.match(ui,/automatic&&verifiedSelectionIsFresh\(\)/);
 assert.match(ui,/!verifiedSelectionIsFresh\(\)/);
 assert.match(pay,/Date\.now\(\)-p\.verifiedAt<25000/);
 assert.match(pay,/setInterval\(readiness,1000\)/);
 assert.match(pay,/SubWallet chưa yêu cầu ký/);
});
test('server checks payment gate BEFORE RPC/network preflight or wallet signature',async()=>{
 const code=await readFile(new URL('../api/chat-ws.js',import.meta.url),'utf8');
 const g=code.indexOf("if(process.env.FLOPTRACE_PAID_ENABLED!=='true')throw Error('Paid Testnet trial paused");
 const i=code.indexOf("const sdk=await import('@flop-labs/sdk');",g);
 const p=code.indexOf("const t=await preflight(data,localApi,sdk,util);",g);
 assert.ok(g>0&&g<i&&i<p);
});

test('read-only pause is explicit in UI, not a misleading paid sign button',async()=>{
 const code=await readFile(new URL('../chat/pay.js',import.meta.url),'utf8');
 const html=await readFile(new URL('../chat/index.html',import.meta.url),'utf8');
 assert.match(code,/Tạm khóa thanh toán · Chỉ kiểm tra miễn phí/);
 assert.match(code,/Thanh toán đang tạm khóa vì offer ký/);
 assert.match(html,/Thanh toán Testnet đang tạm khóa/);
});
