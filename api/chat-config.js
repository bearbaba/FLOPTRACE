// Public feature state only. Never exposes private environment variables.
module.exports=function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).json({error:'GET only'});
 return res.status(200).json({paymentsEnabled:process.env.FLOPTRACE_PAID_ENABLED==='true',network:'testnet',minEscrowFlop:'0.01',maxEscrowFlop:'5',stage:'EXPERIMENTAL'});
};
