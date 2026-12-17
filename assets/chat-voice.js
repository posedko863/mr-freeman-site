(()=>{
"use strict";
const maxSeconds=120,limit=maxSeconds*1000,max=786432,formats=["audio/webm;codecs=opus","audio/ogg;codecs=opus","audio/mp4"],allowed=/^audio\/(?:webm|ogg|mp4)$/;
const mime=x=>String(x||"").toLowerCase().split(";")[0];
function describe(v){const d=Number(v?.duration),m=mime(v?.mime);return Number.isFinite(d)&&d>0&&d<=maxSeconds&&allowed.test(m)?{duration:d,mime:m}:null;}
const el=(tag,value)=>Object.assign(document.createElement(tag),value===undefined?{}:{textContent:value});
function create(o){
 let serial=0,s=null,active=null,readable=false;
 const players=new Map(),bar=el("div");bar.className="chat-voice";bar.hidden=true;
 const button=(t,fn)=>{const x=el("button",t);x.type="button";x.className="chat-mini";x.addEventListener("click",fn);return x;};
 const note=el("span");note.setAttribute("role","status");note.className="chat-voice-note";
 const preview=el("audio");preview.controls=true;preview.preload="none";preview.hidden=true;preview.setAttribute("aria-label","Прослушать свою запись");
 const record=button("Записать голос",start),stop=button("Остановить",finish),send=button("Отправить голос",upload),cancel=button("Отмена",()=>{reset("Запись отменена.");sync();});
 bar.append(record,stop,preview,send,cancel,note);o.form.append(bar);
 const tracks=stream=>{for(const t of stream?.getTracks()||[])t.stop();};
 function clearAudio(a,url){a.pause();a.removeAttribute("src");a.load();if(url)URL.revokeObjectURL(url);}
 function sync(){
  const reader=o.canRead(),writer=o.canWrite();
  if(readable&&!reader)cleanup();readable=reader;
  if(s&&!writer)reset("");
  bar.hidden=!writer||!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder!=="function";
  const phase=s?.phase||"idle";record.hidden=phase!=="idle";stop.hidden=phase!=="record";preview.hidden=!s?.url;
  send.hidden=phase!=="ready";cancel.hidden=phase==="idle";cancel.disabled=phase==="upload";
 }
 function reset(message){
  ++serial;const run=s;s=null;
  if(run){clearTimeout(run.stop);clearInterval(run.tick);run.controller?.abort();if(run.rec&&run.rec.state!=="inactive")try{run.rec.stop();}catch{}
   tracks(run.stream);if(run.url)clearAudio(preview,run.url);}
  note.textContent=message;
 }
 function cleanup(){reset("");for(const node of [...players.keys()])unmount(node);record.hidden=false;stop.hidden=true;preview.hidden=true;send.hidden=true;cancel.hidden=true;}
 async function start(){
  if(s||document.hidden||!o.canWrite())return;
  const codec=formats.find(v=>MediaRecorder.isTypeSupported?.(v));if(!codec){note.textContent="Этот браузер не поддерживает запись голосовых.";return;}
  const mark=++serial,run={phase:"permission"};s=run;note.textContent="Разреши доступ к микрофону.";sync();
  let stream;
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(serial!==mark||document.hidden||!o.canWrite()){tracks(stream);if(s===run){reset("");sync();}return;}
   run.stream=stream;run.rec=new MediaRecorder(stream,{mimeType:codec,audioBitsPerSecond:32000});
   let chunks=[],size=0;run.started=performance.now();run.phase="record";
   run.rec.ondataavailable=e=>{if(s!==run||!e.data?.size)return;size+=e.data.size;if(size>max){reset("Запись слишком большая.");sync();return;}chunks.push(e.data);};
   run.rec.onstop=()=>{
    tracks(stream);if(s!==run)return;
    const type=mime(run.rec.mimeType||codec),duration=run.duration||Math.min(maxSeconds,(performance.now()-run.started)/1000);
    const blob=new Blob(chunks,{type});chunks=[];
    if(!blob.size||duration<.35||!allowed.test(type)||blob.size>max){reset("Запись слишком короткая или недоступна.");sync();return;}
    run.blob=blob;run.duration=duration;run.url=URL.createObjectURL(blob);run.phase="ready";preview.src=run.url;
    note.textContent="Запись готова. Можно прослушать перед отправкой.";sync();
   };
   run.rec.onerror=()=>{if(s===run){reset("Не удалось записать звук.");sync();}};
   run.rec.start(250);run.stop=setTimeout(finish,limit);
   run.tick=setInterval(()=>{note.textContent="Запись: "+Math.min(maxSeconds,Math.floor((performance.now()-run.started)/1000))+" / "+maxSeconds+" с";},500);
   note.textContent="Запись: 0 / "+maxSeconds+" с";sync();
  }catch{tracks(stream);if(s===run){reset("Микрофон недоступен или нет разрешения.");sync();}}
 }
 function finish(){
  const run=s;if(run?.phase!=="record")return;
  run.duration=Math.min(maxSeconds,Math.max(0,(performance.now()-run.started)/1000));run.phase="stopping";
  clearTimeout(run.stop);clearInterval(run.tick);try{run.rec.stop();}catch{reset("Не удалось завершить запись.");}tracks(run.stream);sync();
 }
 async function upload(){
  const run=s;if(run?.phase!=="ready"||!o.canWrite()||document.hidden)return;
  run.phase="upload";preview.pause();run.controller=new AbortController();note.textContent="Отправляем голосовое…";sync();
  const timer=setTimeout(()=>run.controller.abort(),30000);
  try{
   const r=await o.upload(run.blob,run.duration,run.controller.signal);if(s!==run)return;
   if(r.status===201){reset("Голосовое отправлено.");o.onSent?.();return;}
   const detail=await r.json().catch(()=>null);if(s!==run)return;
   if(o.onAccess?.(r.status,detail)){reset("Отправка недоступна.");return;}
   run.phase="ready";note.textContent=detail?.error==="quota"?"Хранилище голосовых заполнено.":r.status===429?"Слишком много запросов. Попробуй позже.":[413,415,422].includes(r.status)?"Формат или размер записи не подошёл.":"Не удалось отправить запись.";
  }catch{if(s===run){run.phase="ready";note.textContent="Не удалось подтвердить отправку. Можно повторить отправку этой же записи.";o.onSent?.();}}
  finally{clearTimeout(timer);sync();}
 }
 function unmount(node){const p=players.get(node);if(!p)return;p.controller?.abort();clearAudio(p.audio,p.url);if(active===p)active=null;players.delete(node);}
 function mount(node,row){
  const v=describe(row.voice);if(!v||!/^[1-9][0-9]{0,17}$/.test(row.id))return;
  const wrap=el("div");wrap.className="chat-voice-play";
  const audio=el("audio");audio.controls=true;audio.preload="none";audio.hidden=true;audio.setAttribute("aria-label","Голосовое сообщение");
  const msg=el("span");msg.setAttribute("role","status");
  const play=button("Голосовое · "+Math.ceil(v.duration)+" с",async()=>{
   if(!o.canRead()||document.hidden||p.controller)return;
   if(active&&active!==p)active.audio.pause();
   const c=new AbortController();p.controller=c;play.disabled=true;msg.textContent="Загрузка…";const timeout=setTimeout(()=>c.abort(),25000);
   try{
    const r=await o.download(row.id,c.signal);if(!r.ok||mime(r.headers.get("Content-Type"))!==v.mime)throw Error("audio");
    const blob=await r.blob();if(players.get(node)!==p||document.hidden||!o.canRead())return;
    if(!blob.size||blob.size>max)throw Error("size");
    p.url=URL.createObjectURL(blob);audio.src=p.url;audio.hidden=false;play.hidden=true;msg.textContent="";active=p;audio.play().catch(()=>{});
   }catch{if(players.get(node)===p)msg.textContent="Голосовое недоступно.";}
   finally{clearTimeout(timeout);p.controller=null;play.disabled=false;}
  });
  const p={audio,controller:null,url:null};players.set(node,p);
  audio.addEventListener("play",()=>{if(active&&active!==p)active.audio.pause();active=p;});
  wrap.append(play,audio,msg);node.append(wrap);
 }
 function suspend(){const uncertain=s?.phase==="upload";reset(uncertain?"Не удалось подтвердить отправку. Проверь чат перед повтором.":"");sync();for(const p of players.values()){p.controller?.abort();p.audio.pause();}}
 document.addEventListener("visibilitychange",()=>{if(document.hidden)suspend();});window.addEventListener("pagehide",suspend);
 sync();return {sync,mount,unmount,cleanup};
}
window.FreemanChatVoice={create,describe};
})();