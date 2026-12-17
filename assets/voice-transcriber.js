(()=>{
"use strict";
const engine=["https://cdn.jsdelivr.net/npm/vosk-browser@0.0.8/dist/vosk.js",5804767,"29504515526e974f4cb053cf08811c4de5fb2a74007c0a5a957db50eaa8d5d0c"];
const model=["https://huggingface.co/rhasspy/vosk-models/resolve/e7ac2109d134b5f2404ba95389b2fb51916d4cab/ru/vosk-model-small-ru-0.22.zip",46236750,"961d5ff98a17f4aa6de69864d0aa71fa5bac682301d2b5d17a3f24c5c99a46d4",true];
const legacy=["https://raw.githubusercontent.com/ccoreilly/vosk-browser/49772cd2fb0da14645cb73cea431a2ce6c6e90d0/models/vosk-model-small-ru-0.4.tar.gz",40810065,"b855cf79a513023af4090739caa407203754d7db98ccb3b8d4162f5d7f6a3f8e"];
const Decode=window.OfflineAudioContext||window.webkitOfflineAudioContext;
if(!Decode||!window.WebAssembly||!window.crypto?.subtle||!window.MessageChannel)return;
async function asset([url,size,sha,redirect],signal){
 const r=await fetch(url,{signal,credentials:"omit",referrerPolicy:"no-referrer",redirect:redirect?"follow":"error",cache:"force-cache"});
 if(!r.ok||!r.body)throw new Error("asset");
 const result=new Uint8Array(size),reader=r.body.getReader();let written=0;
 try{for(;;){const next=await reader.read();if(next.done)break;
  if(next.value.length>size-written){void reader.cancel();throw new Error("size");}
  result.set(next.value,written);written+=next.value.length;
 }}finally{reader.releaseLock();}
 if(written!==size)throw new Error("length");
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",result)),x=>x.toString(16).padStart(2,"0")).join("");
 if(hash!==sha)throw new Error("hash");
 return result.buffer;
}
async function loadModel(signal){
 try{
  new DecompressionStream("deflate-raw");
  return await asset(model,signal);
 }catch(e){signal.throwIfAborted();return await asset(legacy,signal);}
}
async function pcm(clip){const ctx=new Decode(1,1,16000);
 const b=await ctx.decodeAudioData(await clip.arrayBuffer());
 if(!b.length||b.length>16000*123||b.numberOfChannels<1||b.numberOfChannels>8||b.sampleRate!==16000)throw new Error("audio");
 const mono=new Float32Array(b.length);
 for(let i=0;i<b.numberOfChannels;i++){const samples=b.getChannelData(i);
  for(let j=0;j<mono.length;j++)mono[j]+=samples[j]/b.numberOfChannels;
 }return mono.buffer;
}
function recognize(data,signal,onStatus){
 return new Promise((resolve,reject)=>{
  signal.throwIfAborted();const frame=document.createElement("iframe"),channel=new MessageChannel();
  frame.setAttribute("sandbox","allow-scripts");frame.title="Локальное распознавание речи";frame.hidden=true;
  let settled=false;
  function finish(error,value){
   if(settled)return;settled=true;
   channel.port1.close();frame.remove();signal.removeEventListener("abort",abort);
   if(error)reject(error);else resolve(value);
  }
  const abort=()=>finish(signal.reason||new DOMException("cancelled","AbortError"));
  signal.addEventListener("abort",abort,{once:true});
  channel.port1.onmessage=e=>{
   const m=e.data;if(m?.type==="running")onStatus("Распознаю речь на этом устройстве…");
   if(m?.type==="done"&&typeof m.text==="string")finish(null,m.text.slice(0,12000));
   if(m?.type==="error")finish(new Error("recognizer"));
  };
  frame.addEventListener("load",()=>{try{frame.contentWindow.postMessage({type:"freeman-vosk-start",data},"*",[channel.port2,...data]);}catch(e){finish(e);}},{once:true});
  frame.src="voice-transcriber.html";
  document.body.append(frame);
 });
}
async function run(clip,signal,onStatus=()=>{}){
 signal.throwIfAborted();
 const child=new AbortController(),abort=()=>child.abort(signal.reason);
 signal.addEventListener("abort",abort,{once:true});
 const deadline=setTimeout(()=>child.abort(new Error("timeout")),240000);
 try{
  onStatus("Загружаю модель для расшифровки…");
  const data=await Promise.all([asset(engine,child.signal),loadModel(child.signal),pcm(clip)]);
  return await recognize(data,child.signal,onStatus);
 }finally{clearTimeout(deadline);signal.removeEventListener("abort",abort);child.abort();}
}
window.FreemanVoiceText={run};
})();