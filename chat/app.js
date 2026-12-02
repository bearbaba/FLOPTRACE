// FLOPTRACE Testnet portal — wallet permissions and public miner metadata. Paid flow is feature-gated in pay.js.
// This module does not sign, pay, or send inference requests.
const $=id=>document.getElementById(id);
let offers=[],accounts=[],connected='',walletExt=null;
const B58=/^5[1-9A-HJ-NP-Za-km-z]{45,50}$/;
function short(s){return s?s.slice(0,8)+'…'+s.slice(-7):'—'}
function ui(text,kind=''){const el=$('minerInfo');el.textContent=text;el.className='hint'+(kind?' '+kind:'')}
function msg(text){$('walletState').textContent=text}
function units(input){
 if(typeof input!=='string'||!/^(0|[1-9]\d{0,4})(?:\.\d{1,18})?$/.test(input))return null;
 const [whole,part='']=input.split('.');
 return BigInt(whole)*10n**18n+BigInt(part.padEnd(18,'0'));
}
function currentOffer(){const index=$('miner').value;return index===''?null:(offers[Number(index)]||null)}
function cost(){
 const offer=currentOffer(),v=units($('flopAmount').value.trim());
 const el=$('costStatus');
 if(!offer){el.textContent='Chưa có miner được chọn.';el.className='hint';return}
 if(v===null||v<=0n){el.textContent='Số FLOP không hợp lệ.';el.className='hint warn';return}
 const enough=v>=units(offer.minimumFlop);
 el.textContent=(enough?'Số nhập đạt mức ký quỹ công bố.':'Dưới mức ký quỹ tối thiểu ('+offer.minimumFlop+' FLOP).')+
   (window.FLOPTRACE_VERIFIED?.miner===offer.miner?' Đã kiểm tra miner gần đây; backend sẽ xác minh lại trước ký.':' Hãy kiểm tra miner miễn phí trước khi ký thanh toán.');
 el.className='hint'+(enough?' good':' warn');
}
let lastVerifiedAt=0;
let oneAutomaticRetry=false;
function renderOffers(data){
 const previous=currentOffer();
 offers=data.status==='VERIFIED_READ_ONLY'&&Array.isArray(data.offers)?data.offers.filter(o=>o.signatureVerified===true&&o.endpointVerified===true):[];
 lastVerifiedAt=offers.length?Date.now():0;
 const select=$('miner');
 const options=[];
 for(let i=0;i<offers.length;i++){
   const o=offers[i];
   const option=document.createElement('option');option.value=String(i);
   option.textContent=o.model.replace(/^qwen\//,'')+' · '+o.minimumFlop+' FLOP · '+short(o.miner)+' · '+(o.remainingBlocksAtCheck||'?')+' block còn lại';
   options.push(option);
 }
 select.replaceChildren();
 const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Chọn miner / model';select.append(placeholder,...options);
 const kept=previous?offers.findIndex(x=>x.miner===previous.miner&&
   x.offerNonce===previous.offerNonce&&x.minerSignature===previous.minerSignature&&
   x.endpoint===previous.endpoint):-1;
 select.value=kept>=0?String(kept):'';
 const detail=offers.length
  ?offers.length+' miner có bằng chứng offer/nonce, model và endpoint hợp lệ tại thời điểm quét. Offer hết hạn nhanh; kiểm tra lại trước ký. Chưa xác minh được chat và settlement.'
  :data.status==='NONE_VERIFIED'?'0 miner đủ điều kiện tại thời điểm quét; không nên thanh toán.':'Không lấy được bằng chứng hiện tại; không hiển thị offer chưa xác minh.';
 $('offerStatus').textContent=offers.length?(offers.length+' miner · offer đã xác minh'):'0 miner đủ điều kiện';
 ui(detail,offers.length?'':'warn');
 cost();
 window.dispatchEvent(new Event('floptrace:offers-refreshed'));
}
async function refreshOffers(){
 $('refresh').disabled=true;$('offerStatus').textContent='Đang kiểm tra chữ ký và endpoint…';
 try{
  const response=await fetch('/api/chat-ready',{cache:'no-store',headers:{accept:'application/json'},signal:AbortSignal.timeout(85000)});
  if(!response.ok)throw Error('API '+response.status);
  const body=await response.json();
  renderOffers(body);
  // Offers refresh rapidly. On one empty signed-offer scan, retry once after
  // the indexer can publish a fresh batch. Never retry payments or signatures.
  if(body.status==='NONE_VERIFIED'&&!oneAutomaticRetry){
   oneAutomaticRetry=true;
   $('offerStatus').textContent='Chưa có offer hợp lệ · tự quét lại 1 lần';
   setTimeout(()=>{if(!document.hidden&&!lastVerifiedAt)void refreshOffers()},12000);
  }
 }catch{
  renderOffers({status:'UPSTREAM_UNAVAILABLE',offers:[]});
 }finally{$('refresh').disabled=false}
}
async function connect(){
 const btn=$('connect');btn.disabled=true;
 try{
  const provider=window.injectedWeb3?.['subwallet-js'];
  if(!provider)throw Error('Không tìm thấy tiện ích SubWallet. Hãy cài SubWallet và mở lại trang.');
  const ext=await provider.enable('FLOPTRACE Testnet');
  walletExt=ext;
  const visible=await ext.accounts.get();
  accounts=Array.isArray(visible)?visible.filter(x=>B58.test(x?.address||'')&&x.type!=='ethereum'):[];
  if(!accounts.length)throw Error('SubWallet chưa cấp tài khoản SS58. Hãy chọn ví Substrate Testnet.');
  const dropdown=$('accounts');dropdown.replaceChildren();
  for(const item of accounts){
   const o=document.createElement('option');o.value=item.address;
   o.textContent=(item.name||'SubWallet')+' · '+short(item.address);dropdown.append(o);
  }
  connected=accounts[0].address;
  dropdown.hidden=accounts.length===1;
  $('topWallet').textContent=short(connected);
  $('connect').hidden=true;$('disconnect').hidden=false;
  msg('Đã kết nối · '+short(connected)+'. Chỉ chia sẻ địa chỉ ví công khai. Không thực hiện chữ ký hoặc thanh toán.');
 }catch(e){connected='';msg(String(e?.message||e))}
 finally{btn.disabled=false}
}
function disconnect(){
 connected='';walletExt=null;accounts=[];$('accounts').replaceChildren();$('accounts').hidden=true;
 $('connect').hidden=false;$('disconnect').hidden=true;$('topWallet').textContent='Chưa kết nối ví';
 msg('Đã ngắt trong FLOPTRACE. Muốn thu hồi quyền truy cập, vào Manage website access trong SubWallet.');
}
$('connect').addEventListener('click',connect);
$('disconnect').addEventListener('click',disconnect);
$('accounts').addEventListener('change',()=>{
 const value=$('accounts').value;
 if(accounts.some(x=>x.address===value)){connected=value;$('topWallet').textContent=short(connected);msg('Đã chọn '+short(connected))}
});
$('refresh').addEventListener('click',refreshOffers);
$('miner').addEventListener('change',()=>{
 const offer=currentOffer();
 if(offer){$('flopAmount').value=offer.minimumFlop;ui('Preflight đạt tại thời điểm quét · '+short(offer.miner)+' · '+offer.endpoint+' · cần xác minh lại trước ký.', 'good')}
 cost();
});
$('flopAmount').addEventListener('input',cost);
window.addEventListener('floptrace:verification-state',cost);
$('send').disabled=true;
refreshOffers();
setInterval(()=>{
 if(lastVerifiedAt&&Date.now()-lastVerifiedAt>15000){
  renderOffers({status:'NONE_VERIFIED',offers:[]});
  $('offerStatus').textContent='Offer đã cũ · làm mới để thử';
 }
},5000);

window.FLOPTRACE_CHAT={getWallet:()=>connected,getExtension:()=>walletExt,currentOffer};
