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
