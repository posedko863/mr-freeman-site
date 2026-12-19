"use strict";
const vm=require("node:vm"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const source=fs.readFileSync(path.join(__dirname,"../assets/server-sync.js"),"utf8");
const key=source.match(/expectedKey="([^"]+)"/)[1];
const primary="https://verbdiztsyltevzshobd.supabase.co/functions/v1/";
const data=new Map(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const harness=()=>{
 const events={},requests=[],restored=[],health={primary:true,backup:true},api={primary:200,backup:200},nav={onLine:true,connection:{addEventListener:(n,f)=>events["connection:"+n]=f}};
 const win={addEventListener:(n,f)=>events[n]=f,dispatchEvent:e=>restored.push(e.type)};
 const doc={hidden:false,body:{append(){}},createElement(){return {setAttribute(){}}},addEventListener:(n,f)=>events[n]=f};
 const location={origin:"https://posedko863.github.io",pathname:"/mr-freeman-site/",href:"https://posedko863.github.io/mr-freeman-site/"};
 const response=status=>({ok:status>=200&&status<300,status,json:async()=>({publicKey:key,build:"1797632845"})});
 const fetch=async(url,opts)=>{
  url=String(url);const route=url.includes(".functions.")?"backup":"primary";
  const probe=url.includes("push-key"),method=opts?.method||"GET";
  requests.push({url,route,probe,method,options:opts});
  if(opts?.signal?.aborted)throw opts.signal.reason;
  if(probe){if(route==="primary")await sleep(2);if(!health[route])throw new TypeError("network");return response(200);}
  if(url.includes("vk-public-feed"))return response(503);
  if(api[route]==="network")throw new TypeError("lost response");
  return response(api[route]);
 };
 const timer=(fn,ms)=>{const t=setTimeout(fn,ms);t.unref();return t;};
 vm.runInNewContext(source,{window:win,document:doc,navigator:nav,location,fetch,URL,AbortController,AbortSignal,DOMException,Event,performance,setTimeout:timer,clearTimeout,sessionStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}});
 return {win,doc,nav,events,requests,restored,health,api,route:()=>win.freemanNetwork.snapshot().route,call:(p,options)=>win.freemanServerFetch(primary+p,options),reads:()=>requests.filter(r=>!r.probe&&!r.url.includes("version.json"))};
};
(async()=>{
 const h=harness();await sleep(20);assert.equal(h.route(),"primary","reserve racing ahead must not trigger a switch");
 const before=h.requests.length;assert.equal((await h.call("vk-public-feed")).status,503);await sleep(20);assert.equal(h.requests.length,before+1);assert.equal(h.route(),"primary");
 h.api.primary=401;let n=h.reads().length;assert.equal((await h.call("site-chat")).status,401);assert.equal(h.reads().length,n+1);
 h.api.primary=429;n=h.reads().length;assert.equal((await h.call("site-chat")).status,429);assert.equal(h.reads().length,n+1);
 h.api.primary=503;n=h.reads().length;assert.equal((await h.call("site-chat")).status,200);assert.equal(h.reads().length,n+2);await sleep(20);assert.equal(h.route(),"primary","service error alone cannot switch routes");
 h.api.primary="network";h.health.primary=false;
 n=h.reads().length;await assert.rejects(h.call("site-chat",{method:"POST",body:"{}"}));assert.equal(h.reads().length,n+1);
 n=h.reads().length;await assert.rejects(h.call("site-team?action=challenge"));assert.equal(h.reads().length,n+1);
 n=h.reads().length;await assert.rejects(h.call("site-chat",{method:"DELETE"}));assert.equal(h.reads().length,n+1);
 n=h.reads().length;assert.equal((await h.call("site-chat",{headers:{"X-Session":"mock"}})).status,200);
 assert.equal(h.reads().length,n+2);assert.equal(h.route(),"backup");assert.ok(h.restored.includes("freeman-server-restored"));
 const pair=h.reads().slice(-2);assert.equal(pair[1].options.headers["X-Session"],"mock");assert.equal(pair[1].options.redirect,"error");assert.equal(pair[1].options.credentials,"omit");
 const controller=new AbortController();controller.abort();n=h.reads().length;await assert.rejects(h.call("site-chat",{signal:controller.signal}));assert.equal(h.reads().length,n);
 const next=harness();await sleep(20);assert.equal(next.route(),"backup","same tab remembers proven route");
 next.nav.onLine=false;next.events.offline();assert.equal(next.win.freemanNetwork.snapshot().state,"offline");
 next.nav.onLine=true;next.events.online();await sleep(20);assert.equal(next.win.freemanNetwork.snapshot().state,"online");
 const previous=next.requests.length;next.events["connection:change"]();next.events["connection:change"]();await sleep(30);assert.equal(next.requests.length,previous,"network estimates do not abort active tests");
 console.log("PASS: preferred route, 401/429, isolated VK 503, endpoint 503, only safe GET retry, no replay of POST/DELETE/challenge, cancellation, alternate route, same-tab persistence, offline/online");
})().catch(e=>{console.error(e);process.exitCode=1;});
