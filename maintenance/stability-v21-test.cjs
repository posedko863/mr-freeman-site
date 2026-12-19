"use strict";
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const root=path.join(__dirname,".."),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
async function liveTest(){
 const timers=new Map(),events={},docEvents={};let id=0,requests=0,changes=0;
 const win={addEventListener:(n,f)=>events[n]=f,removeEventListener:n=>delete events[n]};
 const doc={hidden:false,addEventListener:(n,f)=>docEvents[n]=f,removeEventListener:n=>delete docEvents[n]};
 const nav={onLine:true},now=()=>10000;
 const fetch=async()=>{requests++;return {ok:true,json:async()=>({revision:"1"})};};
 const clock={now};
 vm.runInNewContext(read("assets/site-live.js"),{window:win,document:doc,navigator:nav,location:{origin:"https://posedko863.github.io"},URLSearchParams,AbortController,Date:clock,Math,fetch,setTimeout:(fn,ms)=>{timers.set(++id,{fn,ms});return id;},clearTimeout:n=>timers.delete(n)});
 const live=win.makeFreemanLive({scope:"comments",onChange:()=>changes++});
 live.start();await flush();assert.equal(changes,1);
 async function next(){const item=[...timers.entries()].find(([,t])=>t.ms<24000);assert.ok(item);timers.delete(item[0]);item[1].fn();await flush();return item[1].ms;}
 assert.equal(await next(),40);
 const first=[...timers.values()][0].ms;assert.ok(first>=1000&&first<1250);
 await next();assert.ok([...timers.values()][0].ms>=2000);
 nav.onLine=false;events.offline();assert.equal(timers.size,0);
 const old=requests;await flush();assert.equal(requests,old);
 nav.onLine=true;events.online();await flush();assert.equal(requests,old+1);
 live.stop();assert.equal(timers.size,0);
 console.log("PASS: unchanged rapid replies back off; offline suspends; online restores live sync");
}
async function workerTest(){
 const scope="https://posedko863.github.io/mr-freeman-site/",handlers={},stores=new Map(),shown=[];
 let offline=false;
 const caches={open:async name=>{if(!stores.has(name))stores.set(name,new Map());const store=stores.get(name);return {match:async u=>store.get(String(u))?.clone(),put:async(u,r)=>{store.set(String(u),r.clone());}};}};
 const self={registration:{scope,showNotification:async(...args)=>shown.push(args)},clients:{claim:async()=>{},matchAll:async()=>[]},skipWaiting:async()=>{},addEventListener:(n,f)=>handlers[n]=f};
 const fetch=async req=>{if(offline)throw Error("offline");const url=String(req.url||req);
 return url.endsWith(".webp")?new Response("public-image",{headers:{"content-type":"image/webp"}}):new Response("public offline information",{headers:{"content-type":"text/html"}});};
 vm.runInNewContext(read("push-worker.js"),{self,caches,fetch,URL,Response,Date,AbortController,setTimeout,clearTimeout});
 let pending;handlers.install({waitUntil:p=>pending=p});await pending;
 assert.deepEqual([...stores.get("freeman-offline-v1").keys()],[scope+"offline.html"]);
 assert.deepEqual([...stores.get("freeman-offline-public-v1").keys()],[scope+"assets/emblem-header.webp"]);
 const request=async req=>{let result;handlers.fetch({request:req,respondWith:p=>result=p});return result?await result:undefined;};
 assert.equal(await request({url:"https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-chat",method:"GET",mode:"cors"}),undefined);
 assert.equal(await request({url:scope+"settings.html",method:"POST",mode:"navigate"}),undefined);
 await request({url:scope+"admin.html",method:"GET",mode:"navigate"});
 assert.deepEqual([...stores.get("freeman-offline-v1").keys()],[scope+"offline.html"]);
 offline=true;
 assert.equal(await (await request({url:scope+"admin.html",method:"GET",mode:"navigate"})).text(),"public offline information");
 assert.equal(await (await request({url:scope+"assets/emblem-header.webp",method:"GET",destination:"image",mode:"no-cors"})).text(),"public-image");
 const test_id="12345678-1234-1234-1234-123456789abc";
 handlers.push({data:{json:()=>({type:"test",test_id,url:"https://example.invalid"})},waitUntil:p=>pending=p});await pending;
 assert.equal(shown.length,1);assert.equal(shown[0][1].data.target,scope);
 const receipt=await stores.get("freeman-push-diagnostic-v1").get(scope+"__push_diagnostic__").json();
 assert.equal(receipt.result,"created");assert.equal(receipt.visible,false);assert.ok(receipt.at>=receipt.received_at);
 console.log("PASS: offline public-only cache, no private/API cache, push receipt and safe notification target");
}
function markupTest(){
 for(const file of ["index.html","offline.html","updates.html","system-admin.html"]){
  const html=read(file);
  for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
   if(/\bsrc=|application\/ld\+json/.test(m[1]))continue;
   // The build substitutes liquid timestamps; use a placeholder in syntax checks.
   new vm.Script(m[2].replace(/\{\{[^}]+\}\}/g,"1797632845"),{filename:file});
  }
 }
 assert.match(read("index.html"),/document\.title=title==='ZORIVANT'\?'ZORIVANT — личный сайт из Иркутска'/);
 assert.match(read("index.html"),/<h1 id="site-heading"><span>ZORIVANT<\/span><\/h1>/);
 assert.equal(JSON.parse(read("manifest.webmanifest")).name,"ZORIVANT");
 assert.match(read("push-worker.js"),/const site="ZORIVANT"/);
 // Global releases are prepended to _data/releases.json. The three published
 // surfaces must use this same list; routine builds do not change the release number.
 const releases=JSON.parse(read("_data/releases.json"));
 assert.ok(Array.isArray(releases)&&releases.length);
 const ids=new Set();
 let previous=null;
 for(const release of releases){
  assert.match(release.version,/^[1-9][0-9]*\.[0-9]+(?:\.[0-9]+)?$/);
  assert.equal(release.id,"release-"+release.version.replaceAll(".","-"));
  assert.ok(!ids.has(release.id));ids.add(release.id);
  assert.match(release.date,/^\d{4}-\d{2}-\d{2}$/);
  assert.ok([release.title,release.date_label].every(x=>typeof x==="string"&&x.trim()));
  assert.ok(Array.isArray(release.highlights)&&release.highlights.length&&release.highlights.every(x=>typeof x==="string"&&x.trim()));
  const next=release.version.split(".").map(Number);
  if(previous){
   const first=[0,1,2].find(i=>(previous[i]??0)!==(next[i]??0));
   assert.ok(first!==undefined&&(previous[first]??0)>(next[first]??0),"Newest global release must appear first");
  }
  previous=next;
 }
 for(const file of ["index.html","updates.html","version.json"])assert.ok(read(file).includes("assign latest_release = site.data.releases | first"),file);
 assert.match(read("index.html"),/Что нового · \{\{ latest_release\.version \| escape \}\}/);
 assert.match(read("index.html"),/for item in latest_release\.highlights/);
 assert.match(read("index.html"),/updates\.html#\{\{ latest_release\.id \| escape \}\}/);
 assert.match(read("updates.html"),/for release in site\.data\.releases/);
 assert.match(read("version.json"),/"release":\{\{ latest_release\.version \| jsonify \}\}/);
 assert.match(read("assets/system-admin.js"),/namesAndChecks=\[\.\.\.new Set/);
 console.log("PASS: inline scripts parse, release entry, SEO title and dynamic system check list");
}
(async()=>{await liveTest();await workerTest();markupTest();})().catch(e=>{console.error(e);process.exitCode=1;});
