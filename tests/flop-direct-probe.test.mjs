import test from 'node:test';
import assert from 'node:assert/strict';
import {amount,format,inspect,run} from '../scripts/flop-direct-probe.mjs';

const GENESIS='0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800';
const hash='0x'+'a'.repeat(64);
const model='qwen/qwen3-8b';
const catalog={data:[{id:model,'x-flop':{model_hash:hash,precision:2}}]};
const offer={miner:'5GR25sirqtkkqErteRnGkWjJscEAranbhz86bFKU25tmdxNK',
  modelHash:hash,precision:2,enclaveKey:'0x'+'b'.repeat(64),
  minEscrow:'3500000000000000000',maxTurns:1,maxDuration:'1200',
  reattestEvery:1,expiry:'1050',nonce:'1'};
const item={offer,minerSignature:'0x'+'c'.repeat(128),
  endpoint:'https://m47.flopmesh.com/',routable:true,capacity_fits:true,capacity_free_slots:4};
const check=(patch={},budget='4',head=1000n)=>{
  const updated={...item,...patch,offer:{...offer,...(patch.offer||{})}};
  return inspect(catalog,{data:[updated]},{model,budget,head});
};
test('exact 18-decimal FLOP units without floating-point rounding',()=>{
  assert.equal(amount('3.5'),3500000000000000000n);
  assert.equal(format(amount('0.000000000000000001')),'0.000000000000000001');
  assert.equal(format(amount('9.123000')),'9.123');
  for(const x of [3.5,'-1','NaN','1e3','01','1.','0.0000000000000000001'])
    assert.throws(()=>amount(x));
});
test('well shaped metadata is only UNVERIFIED offer discovery',()=>{
  const r=check();
  assert.equal(r.status,'OFFERS_UNVERIFIED');
  assert.equal(r.candidateCount,1);
  assert.equal(r.affordable,1);
  assert.equal(r.candidates[0].signatureVerified,false);
  assert.equal(r.candidates[0].endpointProofVerified,false);
});
test('budget threshold cannot round 3.5 FLOP down to 1 FLOP',()=>{
  assert.equal(check({},'1').affordable,0);
  assert.equal(check({},'3.499999999999999999').affordable,0);
  assert.equal(check({},'3.5').affordable,1);
});
test('expired or mismatched offer never becomes a candidate',()=>{
  assert.equal(check({offer:{expiry:'999'}}).candidateCount,0);
  assert.equal(check({offer:{modelHash:'0x'+'d'.repeat(64)}}).candidateCount,0);
  assert.equal(check({offer:{precision:1}}).candidateCount,0);
  assert.equal(check({offer:{minEscrow:'1e18'}}).candidateCount,0);
});
test('unsafe endpoint, corrupt signature or no capacity rejected',()=>{
  for(const change of [{minerSignature:'invalid'},{endpoint:'http://127.0.0.1:8645/'},
    {endpoint:'https://localhost/'},{endpoint:'https://10.1.2.3/'},
    {endpoint:'https://miner.example/path'},{capacity_fits:false},{capacity_free_slots:0},
    {offer:{enclaveKey:'bad'}},{offer:{miner:'did:key:zFake'}}]){
    assert.equal(check(change).candidateCount,0,JSON.stringify(change));
  }
});
test('invalid catalog, unknown offer index or missing head fail closed',()=>{
  assert.equal(inspect({data:[]},{data:[item]},{model,head:1000n}).status,'MODEL_IDENTITY_UNVERIFIED');
  assert.equal(inspect(catalog,{data:null},{model,head:1000n}).status,'INDEX_UNAVAILABLE');
  assert.equal(inspect(catalog,{data:[item]},{model}).status,'HEAD_UNVERIFIED');
});
function fake({genesis=GENESIS,offline=false,offers={data:[item]}}={}){
  const calls=[];
  const request=async(url,options)=>{
    calls.push({url,method:options.method,body:options.body});
    if(url==='https://testnet.flop.network/'){
      if(offline)throw Error('offline');
      const method=JSON.parse(options.body).method;
      return {ok:true,text:async()=>JSON.stringify({id:1,result:method==='chain_getBlockHash'?genesis:{number:'0x3e8'}})};
    }
    if(url==='https://gateway.testnet.flop.network/v1/models')
      return {ok:true,text:async()=>JSON.stringify(catalog)};
    if(url==='https://flopmesh.com/api/session-offers')
      return {ok:true,text:async()=>JSON.stringify(offers)};
    throw Error('Unrecognized URL');
  };
  return {request,calls};
}
test('probe only GETs metadata and POSTs read-only JSON-RPC',async()=>{
  const {request,calls}=fake();
  const result=await run({model,budget:'1',request});
  assert.equal(result.rpcGenesisVerified,true);
  assert.equal(result.discovery.affordable,0);
  assert.equal(result.safeToFund,false);
  assert.equal(result.inferenceVerified,false);
  assert.equal(result.settlementVerified,false);
  assert.equal(result.voucherVerified,false);
  assert.equal(result.transactionBroadcast,false);
  assert.deepEqual(calls.map(x=>x.method).sort(),['GET','GET','POST','POST']);
  assert.deepEqual(calls.filter(x=>x.method==='POST').map(x=>JSON.parse(x.body).method).sort(),['chain_getBlockHash','chain_getHeader']);
});
test('wrong genesis or unreachable RPC blocks Testnet discovery',async()=>{
  for(const params of [{genesis:'0x'+'f'.repeat(64)},{offline:true}]){
    const result=await run({model,request:fake(params).request});
    assert.equal(result.rpcGenesisVerified,false);
    assert.equal(result.discovery.status,'GENESIS_UNVERIFIED');
    assert.equal(result.safeToFund,false);
  }
});
test('malformed index response is not a paid inference success',async()=>{
  const result=await run({model,request:fake({offers:{error:'unavailable'}}).request});
  assert.equal(result.discovery.status,'INDEX_UNAVAILABLE');
  assert.equal(result.inferenceVerified,false);
});
