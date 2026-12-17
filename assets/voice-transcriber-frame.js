(()=>{
"use strict";
let started=false;
window.addEventListener("message",e=>{
 if(started||e.source!==parent||e.origin!==new URL(document.URL).origin||e.data?.type!=="freeman-vosk-start"||e.ports.length!==1)return;
 started=true;
 const port=e.ports[0];let worker,workerUrl,modelUrl,done=false;
 function finish(type,text){
  if(done)return;done=true;worker?.terminate();
  if(workerUrl)URL.revokeObjectURL(workerUrl);
  if(modelUrl)URL.revokeObjectURL(modelUrl);
  port.postMessage({type,text});
 }
 try{
  const [bundle,archive,pcm]=e.data.data;
  if(bundle.byteLength!==5804767||archive.byteLength!==40810065||pcm.byteLength<4||pcm.byteLength>16000*123*4)throw new Error("data");
  const embedded=new TextDecoder().decode(bundle).match(/createBase64WorkerFactory\('([A-Za-z0-9+/=]+)'/);
  if(!embedded)throw new Error("bundle");
  let source=atob(embedded[1]);
  source=source.slice(source.indexOf("\n",10)+1);
  // Vosk normally uses IndexedDB. The isolated frame has no persistent storage.
  for(const [from,to] of [
   ['this.Vosk.FS.mount(this.Vosk.IDBFS, {}, storagePath);',''],
   ['return this.Vosk.syncFilesystem(true);','return true;'],
   ['return this.Vosk.syncFilesystem(false);','return true;'],
   ['new URL(modelUrl, location.href.replace(/^blob:/, ""))','new URL(modelUrl)']
  ]){if(!source.includes(from))throw new Error("worker revision");source=source.replace(from,to);}
  workerUrl=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
  modelUrl=URL.createObjectURL(new Blob([archive],{type:"application/gzip"}));
  worker=new Worker(workerUrl);worker.onerror=()=>finish("error");
  const samples=new Float32Array(pcm),recognizerId="voice";let offset=0,flushing=false,loaded=false;
  const pieces=[];
  function next(){
   if(offset>=samples.length){flushing=true;worker.postMessage({action:"retrieveFinalResult",recognizerId});return;}
   const chunk=samples.slice(offset,offset+8000);offset+=chunk.length;
   for(let i=0;i<chunk.length;i++)chunk[i]*=32768;
   worker.postMessage({action:"audioChunk",recognizerId,data:chunk,sampleRate:16000},[chunk.buffer]);
  }
  worker.onmessage=event=>{
   const m=event.data;
   if(m?.event==="error"){finish("error");return;}
   if(m?.event==="load"&&!loaded){
    if(!m.result){finish("error");return;}
    loaded=true;port.postMessage({type:"running"});worker.postMessage({action:"create",recognizerId,sampleRate:16000});next();return;
   }
   if(m?.recognizerId!==recognizerId||!["result","partialresult"].includes(m.event))return;
   if(m.event==="result"&&typeof m.result?.text==="string"&&m.result.text.trim())pieces.push(m.result.text.trim());
   if(flushing){finish("done",pieces.join(" "));return;}
   next();
  };
  worker.postMessage({action:"set",key:"logLevel",value:-1});
  worker.postMessage({action:"load",modelUrl});
 }catch{finish("error");}
});
})();