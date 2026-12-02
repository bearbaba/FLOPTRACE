// FLOPTRACE Testnet paid-session UI. Signatures remain in the visitor's SubWallet.
const JOURNAL='floptrace:pending-paid-session:v1';
const GENESIS='0x918abd58fb16306b30ef3886514cfaebffecb4de43e82b6f8ec4795c43cfd800';
const $=id=>document.getElementById(id);
let active=false,socket=null,signRequest=null,paymentEnabled=false,lastWallet='',configPending=0;
window.FLOPTRACE_PAYMENT_ACTIVE=false;
const app=()=>window.FLOPTRACE_CHAT;
function journal(){try{return JSON.parse(localStorage.getItem(JOURNAL)||'null')}catch{return{unknown:true}}}
function validOffer(o){return !!o&&/^5[1-9A-HJ-NP-Za-km-z]{45,50}$/.test(o.miner||'')&&
 /^0x[0-9a-f]{128}$/i.test(o.minerSignature||'')&&
 /^0x[0-9a-f]{64}$/i.test(o.modelHash||'')&&
 /^0x[0-9a-f]{64}$/i.test(o.enclaveKey||'')}
function raw(v){
 if(!/^(0|[1-9]\d{0,2})(?:\.\d{1,18})?$/.test(String(v)))return null;
 const [a,b='']=String(v).split('.');
 return BigInt(a)*10n**18n+BigInt(b.padEnd(18,'0'));
}
function safeSend(message){if(socket?.readyState===1)socket.send(JSON.stringify(message))}
function proofMatches(o,wallet,flop){
 const p=window.FLOPTRACE_VERIFIED;
 return !!p&&!!o&&!!wallet&&p.wallet===wallet&&p.miner===o.miner&&
  p.endpoint===o.endpoint&&p.modelHash===o.modelHash&&
  p.minerSignature===o.minerSignature&&p.offerNonce===o.offerNonce&&
  p.flop===flop&&Date.now()-p.verifiedAt>=0&&Date.now()-p.verifiedAt<25000;
}
function status(message,warning=false){
 const out=$('paymentStatus');
 out.textContent=message;out.dataset.warning=String(warning);
}
function message(role,text){
 const pane=document.querySelector('.conversation');
 if(!pane.dataset.chatStarted){pane.replaceChildren();pane.dataset.chatStarted='true';pane.classList.add('started')}
 const msg=document.createElement('article');msg.className='paid-message '+role;msg.textContent=text;pane.append(msg);pane.scrollTop=pane.scrollHeight;
}
function readiness(){
 const offer=app()?.currentOffer?.();
 const amount=raw($('flopAmount')?.value.trim());
 const wallet=app()?.getWallet?.();
 const locked=!!journal();
 const valid=validOffer(offer)&&amount!==null&&amount>=raw(offer.minimumFlop)&&amount<=5n*10n**18n;
 const verified=proofMatches(offer,wallet,$('flopAmount').value.trim());
 const button=$('send');
 button.disabled=!paymentEnabled||active||locked||!wallet||!valid||!verified||!$('prompt').value.trim()||$('prompt').value.trim().length>1000;
 button.textContent=!paymentEnabled?'Tạm khóa thanh toán · Chỉ kiểm tra miễn phí':locked?'Phiên trước chưa xác minh':active?'Phiên đang chạy…':!valid?'Chọn ví, miner và FLOP':!verified?'Kiểm tra miner miễn phí trước khi gửi':'Chat với miner · Ký SubWallet';
 if(locked&&!active){
  const saved=journal();
  const id=/^0x[0-9a-f]{64}$/i.test(saved?.channelId||'')?saved.channelId:null;
  const text='Phiên trước chưa xác minh. Không trả phí lần nữa trước khi đối chiếu trên chain.'+(id?' Channel: '+id:'');
  if($('paymentStatus').textContent!==text)status(text,true);
  $('reviewSession').hidden=!id;
  if(id)$('reviewSession').href='https://testnet.flopscan.io/channels/'+id;
 }else if(!locked&&!active)$('reviewSession').hidden=true;
}
async function start(){
 if(!paymentEnabled)return status('Chế độ thử nghiệm đọc dữ liệu. Thanh toán chưa được mở.',true);
 if(active||journal())return;
 const o=app()?.currentOffer?.(),wallet=app()?.getWallet?.(),ext=app()?.getExtension?.();
 const budget=$('flopAmount').value.trim(),prompt=$('prompt').value.trim();
 if(!wallet||!ext||!validOffer(o)||!prompt||prompt.length>1000)return;
 const amount=raw(budget),min=raw(o.minimumFlop);
 if(amount===null||amount<min||amount>5n*10n**18n)return status('Ngân sách không hợp lệ hoặc vượt giới hạn thử nghiệm 5 Test FLOP.',true);
 if(!proofMatches(o,wallet,budget))return status('Hãy bấm kiểm tra miner miễn phí và nhận ĐÃ XÁC MINH trước khi gửi. Kết quả có hiệu lực 25 giây.',true);
 const terms=[
  'Bạn đang thử một phiên AI THẬT trên FLOP TESTNET.',
  'Ví: '+wallet,'Miner: '+o.miner,'Model: '+o.model,'Endpoint: '+o.endpoint,
  'Tối đa '+budget+' Test FLOP ký quỹ + phí mạng. Toàn bộ ký quỹ có thể bị chi.',
  'Miner và backend FLOPTRACE sẽ nhận nội dung câu hỏi. Chỉ Testnet, không dùng ví có tiền thật.',
  'Mọi chữ ký đều cần bạn xác nhận riêng trong SubWallet. Tiếp tục?'].join('\n');
 if(!window.confirm(terms))return;
 active=true;window.FLOPTRACE_PAYMENT_ACTIVE=true;readiness();
 status('Đang kết nối và xác minh phiên Testnet. Chưa gửi prompt hoặc thanh toán.');
 let displayed=false;
 try{
  socket=new WebSocket(location.origin.replace(/^http/,'ws')+'/api/chat-ws');
  const timeout=setTimeout(()=>{if(socket?.readyState!==1)socket?.close()},12000);
  socket.addEventListener('open',()=>{
   clearTimeout(timeout);
   safeSend({type:'start',wallet,miner:o.miner,endpoint:o.endpoint,model:o.model,
    modelHash:o.modelHash,precision:o.precision,enclaveKey:o.enclaveKey,
    minerSignature:o.minerSignature,offerNonce:o.offerNonce,flop:budget,prompt});
  },{once:true});
  socket.addEventListener('message',async e=>{
   let data;try{data=JSON.parse(e.data)}catch{return}
   if(data.type==='stage')status(String(data.message||data.stage).slice(0,250));
   if(data.type==='intent'){
    const info=data.intent;
    if(!info||info.wallet!==app()?.getWallet?.()||info.genesis!==GENESIS||!/^(0x[0-9a-f]{64})$/i.test(info.channelId||'')){
     safeSend({type:'intent-persisted',id:data.id,ok:false});return;
    }
    try{
     localStorage.setItem(JOURNAL,JSON.stringify({...info,createdAt:new Date().toISOString(),status:'unresolved'}));
     if(journal()?.channelId!==info.channelId)throw Error('local storage write verification failed');
     safeSend({type:'intent-persisted',id:data.id,ok:true});
     status('Đã lưu channel ID. Kiểm tra yêu cầu ký trên SubWallet.');
    }catch{
     safeSend({type:'intent-persisted',id:data.id,ok:false});
     status('Không thể lưu journal. Chặn giao dịch để bảo vệ FLOP.',true);
    }
   }
   if(data.type==='sign-request'){
    signRequest=data;
    $('approvePay').hidden=false;
    status('Chờ bạn kiểm tra và xác nhận chữ ký trong SubWallet.');
   }
   if(data.type==='result'){
    $('approvePay').hidden=true;signRequest=null;
    if(data.reply){
      if(!displayed){message('user',prompt);displayed=true}
      message('assistant',String(data.reply).slice(0,10000));
    }
    if(data.finalized===true){
      const saved=journal();
      if(saved&&saved.channelId===data.channelId)localStorage.removeItem(JOURNAL);
      status('Đã xác minh sự kiện Settled tại finalized block. '+(data.settleTx||'')); 
    }else status('SDK có kết quả nhưng chưa tìm được sự kiện settlement finalized. Giữ khóa phiên để tránh trả phí trùng.',true);
    active=false;window.FLOPTRACE_PAYMENT_ACTIVE=false;readiness();socket?.close();
   }
   if(data.type==='error'){
    $('approvePay').hidden=true;signRequest=null;
    if(data.channelId&&journal()&&journal().channelId===data.channelId)status('Phiên chưa rõ kết quả: '+data.error+' · Kiểm tra channel trên Explorer.',true);
    else if(/Selected offer is absent|offer.*no longer available|signed.*nonce.*valid|offer.*expires too soon/i.test(data.error||'')){
     status('Miner đã cập nhật hoặc hết hạn offer trong lúc mở phiên. SubWallet chưa yêu cầu ký; không phát sinh thanh toán. Bấm Làm mới miner rồi Kiểm tra miễn phí lại.',true);
     window.FLOPTRACE_VERIFIED=null;
     window.dispatchEvent(new Event('floptrace:verification-state'));
    }else status('Không thực hiện hoặc chưa xác minh được phiên: '+String(data.error||'unknown').slice(0,200),true);
    active=false;window.FLOPTRACE_PAYMENT_ACTIVE=false;readiness();socket?.close();
   }
  });
  socket.addEventListener('close',()=>{
   clearTimeout(timeout);
   $('approvePay').hidden=true;signRequest=null;
   if(active){status('Mất kết nối phiên. Không gửi lại khi chưa xác minh channel trên chain.',true);active=false;window.FLOPTRACE_PAYMENT_ACTIVE=false}
   readiness();
  });
  socket.addEventListener('error',()=>{status('WebSocket không kết nối được. Kiểm tra Vercel/extension. Chưa tự gửi lại.',true)});
 }catch(e){active=false;window.FLOPTRACE_PAYMENT_ACTIVE=false;status('Không mở được phiên: '+e.message,true);readiness()}
}
async function approve(){
 const msg=signRequest,ext=app()?.getExtension?.(),wallet=app()?.getWallet?.();
 if(!msg||!ext||!wallet)return;
 const p=msg.payload;
 if(!p||p.address!==wallet||(msg.kind==='payload'&&String(p.genesisHash).toLowerCase()!==GENESIS)){
  safeSend({type:'signed',id:msg.id,error:'Wallet/genesis changed'});signRequest=null;return;
 }
 if(!window.confirm('SubWallet sẽ yêu cầu một chữ ký '+(msg.kind==='payload'?'giao dịch computeChannel':'xác thực phiên')+'. Xem đầy đủ miner, số FLOP và phí trong extension. Bạn có muốn mở cửa sổ ký?'))return;
 $('approvePay').disabled=true;
 try{
  const result=msg.kind==='payload'?await ext.signer.signPayload(p):
    msg.kind==='raw'?await ext.signer.signRaw(p):null;
  if(!result||!/^0x[0-9a-f]{128,260}$/i.test(result.signature||''))throw Error('Chữ ký không hợp lệ');
  safeSend({type:'signed',id:msg.id,signerId:result.id,signature:result.signature,
    ...(typeof result.signedTransaction==='string'?{signedTransaction:result.signedTransaction}:{})});
  status('Đã chuyển chữ ký từ SubWallet. Đang chờ trạng thái on-chain…');
 }catch(e){
  safeSend({type:'signed',id:msg.id,error:'Wallet rejected'});
  status('Chưa ký: '+String(e?.message||e).slice(0,130),true);
 }finally{signRequest=null;$('approvePay').hidden=true;$('approvePay').disabled=false}
}
window.addEventListener('load',()=>{
 async function updateEligibility(){
  const wallet=app()?.getWallet?.()||'';
  if(wallet===lastWallet)return;
  lastWallet=wallet; paymentEnabled=false;readiness();
  const n=++configPending;
  if(!wallet)return;
  try{
    const res=await fetch('/api/chat-config?wallet='+encodeURIComponent(wallet),{cache:'no-store'});
    const info=res.ok?await res.json():null;
    if(n!==configPending)return;
    paymentEnabled=info?.paymentsEnabled===true&&info.network==='testnet'&&info.pilotOnly===true;
    status(paymentEnabled?'Chế độ thử nghiệm 1 ví đã mở. Test FLOP có thể bị khóa hoặc mất nếu phiên lỗi; ký từng giao dịch bằng SubWallet.':'Thanh toán đang tạm khóa vì offer ký có thể đổi trước khi SubWallet được yêu cầu ký. Bạn vẫn có thể kiểm tra miner miễn phí.');
    readiness();
  }catch{
    if(n===configPending){paymentEnabled=false;readiness()}
  }
 }
 void updateEligibility();
 setInterval(updateEligibility,1200);
 window.addEventListener('floptrace:verification-state',readiness);
 setInterval(readiness,1000);
 $('send').addEventListener('click',start);
 $('approvePay').addEventListener('click',approve);
 for(const id of ['miner','flopAmount','prompt','accounts'])$(id)?.addEventListener('input',readiness);
 for(const id of ['connect','disconnect','refresh'])$(id)?.addEventListener('click',()=>setTimeout(readiness,100));
 setInterval(readiness,1500);readiness();
});
