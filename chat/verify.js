// Read-only proof for the single miner selected by the visitor. No wallet signatures.
const button=document.getElementById('verifyMiner');
const info=document.getElementById('minerVerifyResult');
const $=id=>document.getElementById(id);
let generation=0,checking=false;
window.FLOPTRACE_VERIFY_PENDING=false;
function clearProof(){window.FLOPTRACE_VERIFIED=null;window.dispatchEvent(new Event('floptrace:verification-state'))}
function notice(text,kind=''){
 info.textContent=text;
 info.className='hint'+(kind?' '+kind:'');
}
function reset(){
 clearProof();
 generation++;
 checking=false;
 window.FLOPTRACE_VERIFY_PENDING=false;
 button.disabled=false;
 const o=window.FLOPTRACE_CHAT?.currentOffer?.();
 notice(o?'Chưa xác minh miner này. Bấm kiểm tra để xác thực chữ ký offer, endpoint và số dư Testnet. Không ký, không trừ FLOP.':'Chọn một miner để kiểm tra mà không mất FLOP.');
}
async function check(){
 if(checking)return;
 const selected=window.FLOPTRACE_CHAT?.currentOffer?.();
 const wallet=window.FLOPTRACE_CHAT?.getWallet?.();
 const amount=$('flopAmount').value.trim();
 if(!wallet)return notice('Kết nối SubWallet trước khi xác minh số dư và miner. Không cần ký.', 'warn');
 if(!selected)return notice('Chọn miner trước khi xác minh.', 'warn');
 if(!/^(0|[1-9]\d{0,2})(?:\.\d{1,18})?$/.test(amount))return notice('Số FLOP không hợp lệ (0–5 FLOP khi thử trả phí).','warn');
 if(!/^0x[0-9a-f]{128}$/i.test(selected.minerSignature||''))return notice('Offer thiếu chữ ký để xác minh.','warn');
 const token=++generation;
 checking=true;
 window.FLOPTRACE_VERIFY_PENDING=true;
 button.disabled=true;
 notice('Đang đối chiếu offer tại finalized block, calibration, bằng chứng endpoint và số dư ví…');
 try{
  const payload={wallet,miner:selected.miner,endpoint:selected.endpoint,model:selected.model,
   modelHash:selected.modelHash,precision:selected.precision,enclaveKey:selected.enclaveKey,
   minerSignature:selected.minerSignature,offerNonce:selected.offerNonce,flop:amount};
  const res=await fetch('/api/chat-preflight',{method:'POST',
   headers:{'Content-Type':'application/json','Accept':'application/json'},
   body:JSON.stringify(payload),cache:'no-store',signal:AbortSignal.timeout(45000)});
  const data=await res.json();
  if(token!==generation)return;
  if(res.ok&&data.status==='VERIFIED_READ_ONLY'&&data.miner===selected.miner){
   const clock=new Date(data.observedAt||Date.now()).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'});
   window.FLOPTRACE_VERIFIED={wallet,miner:selected.miner,endpoint:selected.endpoint,
    modelHash:selected.modelHash,minerSignature:selected.minerSignature,
    offerNonce:selected.offerNonce,flop:amount,verifiedAt:Date.now()};
   window.dispatchEvent(new Event('floptrace:verification-state'));
   notice('ĐÃ XÁC MINH LÚC '+clock+': chữ ký/nonce, model, endpoint và số dư Testnet đạt yêu cầu. Không có giao dịch. Kết quả dùng để mở nút thử chat trong 25 giây; offer được giữ cố định trên trang trong thời gian này. Backend vẫn kiểm tra lại.','good');
  }else if(res.status===429)notice('Bạn vừa kiểm tra miner này. Hãy thử lại sau.','warn');
  else notice('CHƯA XÁC MINH: '+String(data.message||data.reason||'Không có bằng chứng hợp lệ.').slice(0,220)+' Không gửi giao dịch.','warn');
 }catch(e){
  if(token!==generation)return;
  notice('Không thể hoàn tất xác minh do kết nối hoặc thời gian phản hồi. Chưa có giao dịch nào.','warn');
 }finally{
  if(token===generation){checking=false;window.FLOPTRACE_VERIFY_PENDING=false;button.disabled=false}
 }
}
button.addEventListener('click',check);
window.addEventListener('floptrace:offers-refreshed',reset);
$('miner').addEventListener('change',reset);
$('flopAmount').addEventListener('input',reset);
$('accounts').addEventListener('change',reset);
$('connect').addEventListener('click',()=>setTimeout(reset,250));
$('disconnect').addEventListener('click',reset);
$('refresh').addEventListener('click',()=>setTimeout(reset,100));
reset();
