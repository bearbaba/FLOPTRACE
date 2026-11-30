// FLOP Testnet wallet balance / agent voucher: read-only and fail-closed.
const {ApiPromise,WsProvider}=require('@polkadot/api');
const {decodeAddress,encodeAddress,cryptoWaitReady}=require('@polkadot/util-crypto');
const RPC='wss://testnet.flop.network';
const GENESIS='0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800';
const TIMEOUT=10500;
function withTimeout(promise){
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Chain RPC timeout')),TIMEOUT);})])
    .finally(()=>clearTimeout(timer));
}
function amount(raw){
  const value=BigInt(raw);
  if(value<0n)return null;
  // FLOP Testnet uses 18 decimals; show 6 decimal places without floating-point BigInt overflow.
  return Number(value/1000000000000n)/1000000;
}
async function lookup(address,create=()=>ApiPromise.create({
  provider:new WsProvider(RPC,2500),noInitWarn:true,throwOnConnect:true
})){
  await cryptoWaitReady();
  const publicKey=decodeAddress(address);
  if(publicKey.length!==32||encodeAddress(publicKey,42)!==address)throw Error('Invalid FLOP SS58 account');
  let api;
  try{
    api=await withTimeout(create());
    const genesis=(await withTimeout(api.rpc.chain.getBlockHash(0))).toHex().toLowerCase();
    if(genesis!==GENESIS)throw Error('Testnet genesis mismatch');
    const [account,head,config]=await withTimeout(Promise.all([
      api.query.system.account(address),
      api.rpc.chain.getHeader(),
      api.query.retainedBootstrap.configuration()
    ]));
    const free=amount(account.data.free.toBigInt());
    const instruments=config?.toJSON()?.deployment?.instruments;
    let voucher=null;
    if(Array.isArray(instruments)&&instruments.length&&instruments[0]!==null){
      try{
        const asset=await withTimeout(api.query.assets.account(instruments[0],address));
        if(asset.isSome)voucher=amount(asset.unwrap().balance.toBigInt());
        else voucher=0;
      }catch{voucher=null;}
    }
    return {network:'testnet',genesisHash:genesis,address,freeFlop:free,voucher,
      finalizedHead:head.number.toNumber(),source:'FLOP Testnet RPC',verified:true};
  }finally{
    try{await api?.disconnect();}catch{}
  }
}
async function handler(req,res){
  res.setHeader('Cache-Control','public, s-maxage=15, stale-while-revalidate=15');
  res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET')return res.status(405).json({error:'GET only'});
  const address=typeof req.query?.address==='string'?req.query.address.trim():'';
  if(address.length<40||address.length>65||!/^5[1-9A-HJ-NP-Za-km-z]+$/.test(address))
    return res.status(400).json({error:'Valid public FLOP SS58 address required'});
  try{return res.status(200).json(await lookup(address));}
  catch{return res.status(503).json({error:'Cannot verify wallet balances on FLOP Testnet right now. No amounts inferred.',verified:false});}
}
module.exports=handler;
module.exports.lookup=lookup;
module.exports.amount=amount;
