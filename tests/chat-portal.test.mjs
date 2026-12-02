import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const handler=require('../api/chat-offers.js');
const hash='0x'+'a'.repeat(64),enclave='0x'+'b'.repeat(64);
const GENESIS='0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800';
const addr='5GpF3ztimbYePQTQymbnjr6VKhkpYbphggmkLVPEm4dydDaK';
const catalog={data:[{id:'qwen/qwen3-8b','x-flop':{model_hash:hash,precision:2}}]};
const good={offer:{miner:addr,modelHash:hash,precision:2,enclaveKey:enclave,minEscrow:'3500000000000000000',
  expiry:'569999',nonce:'1'},minerSignature:'0x'+'c'.repeat(128),endpoint:'https://m4.flop.outcrop.vc/',
  routable:true,capacity_fits:true,capacity_free_slots:2};
function req(method='GET'){return{method};}
function res(){return{headers:{},code:200,setHeader(k,v){this.headers[k]=v;return this},
  status(n){this.code=n;return this},json(body){this.body=body;return this}};}
test('read-only parser finds priced offers but never enables payments',()=>{
 const list=handler.parse(catalog,{data:[good]},569000);
 assert.equal(list.length,1);
 assert.equal(list[0].model,'qwen/qwen3-8b');
 assert.equal(list[0].minimumFlop,'3.5');
 assert.equal(list[0].paymentEnabled,false);
 assert.equal(list[0].signatureVerified,false);
 assert.equal(list[0].endpointVerified,false);
});
test('wrong model, expiry, endpoint, capacity and signatures fail closed',()=>{
 for(const patch of [
  {minerSignature:'invalid'},{endpoint:'http://localhost/'},{endpoint:'https://127.0.0.1/'},
  {endpoint:'https://evil.test/'},{capacity_fits:false},{capacity_free_slots:0},
  {offer:{...good.offer,expiry:'569000'}},{offer:{...good.offer,minEscrow:'-1'}},
  {offer:{...good.offer,modelHash:'0x'+'d'.repeat(64)}}
 ]){
  assert.equal(handler.parse(catalog,{data:[{...good,...patch}]},569000).length,0,JSON.stringify(patch));
 }
});
test('backend only reads pinned RPC/catalogue/indexer and never signs or pays',async()=>{
 const previous=globalThis.fetch,calls=[];
 globalThis.fetch=async(url,opts={})=>{
  calls.push({url,method:opts.method||'GET',body:opts.body});
  const content=url.includes('flopmesh.com')?{data:[good]}:
    url.includes('/v1/models')?catalog:
    JSON.parse(opts.body).method==='chain_getBlockHash'?{id:1,result:GENESIS}:{id:1,result:{number:'0x8b080'}};
  return{ok:true,text:async()=>JSON.stringify(content)};
 };
 try {
  const r=res();await handler(req(),r);
  assert.equal(r.code,200);assert.equal(r.body.status,'READ_ONLY');
  assert.equal(r.body.offers.length,1);assert.equal(r.body.paymentEnabled,false);
  assert.equal(r.body.chatEnabled,false);
  assert.deepEqual(calls.map(x=>x.method).sort(),['GET','GET','POST','POST']);
  assert.deepEqual(calls.filter(x=>x.body).map(x=>JSON.parse(x.body).method).sort(),['chain_getBlockHash','chain_getHeader']);
 }finally{globalThis.fetch=previous}
});
test('genesis mismatch disables offer discovery even if index returns candidates',async()=>{
 const prev=globalThis.fetch;
 globalThis.fetch=async(url,opts={})=>{
  const content=url.includes('flopmesh.com')?{data:[good]}:
    url.includes('/v1/models')?catalog:
    JSON.parse(opts.body).method==='chain_getBlockHash'?{id:1,result:'0x'+'f'.repeat(64)}:{id:1,result:{number:'0x8b080'}};
  return{ok:true,text:async()=>JSON.stringify(content)};
 };
 try{const r=res();await handler(req(),r);assert.equal(r.body.status,'GENESIS_UNVERIFIED');assert.equal(r.body.offers.length,0)}
 finally{globalThis.fetch=prev}
});
test('non-GET requests are rejected',async()=>{
 const r=res();await handler(req('POST'),r);assert.equal(r.code,405);
});
test('static portal has wallet, miner and FLOP choices but NO enabled payment action',async()=>{
 const html=await readFile(new URL('../chat/index.html',import.meta.url),'utf8');
 const js=await readFile(new URL('../chat/app.js',import.meta.url),'utf8');
 const home=await readFile(new URL('../index.html',import.meta.url),'utf8');
 const routes=JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
 for(const id of ['connect','accounts','disconnect','miner','flopAmount','prompt','send','offerStatus'])
  assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/id="send" disabled/);
 assert.match(js,/\$\('send'\)\.disabled=true/);
 assert.match(js,/injectedWeb3/);
 assert.doesNotMatch(js,/signPayload|signRaw|sendTransaction|transfer|runDirectSession|openChannel|mnemonic|privateKey/);
 assert.match(home,/href="\/chat\/"/);
 assert.ok(routes.rewrites.some(x=>x.source==='/chat'&&x.destination==='/chat/index.html'));
});
