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
let scanBusy=false,scanTimer=null,scanAttempts=0;
const MAX_EMPTY_SCANS=12,SCAN_INTERVAL_MS=16000;
function clearScanTimer(){if(scanTimer!==null){clearTimeout(scanTimer);scanTimer=null}}
function offerKey(o){return o?o.miner+'|'+o.offerNonce+'|'+o.minerSignature+'|'+o.endpoint:null}
function scanStatus(data){
 const n=data?.discovery||{};
 if(data?.status==='NONE_VERIFIED'&&n.underBudget>0&&n.safeExpiryCandidates===0){
  return n.underBudget+' offer dưới 5 FLOP nhưng sắp hết hạn; đang tìm offer mới. Không ký thanh toán.';
 }
 if(data?.status==='NONE_VERIFIED'&&n.safeExpiryCandidates>0){
  return 'Đã kiểm tra '+n.safeExpiryCandidates+' offer, chưa có miner đạt chữ ký/endpoint/nonce hoặc đủ thời hạn. Không thanh toán.';
 }
 if(data?.status==='NONE_VERIFIED')return 'Chưa có offer hợp lệ ≤5 FLOP; tìm lại khi miner đăng offer mới.';
 return 'Không lấy được bằng chứng live; không hiển thị miner chưa xác minh.';
}

function verifiedSelectionIsFresh(){
 const o=currentOffer(),p=window.FLOPTRACE_VERIFIED;
 return !!o&&!!p&&connected===p.wallet&&p.miner===o.miner&&p.endpoint===o.endpoint&&
  p.offerNonce===o.offerNonce&&p.minerSignature===o.minerSignature&&
  p.modelHash===o.modelHash&&Date.now()-p.verifiedAt>=0&&Date.now()-p.verifiedAt<25000;
}

function scheduleScan(){
 clearScanTimer();
 if(scanAttempts>=MAX_EMPTY_SCANS){
  $('offerStatus').textContent='Chưa tìm được · bấm Làm mới miner';
  ui('Đã thử '+scanAttempts+' lượt kiểm tra miễn phí. Không có offer đủ điều kiện; bạn có thể thử lại khi miner đăng offer mới.','warn');
  return;
 }
 $('offerStatus').textContent='Đang tìm offer mới · lượt '+scanAttempts+'/'+MAX_EMPTY_SCANS;
 scanTimer=setTimeout(()=>{
  scanTimer=null;
  if(document.hidden||window.FLOPTRACE_VERIFY_PENDING||window.FLOPTRACE_PAYMENT_ACTIVE||verifiedSelectionIsFresh()){scheduleScan();return}
  void refreshOffers(true);
 },SCAN_INTERVAL_MS);
}
function renderOffers(data){
 const previous=currentOffer();
 const previousKey=offerKey(previous);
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
 // A miner may republish a valid offer with a new nonce while the UI is open.
 const sameMiner=previous?offers.findIndex(x=>x.miner===previous.miner&&
   x.endpoint===previous.endpoint&&x.modelHash===previous.modelHash):-1;
 const nextIndex=kept>=0?kept:sameMiner>=0?sameMiner:offers.length?0:-1;
 select.value=nextIndex>=0?String(nextIndex):'';
 if(nextIndex>=0&&offerKey(previous)!==offerKey(offers[nextIndex]))
   $('flopAmount').value=offers[nextIndex].minimumFlop;
 const detail=offers.length
  ?offers.length+' miner vừa đạt xác minh offer/nonce, model và endpoint. Hãy kiểm tra lại trước ký vì offer hết hạn rất nhanh. Chưa chứng minh chat/settlement.'
  :scanStatus(data);
 $('offerStatus').textContent=offers.length?(offers.length+' miner · offer đã xác minh'):'0 miner đủ điều kiện';
 ui(detail,offers.length?'':'warn');
 cost();
 // Do not erase a recent wallet proof if a new inventory retained the exact same
 // signed offer. Always erase when the selected offer changed or disappeared.
 if(previousKey!==offerKey(currentOffer()))
   window.dispatchEvent(new Event('floptrace:offers-refreshed'));
}
async function refreshOffers(automatic=false){
 if(scanBusy||window.FLOPTRACE_VERIFY_PENDING||window.FLOPTRACE_PAYMENT_ACTIVE||(automatic&&verifiedSelectionIsFresh()))return;
 if(!automatic){scanAttempts=0;clearScanTimer()}
 scanBusy=true;scanAttempts++;
 $('refresh').disabled=true;$('offerStatus').textContent='Đang xác minh miner · lượt '+scanAttempts;
 try{
  const response=await fetch('/api/chat-ready',{cache:'no-store',
   headers:{accept:'application/json'},signal:AbortSignal.timeout(85000)});
  if(!response.ok)throw Error('API '+response.status);
  const data=await response.json();
  if(window.FLOPTRACE_VERIFY_PENDING||window.FLOPTRACE_PAYMENT_ACTIVE||(automatic&&verifiedSelectionIsFresh())){
   if(!automatic)$('offerStatus').textContent='Đang xử lý phiên; tạm dừng đổi offer';
   return;
  }
  renderOffers(data);
  if(!offers.length&&data.status==='NONE_VERIFIED')scheduleScan();
  else if(offers.length){clearScanTimer();scanAttempts=0}
  else {$('offerStatus').textContent='Không xác minh được Testnet · thử lại thủ công'}
 }catch{
  if(window.FLOPTRACE_VERIFY_PENDING||window.FLOPTRACE_PAYMENT_ACTIVE||verifiedSelectionIsFresh())return;
  renderOffers({status:'UPSTREAM_UNAVAILABLE',offers:[]});
  $('offerStatus').textContent='Lỗi nguồn dữ liệu · không có offer xác minh';
 }finally{scanBusy=false;$('refresh').disabled=false}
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
$('refresh').addEventListener('click',()=>void refreshOffers(false));
$('miner').addEventListener('change',()=>{
 const offer=currentOffer();
 if(offer){$('flopAmount').value=offer.minimumFlop;ui('Preflight đạt tại thời điểm quét · '+short(offer.miner)+' · '+offer.endpoint+' · cần xác minh lại trước ký.', 'good')}
 cost();
});
$('flopAmount').addEventListener('input',cost);
window.addEventListener('floptrace:verification-state',cost);
$('send').disabled=true;
void refreshOffers(false);
setInterval(()=>{
 if(lastVerifiedAt&&Date.now()-lastVerifiedAt>15000&&!scanBusy&&!document.hidden&&
    !window.FLOPTRACE_VERIFY_PENDING&&!window.FLOPTRACE_PAYMENT_ACTIVE&&
    !verifiedSelectionIsFresh()){
  lastVerifiedAt=0;
  // Renew offer before clearing UI; never interrupt wallet verification/signing.
  void refreshOffers(true);
 }
},5000);

window.FLOPTRACE_CHAT={getWallet:()=>connected,getExtension:()=>walletExt,currentOffer};
