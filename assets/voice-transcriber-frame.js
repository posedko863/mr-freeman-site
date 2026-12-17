(()=>{
"use strict";
let started=false;
async function unpackVoskZip(FS, url, root) {
 const res=await fetch(url);
 if(!res.ok)throw Error("model");
 const zip=await res.arrayBuffer();
 if(zip.byteLength!==46236750)throw Error("archive");
 const view=new DataView(zip),decode=new TextDecoder(),prefix="vosk-model-small-ru-0.22/";
 const sizes={"graph/phones/word_boundary.int":2166,"graph/Gr.fst":32288259,"graph/HCLr.fst":32993810,"graph/disambig_tid.int":25,"am/final.mdl":15862383,"conf/model.conf":289,"conf/mfcc.conf":131,"ivector/final.dubm":168048,"ivector/global_cmvn.stats":1077,"ivector/final.ie":9927287,"ivector/final.mat":44975,"ivector/splice.conf":35,"ivector/online_cmvn.conf":95};
 let offset=0;const found=new Set();
 for(let entry=0;entry<30;entry++){
  if(offset+30>zip.byteLength)throw Error("archive header");
  const signature=view.getUint32(offset,true);
  if(signature===0x02014b50)break;
  if(signature!==0x04034b50||view.getUint16(offset+6,true)!==0)throw Error("archive entry");
  const method=view.getUint16(offset+8,true),compressed=view.getUint32(offset+18,true),size=view.getUint32(offset+22,true);
  const nameLength=view.getUint16(offset+26,true),extra=view.getUint16(offset+28,true);
  const start=offset+30+nameLength+extra;
  if(nameLength>128||start+compressed>zip.byteLength)throw Error("archive bounds");
  const name=decode.decode(new Uint8Array(zip,offset+30,nameLength));offset=start+compressed;
  if(!name.startsWith(prefix))throw Error("archive path");
  const path=name.slice(prefix.length);
  if(!Object.hasOwn(sizes,path))continue;
  if(found.has(path)||size!==sizes[path]||method!==8)throw Error("model file");
  const result=new Uint8Array(size);let count=0;
  const reader=new Blob([new Uint8Array(zip,start,compressed)]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  try{for(;;){const item=await reader.read();if(item.done)break;
   if(item.value.length>size-count){void reader.cancel();throw Error("file bounds");}
   result.set(item.value,count);count+=item.value.length;
  }}finally{reader.releaseLock();}
  if(count!==size)throw Error("file size");
  const full=root+"/"+path;FS.mkdirTree(full.slice(0,full.lastIndexOf("/")));
  FS.writeFile(full,result,{canOwn:true});found.add(path);
 }
 if(found.size!==Object.keys(sizes).length)throw Error("model incomplete");
}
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
  const zipped=archive.byteLength===46236750;
  if(bundle.byteLength!==5804767||(!zipped&&archive.byteLength!==40810065)||pcm.byteLength<4||pcm.byteLength>16000*123*4)throw new Error("data");
  const embedded=new TextDecoder().decode(bundle).match(/createBase64WorkerFactory\('([A-Za-z0-9+/=]+)'/);
  if(!embedded)throw new Error("bundle");
  let source=atob(embedded[1]);
  source=source.slice(source.indexOf("\n",10)+1);
  // Vosk normally uses IndexedDB. The isolated frame has no persistent storage.
  for(const [from,to] of [
   ['this.Vosk.FS.mount(this.Vosk.IDBFS, {}, storagePath);',''],
   ['return this.Vosk.syncFilesystem(true);','return true;'],
   ['return this.Vosk.syncFilesystem(false);','return true;'],
   ['new URL(modelUrl, location.href.replace(/^blob:/, ""))','new URL(modelUrl)'],
   ...(zipped?[['this.Vosk.downloadAndExtract(fullModelUrl.toString(), modelPath)','unpackVoskZip(this.Vosk.FS, fullModelUrl.toString(), modelPath)']]:[])
  ]){if(!source.includes(from))throw new Error("worker revision");source=source.replace(from,to);}
  workerUrl=URL.createObjectURL(new Blob([unpackVoskZip.toString(),"\n",source],{type:"text/javascript"}));
  modelUrl=URL.createObjectURL(new Blob([archive],{type:zipped?"application/zip":"application/gzip"}));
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