(()=>{
"use strict";
if(location.origin!=="https://posedko863.github.io")return;
const button=document.getElementById("connection-download"),output=document.getElementById("connection-download-result");
if(!button||!output)return;
const size=362074,cap=384*1024,format=new Intl.NumberFormat("ru-RU",{maximumFractionDigits:1}),payload=new URL("./assets/gallery/07.webp",location.href);
let flight=null;
function cancel(){const current=flight;if(!current)return;flight=null;clearTimeout(current.timer);current.controller.abort();button.disabled=false;output.textContent="Замер остановлен. Нажми ещё раз, когда вернёшься.";}
async function measure(){
 if(flight||document.hidden)return;
 const controller=new AbortController();const current={controller,timer:setTimeout(()=>controller.abort(),15000)};
 flight=current;button.disabled=true;output.textContent="Загружаем тестовый файл…";
 const start=performance.now();let reader=null;
 try{
  const r=await fetch(payload,{cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",headers:{Range:"bytes=0-"+(cap-1)},signal:controller.signal});
  if(!r.ok||!/^image\/webp(?:\s*;|$)/i.test(r.headers.get("content-type")||"")||!r.body?.getReader)throw Error("response");
  const declared=Number(r.headers.get("content-length")||0);
  if(!Number.isSafeInteger(declared)||declared<0||declared>cap)throw Error("length");
  if(r.status===206&&r.headers.get("content-range")!=="bytes 0-"+(size-1)+"/"+size)throw Error("range");
  reader=r.body.getReader();let bytes=0;
  while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>cap)throw Error("size");}
  if(bytes!==size)throw Error("size"); if(document.hidden||flight!==current)return;
  const ms=Math.max(1,performance.now()-start),mbps=bytes*8/ms/1000;
  output.textContent="Примерно "+format.format(mbps)+" Мбит/с до сайта · "+format.format(bytes/1024)+" КиБ за "+Math.round(ms)+" мс.";
 }catch{if(flight===current)output.textContent="Не удалось завершить замер. Проверь связь и попробуй ещё раз.";}
 finally{reader?.cancel().catch(()=>{});controller.abort();clearTimeout(current.timer);if(flight===current){flight=null;button.disabled=false;}}
}
button.addEventListener("click",measure);window.addEventListener("pagehide",cancel);document.addEventListener("visibilitychange",()=>{if(document.hidden)cancel();});
})();