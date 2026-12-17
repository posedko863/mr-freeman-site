(()=>{
"use strict";
const maxSeconds=120,limit=maxSeconds*1000,max=786432,formats=["audio/webm;codecs=opus","audio/ogg;codecs=opus","audio/mp4"],allowed=/^audio\/(?:webm|ogg|mp4)$/;
const precise=ms=>Number.isInteger(ms)&&ms>=350&&ms<=121000?ms:null;
const measured=duration=>precise(Math.round(duration*1000));
const fraction=ms=>(ms/1000).toFixed(2).replace(".",",")+" с";
async function durationOf(blob){
 const Decode=window.OfflineAudioContext||window.webkitOfflineAudioContext;
 if(!Decode)return null;
 let timer;
 try{
  return await Promise.race([new Promise(resolve=>{timer=setTimeout(()=>resolve(null),2200);}),
   (async()=>{const bytes=await blob.arrayBuffer(),ctx=new Decode(1,1,16000);
   const b=await ctx.decodeAudioData(bytes);return measured(b.duration);})()]);
 }catch{return null;}finally{clearTimeout(timer);}
}
const mime=x=>String(x||"").toLowerCase().split(";")[0];
function describe(v){const d=Number(v?.duration),m=mime(v?.mime);return Number.isFinite(d)&&d>0&&d<=maxSeconds&&allowed.test(m)?{duration:d,mime:m,ms:precise(v?.duration_ms)}:null;}
const rates=[1,1.5,2];
const rateText=r=>String(r).replace(".",",")+"×";
const micLevel=values=>{
 let squares=0;
 for(const v of values)squares+=v*v;
 const rms=Math.sqrt(squares/values.length);
 return rms>0?Math.max(0,Math.min(1,(20*Math.log10(rms)+55)/43)):0;
};
const el=(tag,value)=>Object.assign(document.createElement(tag),value===undefined?{}:{textContent:value});
function create(o){
 let serial=0,s=null,active=null,readable=false,transcribing=null;
 const pendingLength=new Map(),knownLength=new Map();let lengthTimer=0,lengthFetch=null;
 const players=new Map(),bar=el("div");bar.className="chat-voice";bar.hidden=true;
 const button=(t,fn)=>{const x=el("button",t);x.type="button";x.className="chat-mini";x.addEventListener("click",fn);return x;};
 const note=el("span");note.setAttribute("role","status");note.className="chat-voice-note";
 const preview=el("audio");preview.controls=true;preview.preload="none";preview.hidden=true;preview.setAttribute("aria-label","Прослушать свою запись");
 function speeds(audio){
  if(!("playbackRate" in audio))return null;
  const label=el("label"),select=el("select");label.className="chat-voice-speed";label.hidden=true;
  select.setAttribute("aria-label","Скорость воспроизведения");
  rates.forEach(rate=>{const option=el("option",rateText(rate));option.value=String(rate);select.append(option);});
  select.value="1";label.append(select);
  function apply(){const rate=Number(select.value);audio.playbackRate=rates.includes(rate)?rate:1;}
  select.addEventListener("change",apply);audio.addEventListener("loadedmetadata",apply);
  return label;
 }
 const previewSpeed=speeds(preview);
 const inputMeter=el("meter");inputMeter.min=0;inputMeter.max=1;inputMeter.value=0;inputMeter.hidden=true;
 inputMeter.className="chat-voice-meter";inputMeter.setAttribute("aria-label","Уровень сигнала микрофона");
 function endMeter(run){
  if(!run||!run.mic)return;
  const {ctx,source}=run.mic;run.mic=null;clearInterval(run.micTimer);
  try{source.disconnect();}catch{}
  void ctx.close().catch(()=>{});
  inputMeter.value=0;
 }
 function startMeter(run){
  const AudioContext=window.AudioContext||window.webkitAudioContext;
  if(!AudioContext)return;
  let ctx,source;
  try{
   ctx=new AudioContext();
   const analyser=ctx.createAnalyser();
   analyser.fftSize=1024;
   if(typeof analyser.getFloatTimeDomainData!=="function")throw Error("meter");
   source=ctx.createMediaStreamSource(run.stream);source.connect(analyser);
   run.mic={ctx,source};const data=new Float32Array(analyser.fftSize);
   void ctx.resume().then(()=>{if(s===run)sync();},()=>{if(s===run){endMeter(run);sync();}});
   run.micTimer=setInterval(()=>{
    if(s!==run||run.phase!=="record")return;
    try{analyser.getFloatTimeDomainData(data);inputMeter.value=micLevel(data);}catch{endMeter(run);sync();}
   },100);
  }catch{if(source)try{source.disconnect();}catch{}if(ctx)void ctx.close().catch(()=>{});}
 }
 const record=button("Записать голос",start),stop=button("Остановить",finish),send=button("Отправить голос",upload),cancel=button("Отмена",()=>{reset("Запись отменена.");sync();});
 bar.append(record,stop,preview,send,cancel,note,inputMeter);if(previewSpeed)bar.append(previewSpeed);o.form.append(bar);
 const tracks=stream=>{for(const t of stream?.getTracks()||[])t.stop();};
 function clearAudio(a,url){a.pause();a.removeAttribute("src");a.load();if(url)URL.revokeObjectURL(url);}
 function sync(){
  const reader=o.canRead(),writer=o.canWrite();
  if(readable&&!reader)cleanup();readable=reader;
  if(s&&!writer)reset("");
  bar.hidden=!writer||!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder!=="function";
  const phase=s?.phase||"idle";record.hidden=phase!=="idle";stop.hidden=phase!=="record";preview.hidden=!s?.url;
  inputMeter.hidden=phase!=="record"||s?.mic?.ctx.state!=="running";if(previewSpeed)previewSpeed.hidden=preview.hidden;
  send.hidden=phase!=="ready";cancel.hidden=phase==="idle";cancel.disabled=phase==="upload";
 }
 function reset(message){
  ++serial;const run=s;s=null;
  if(run){clearTimeout(run.stop);clearInterval(run.tick);endMeter(run);run.controller?.abort();if(run.rec&&run.rec.state!=="inactive")try{run.rec.stop();}catch{}
   tracks(run.stream);if(run.url)clearAudio(preview,run.url);}
  note.textContent=message;
 }
 function cleanup(){clearTimeout(lengthTimer);lengthTimer=0;lengthFetch?.abort();lengthFetch=null;pendingLength.clear();knownLength.clear();reset("");for(const node of [...players.keys()])unmount(node);record.hidden=false;stop.hidden=true;preview.hidden=true;send.hidden=true;cancel.hidden=true;}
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
    run.blob=blob;run.duration=duration;run.length=durationOf(blob);run.url=URL.createObjectURL(blob);run.phase="ready";preview.src=run.url;
    note.textContent="Запись готова. Можно прослушать перед отправкой.";sync();
    void run.length.then(ms=>{if(s===run&&run.phase==="ready"&&ms)note.textContent="Запись готова · "+fraction(ms)+". Можно прослушать.";});
   };
   run.rec.onerror=()=>{if(s===run){reset("Не удалось записать звук.");sync();}};
   run.rec.start(250);run.stop=setTimeout(finish,limit);startMeter(run);
   run.tick=setInterval(()=>{note.textContent="Запись: "+Math.min(maxSeconds,Math.floor((performance.now()-run.started)/1000))+" / "+maxSeconds+" с";},500);
   note.textContent="Запись: 0 / "+maxSeconds+" с";sync();
  }catch{tracks(stream);if(s===run){reset("Микрофон недоступен или нет разрешения.");sync();}}
 }
 function finish(){
  const run=s;if(run?.phase!=="record")return;
  run.duration=Math.min(maxSeconds,Math.max(0,(performance.now()-run.started)/1000));run.phase="stopping";
  clearTimeout(run.stop);clearInterval(run.tick);endMeter(run);try{run.rec.stop();}catch{reset("Не удалось завершить запись.");}tracks(run.stream);sync();
 }
 async function upload(){
  const run=s;if(run?.phase!=="ready"||!o.canWrite()||document.hidden)return;
  run.phase="upload";preview.pause();run.controller=new AbortController();note.textContent="Отправляем голосовое…";sync();
  const timer=setTimeout(()=>run.controller.abort(),30000);
  try{
   const ms=await run.length;if(s!==run)return;if(run.controller.signal.aborted)throw new Error("upload timeout");
   const r=await o.upload(run.blob,run.duration,run.controller.signal,ms);if(s!==run)return;
   if(r.status===201){reset("Голосовое отправлено.");o.onSent?.();return;}
   const detail=await r.json().catch(()=>null);if(s!==run)return;
   if(o.onAccess?.(r.status,detail)){reset("Отправка недоступна.");return;}
   run.phase="ready";note.textContent=detail?.error==="quota"?"Хранилище голосовых заполнено.":r.status===429?"Слишком много запросов. Попробуй позже.":[413,415,422].includes(r.status)?"Формат или размер записи не подошёл.":"Не удалось отправить запись.";
  }catch{if(s===run){run.phase="ready";note.textContent="Не удалось подтвердить отправку. Можно повторить отправку этой же записи.";o.onSent?.();}}
  finally{clearTimeout(timer);sync();}
 }
 function unmount(node){const p=players.get(node);if(!p)return;p.controller?.abort();p.transcription?.abort();clearAudio(p.audio,p.url);if(active===p)active=null;players.delete(node);}
 function queueLength(id,player){
  if(!o.lengths)return;
  if(knownLength.has(id)){player.setLength(knownLength.get(id));return;}
  pendingLength.set(id,player);if(!lengthTimer&&!lengthFetch)lengthTimer=setTimeout(flushLengths,80);
 }
 async function flushLengths(){
  lengthTimer=0;if(!o.canRead()||document.hidden||!pendingLength.size)return;
  const batch=[...pendingLength].slice(0,50);for(const [id] of batch)pendingLength.delete(id);
  const c=new AbortController();lengthFetch=c;const timer=setTimeout(()=>c.abort(),7000);
  try{
   const response=await o.lengths(batch.map(([id])=>id),c.signal);
   if(!response.ok||c.signal.aborted)return;
   const body=await response.json();if(c.signal.aborted||!o.canRead())return;
   const mapping=new Map(Array.isArray(body.durations)?body.durations.map(x=>[String(x.id),precise(x.ms)]):[]);
   for(const [id,player] of batch){const ms=mapping.get(id)||null;knownLength.set(id,ms);player.setLength(ms);}
   while(knownLength.size>150)knownLength.delete(knownLength.keys().next().value);
  }catch{}finally{
   clearTimeout(timer);if(lengthFetch===c)lengthFetch=null;
   if(!lengthTimer&&!lengthFetch&&pendingLength.size&&o.canRead()&&!document.hidden)lengthTimer=setTimeout(flushLengths,80);
  }
 }
 function mount(node,row){
  const v=describe(row.voice);if(!v||!/^[1-9][0-9]{0,17}$/.test(row.id))return;
  const wrap=el("div");wrap.className="chat-voice-play";
  const audio=el("audio");audio.controls=true;audio.preload="none";audio.hidden=true;audio.setAttribute("aria-label","Голосовое сообщение");
  const speed=speeds(audio);
  const length=el("small");length.className="chat-voice-duration";length.hidden=true;
  const msg=el("span");msg.setAttribute("role","status");
  let exact=v.ms;
  const label=()=>exact?fraction(exact):"≈ "+Math.ceil(v.duration)+" с";
  const syncLength=()=>{length.textContent=label();play.textContent="Голосовое · "+label();};
  const play=button("Голосовое · "+label(),async()=>{
   if(!o.canRead()||document.hidden||p.controller)return;
   if(active&&active!==p)active.audio.pause();
   const c=new AbortController();p.controller=c;play.disabled=true;msg.textContent="Загрузка…";const timeout=setTimeout(()=>c.abort(),25000);
   try{
    const r=await o.download(row.id,c.signal);if(!r.ok||mime(r.headers.get("Content-Type"))!==v.mime)throw Error("audio");
    const blob=await r.blob();if(players.get(node)!==p||document.hidden||!o.canRead())return;
    if(!blob.size||blob.size>max)throw Error("size");
    p.blob=blob;p.url=URL.createObjectURL(blob);audio.src=p.url;audio.hidden=false;if(speed)speed.hidden=false;play.hidden=true;length.hidden=false;syncLength();
    if(!exact)void durationOf(blob).then(ms=>{if(ms&&players.get(node)===p){exact=ms;syncLength();}});msg.textContent="";active=p;audio.play().catch(()=>{});
   }catch{if(players.get(node)===p)msg.textContent="Голосовое недоступно.";}
   finally{clearTimeout(timeout);p.controller=null;play.disabled=false;}
  });
  const p={audio,controller:null,url:null,blob:null,transcription:null,setLength(ms){if(ms&&players.get(node)===p){exact=ms;syncLength();}}};players.set(node,p);if(!exact)queueLength(row.id,p);
  play.classList.add("chat-voice-action");
  const output=el("p");output.className="chat-voice-transcript";output.setAttribute("role","status");output.hidden=true;
  let transcript=null;
  const show=button("Текст",async()=>{
   if(!o.canRead()||document.hidden||players.get(node)!==p)return;
   if(p.transcription){p.transcription.abort();return;}
   if(transcript!==null){output.hidden=!output.hidden;show.setAttribute("aria-expanded",String(!output.hidden));return;}
   output.hidden=false;show.setAttribute("aria-expanded","true");
   if(transcribing){output.textContent="Подожди, уже расшифровывается другое голосовое.";return;}
   if(!window.FreemanVoiceText){output.textContent="Этот браузер не поддерживает локальную расшифровку.";return;}
   const c=new AbortController();p.transcription=c;transcribing=c;show.textContent="Отмена";show.setAttribute("aria-label","Остановить расшифровку");
   const current=()=>players.get(node)===p&&!document.hidden&&o.canRead();
   const status=text=>{if(current()&&!c.signal.aborted)output.textContent=text;};
   const timer=setTimeout(()=>c.abort(),270000);
   try{
    let blob=p.blob;
    if(!blob){
     status("Загружаю голосовое…");
     const response=await o.download(row.id,c.signal);
     if(!response.ok||mime(response.headers.get("Content-Type"))!==v.mime)throw new Error("voice");
     blob=await response.blob();
    }
    if(!current()||c.signal.aborted)return;
    if(!blob.size||blob.size>max)throw new Error("voice");
    const text=await window.FreemanVoiceText.run(blob,c.signal,status);
    if(!current()||c.signal.aborted)return;
    transcript=text.trim()||"Не удалось разобрать речь.";
    output.textContent=transcript;
   }catch{
    if(current())output.textContent=c.signal.aborted?"Расшифровка остановлена.":"Не удалось расшифровать. Попробуй ещё раз или прослушай запись.";
   }finally{
    clearTimeout(timer);p.transcription=null;if(transcribing===c)transcribing=null;show.textContent="Текст";show.setAttribute("aria-label","Показать текст голосового");
   }
  });
  show.classList.add("chat-voice-action","chat-voice-text-button");show.title="Показать текст голосового (первая загрузка около 45 МБ)";
  show.setAttribute("aria-label","Показать текст голосового");show.setAttribute("aria-expanded","false");
  audio.addEventListener("play",()=>{if(active&&active!==p)active.audio.pause();active=p;});
  wrap.append(play,audio,length,show);if(speed)wrap.append(speed);wrap.append(msg,output);node.append(wrap);
 }
 function suspend(){const uncertain=s?.phase==="upload";reset(uncertain?"Не удалось подтвердить отправку. Проверь чат перед повтором.":"");sync();for(const p of players.values()){p.controller?.abort();p.transcription?.abort();p.audio.pause();}}
 document.addEventListener("visibilitychange",()=>{if(document.hidden)suspend();});window.addEventListener("pagehide",suspend);
 sync();return {sync,mount,unmount,cleanup};
}
window.FreemanChatVoice={create,describe};
})();