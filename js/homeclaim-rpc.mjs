// Fixed, read-only JSON-RPC methods; no signer, no submission, no wallet identifiers.
export const RPC='https://testnet.flop.network';
const hash=v=>typeof v==='string'&&/^0x[0-9a-f]{64}$/i.test(v);
export async function inspectFinalizedChain({fetchImpl=fetch,expectedGenesis}={}){
 try{
  let id=0;
  async function read(method,params){
   const current=++id;
   const response=await fetchImpl(RPC,{method:'POST',credentials:'omit',redirect:'error',cache:'no-store',headers:{'content-type':'application/json','accept':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:current,method,params}),signal:AbortSignal.timeout(10000)});
   if(!response.ok)throw Error('RPC HTTP '+response.status);
   const body=await response.json();
   if(body?.id!==current||body.error||body.result==null)throw Error('Invalid RPC response');
   return body.result;
  }
  const genesis=await read('chain_getBlockHash',[0]);
  if(!hash(genesis)||genesis.toLowerCase()!==expectedGenesis)return {verified:false,reason:'GENESIS_MISMATCH'};
  const head=await read('chain_getFinalizedHead',[]);
  if(!hash(head))throw Error('Invalid finalized head');
  const header=await read('chain_getHeader',[head]);
  if(typeof header.number!=='string'||!/^0x[0-9a-f]+$/i.test(header.number))throw Error('Invalid block number');
  return {verified:true,genesis,head,block:BigInt(header.number).toString()};
 }catch{return {verified:false,reason:'RPC_UNAVAILABLE_OR_CORS'}}
}
