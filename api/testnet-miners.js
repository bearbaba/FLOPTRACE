// Read-only third-party Testnet miner discovery. No wallet keys, arbitrary URLs or payments.
const DIRECTORY='https://flop.tensormesh.app/api/miners';
const TIMEOUT_MS=5500;
function normalizeRow(row){
  if(!row||typeof row!=='object')return null;
  const miner=typeof row.miner==='string'?row.miner:'';
  const model=typeof row.model==='string'?row.model:'';
  const endpoint=typeof row.endpoint==='string'?row.endpoint:'';
  // Never forward arbitrary provider strings as executable commands or network targets.
  if(!/^5[1-9A-HJ-NP-Za-km-z]{40,60}$/.test(miner))return null;
  if(!/^[a-zA-Z0-9._/-]{3,100}$/.test(model))return null;
  let parsed;
  try{parsed=new URL(endpoint);}catch{return null;}
  if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.hash||
     parsed.port||parsed.search||!parsed.hostname||parsed.hostname==='localhost'||
     parsed.hostname.endsWith('.local')||/^\d+\.\d+\.\d+\.\d+$/.test(parsed.hostname))return null;
  const min=Number(row.minEscrowFlop);
  return {miner,model,endpoint:parsed.origin,
    minEscrowFlop:Number.isFinite(min)&&min>=0.01&&min<=10000?min:null};
}
async function discover(fetchImpl=fetch){
  const response=await fetchImpl(DIRECTORY,{method:'GET',headers:{Accept:'application/json'},
    redirect:'error',signal:AbortSignal.timeout(TIMEOUT_MS)});
  if(!response.ok)throw Error('Directory unavailable');
  const body=await response.json();
  if(!Array.isArray(body?.data))throw Error('Unexpected directory format');
  return body.data.slice(0,80).map(normalizeRow).filter(Boolean).slice(0,25);
}
async function handler(req,res){
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET')return res.status(405).json({error:'GET only'});
  try{
    const miners=await discover();
    return res.status(200).json({source:DIRECTORY,official:false,verified:false,
      note:'Third-party directory only. Revalidate miner, signed offer, minimum escrow and fees before spending.',
      miners});
  }catch{
    return res.status(503).json({source:DIRECTORY,official:false,verified:false,
      miners:[],error:'Third-party miner directory not reachable or not valid. No eligibility or readiness inferred.'});
  }
}
module.exports=handler;
module.exports.discover=discover;
module.exports.normalizeRow=normalizeRow;
