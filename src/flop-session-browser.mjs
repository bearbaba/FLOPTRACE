// FLOPTRACE opt-in Testnet direct session. Keys/signing remain in the wallet extension.
// No backend custody, repeated transaction submissions or fake vouchers.
import * as sdk from '@flop-labs/sdk/browser';
const RPC='wss://testnet.flop.network';
const GENESIS='0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800';
const INDEX='https://flop.tensormesh.app';
function amountToRaw(value){
  if(typeof value!=='number'||!Number.isFinite(value)||value<0.90||value>10)
    throw Error('Invalid user-approved Test FLOP maximum');
  return BigInt(Math.round(value*1000000))*1000000000000n;
}
function hex(value){
  if(value==null)return null;
  if(typeof value==='string')return value;
  if(value instanceof Uint8Array)return '0x'+Array.from(value,b=>b.toString(16).padStart(2,'0')).join('');
  return null;
}
function safeText(value){return typeof value==='string'?value.slice(0,12000):null;}
export async function runOneDirectSession({
  address,extensionSigner,miner,endpoint,model,prompt,maxFlop,maxTokens=200,
  onUpdate=()=>{}
}){
  if(typeof sdk.connectFlopApi!=='function'||typeof sdk.runDirectSession!=='function')
    throw Error('Installed FLOP SDK build does not support browser-side direct sessions.');
  if(!/^5[1-9A-HJ-NP-Za-km-z]{40,60}$/.test(address||'')||
    !/^5[1-9A-HJ-NP-Za-km-z]{40,60}$/.test(miner||''))
    throw Error('Invalid SS58 account or miner.');
  const url=new URL(endpoint);
  if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||
      url.search||url.hash||!url.hostname.includes('.'))
    throw Error('Expected miner HTTPS origin.');
  if(typeof prompt!=='string'||!prompt.trim()||prompt.length>4000)
    throw Error('Prompt is empty or too long.');
  if(!/^[a-zA-Z0-9._/-]{3,100}$/.test(model||''))throw Error('Unsupported model identifier.');
  if(!extensionSigner||typeof extensionSigner.signPayload!=='function'||
      typeof extensionSigner.signRaw!=='function')throw Error('SubWallet cannot sign.');
  if(!Number.isSafeInteger(maxTokens)||maxTokens<16||maxTokens>512)
    throw Error('Invalid max tokens.');
  const budgetRaw=amountToRaw(maxFlop);
  let api,channelId=null;
  try{
    onUpdate({stage:'connecting',message:'Connecting to pinned FLOP Testnet…'});
    api=await sdk.connectFlopApi(RPC,undefined,{expectedGenesisHash:GENESIS});
    const hash=(await api.rpc.chain.getBlockHash(0)).toHex().toLowerCase();
    if(hash!==GENESIS)throw Error('Testnet genesis mismatch. Refusing to sign.');
    const free=BigInt((await api.query.system.account(address)).data.free.toString());
    if(free<budgetRaw+30000000000000000n)
      throw Error('Insufficient Test FLOP to cover escrow plus a fee reserve.');
    const signer={address,signer:extensionSigner};
    onUpdate({stage:'awaiting-signature',message:'Confirm the expected escrow and fee in SubWallet.'});
    const result=await sdk.runDirectSession({
      api,signer,miner,endpoint:url.origin,model,
      chat:{
        version:'flop.chat-turn.v2',
        model,
        messages:[
          {role:'system',content:'You are a helpful assistant. Give accurate and concise answers; acknowledge uncertainty. /no_think'},
          {role:'user',content:prompt.trim()}
        ]
      },
      maxTokens,maxDurationSeconds:1200,maxFlop:budgetRaw,
      via:'force',indexerUrl:INDEX,
      onPrepared:async(intent)=>{
        channelId=hex(intent.channelId);
        onUpdate({stage:'opened',message:'Channel opened, waiting for miner.',channelId});
      },
      onVerified:async(receipt)=>{
        onUpdate({stage:'verified',message:'Answer verified. Waiting for settlement.',channelId,
          outputBytes:receipt.output instanceof Uint8Array?receipt.output.length:null});
      }
    });
    const s=result.settlement||{};
    return {channelId:hex(result.channelId)||channelId,
      reply:safeText(result.reply),txHash:hex(result.settleTx)||hex(s.txHash),
      minerPaidRaw:s.minerPaid?.toString?.()||null,
      gn:s.aggregateGn?.toString?.()||null,
      cooperative:s.cooperative===true,
      stage:'settled',verified:true};
  }catch(error){
    const diag=typeof sdk.getDirectSessionDiagnostics==='function'?sdk.getDirectSessionDiagnostics(error):null;
    const id=hex(error?.channelId)||channelId||null;
    if(id)onUpdate({stage:'needs-recovery',message:'Session failed; inspect the channel and escrow before any retry.',channelId:id});
    const e=new Error(String(error?.message||error).slice(0,350));
    e.channelId=id;
    e.diagnostics=diag?String(JSON.stringify(diag)).slice(0,600):null;
    throw e;
  }finally{
    try{await api?.disconnect();}catch{}
  }
}
