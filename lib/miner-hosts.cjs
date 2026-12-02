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
  return ALLOWED_EXACT.has(h)||ALLOWED_SUFFIXES.some(s=>h.endsWith(s))||Object.hasOwn(REVIEWED,h);
 }catch{return false}
}

const OPERATOR_INDEX='https://live.138-201-203-184.sslip.io';
// Published and explicitly reviewed miner/host pairs; never trust *.sslip.io.
const REVIEWED=Object.freeze({
 'm16.138-201-203-184.sslip.io':'5GHMyjJepG8u31p5GfMTV4sTLtixSFuoRCuPF9XNzeyVtQ1m',
 'm2.138-201-203-184.sslip.io':'5GdiJAZLRpB4Ps3N8XsXCALwLgyrsSb5beV9xuZQsKevZmA3',
 'm7.138-201-203-184.sslip.io':'5FhWcieMmxQTPShrMwvirtjgDzYL8KSYg9bfimcgZG17RPkp',
 'm17.138-201-203-184.sslip.io':'5Gk2Heb3QTmdxqW6PHNkJWnhTDmYnfJiiD6rJjzh2BhvTf4M',
 'm11.138-201-203-184.sslip.io':'5CXoZ2p3igZqQgTnTV4WGZ6raVqqEkoD8W94AfuRpeLPjMmY',
 'm12.138-201-203-184.sslip.io':'5EXEoYuofvyav88PC1GY9oSWk3jpyQSSze3zvsQznz5Xc9No',
 'm4.138-201-203-184.sslip.io':'5DnQ7rKgG5GBEVcsMArsRWet2e87fWpk6SqjxFzkCKFKqzr7',
 'm5.138-201-203-184.sslip.io':'5DA5TttecqBwGuC5Pg3A8q4t75WUpBWG3YA8SxcZnPG2phGQ',
 'm8.138-201-203-184.sslip.io':'5E4oVh671nX3nNrETJgFE7ducwJGrMwtApjwCxxpVxFmYz4e',
 'm9.138-201-203-184.sslip.io':'5HEcct9aVtd6yY5WXH5QGYhaziKJJxFqTYe74d8Hg9ngUJih',
 'm13.138-201-203-184.sslip.io':'5FHGhPxN2nKtEK4JWSq51wapY8gCpk8Gu6VthHXSEtnvdfLv',
 'm14.138-201-203-184.sslip.io':'5FEQkKrDWbr6hXbYDgotTC8UafT1h2ahb3EjK1tNgnLox4ki'
});
function reviewedOperatorMiner(endpoint,miner){
 try{return hostAllowed(endpoint)&&REVIEWED[new URL(endpoint).hostname.toLowerCase()]===miner}
 catch{return false}
}

module.exports={hostAllowed,reviewedOperatorMiner,OPERATOR_INDEX};
