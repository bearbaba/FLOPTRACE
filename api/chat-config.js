// Never leak wallet allowlist in config; only answer eligibility for caller-supplied public address.
module.exports=function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).json({error:'GET only'});
 const wallet=typeof req.query?.wallet==='string'?req.query.wallet:'';
 const enabled=process.env.FLOPTRACE_PAID_ENABLED==='true'&&!!process.env.FLOPTRACE_ALLOWED_WALLET&&wallet===process.env.FLOPTRACE_ALLOWED_WALLET;
 return res.status(200).json({paymentsEnabled:enabled,network:'testnet',pilotOnly:true,
    maxEscrowFlop:'3',stage:enabled?'LIMITED_WALLET_TEST':'READ_ONLY'});
};
