// Pilot-safe HTTPS miner endpoint policy.
// An indexer listing is NOT trust: still require signed offer, finalized nonce,
// miner calibration and fresh /session/info-proof attestation before payment.
// Keep new domains exact until operator ownership/endpoint proof is reviewed.
const ALLOWED_SUFFIXES=Object.freeze([
 '.flopmesh.com','.f.tensormesh.app','.technocore-lab.com',
 '.outcrop.vc','.gpupark.xyz'
]);
const ALLOWED_EXACT=new Set([
 'neuf-05.trenddddd.com'
]);
function hostAllowed(value){
 if(typeof value!=='string'||value.length>250)return false;
 try{
  const u=new URL(value);
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||
     u.port||u.pathname!=='/')return false;
  const h=u.hostname.toLowerCase();
  const labels=h.split('.');
  if(labels.length<3||labels.some(x=>x.length<1||x.length>63||
     !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(x)))return false;
  return ALLOWED_EXACT.has(h)||ALLOWED_SUFFIXES.some(s=>h.endsWith(s));
 }catch{return false}
}
module.exports={hostAllowed};
