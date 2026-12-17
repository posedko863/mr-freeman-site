(()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const dbName="freeman-session-vault-v1", table="secure", legacyKey="freeman-team-session-v1", ownerPreference="freeman-owner-remember-v1";
 const keyNames={owner:"freeman-owner-admin-window-v1",team:legacyKey};
 const valid=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 const enc=new TextEncoder(),dec=new TextDecoder();
 const get=(area,k)=>{try{return area.getItem(k)||"";}catch{return "";}};
 const remove=(area,k,value)=>{try{if(value===undefined||area.getItem(k)===value)area.removeItem(k);}catch{}};
 const assign=(area,k,v)=>{try{area.setItem(k,v);}catch{}};
 let connection=null,secret=null;
 let channel=null;try{if(typeof BroadcastChannel==="function")channel=new BroadcastChannel(dbName);}catch{}
 const browserStorage=name=>{try{return window[name];}catch{return null;}};
 const local=browserStorage("localStorage"),tab=browserStorage("sessionStorage");
 const open=()=>new Promise(resolve=>{
  if(!window.indexedDB||!window.crypto?.subtle){resolve(null);return;}
  let done=false;
  const finish=db=>{if(done){db?.close();return;}done=true;clearTimeout(timer);resolve(db);};
  const timer=setTimeout(()=>finish(null),2000);
  try{
   const req=indexedDB.open(dbName,1);
   req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(table))req.result.createObjectStore(table);};
   req.onsuccess=()=>finish(req.result);
   req.onerror=req.onblocked=()=>finish(null);
  }catch{finish(null);}
 });
 function tx(mode,operation){
  return new Promise((resolve,reject)=>{
   try{
    const job=connection.transaction(table,mode),store=job.objectStore(table);
    let output;
    job.oncomplete=()=>resolve(output);
    job.onabort=job.onerror=()=>reject(job.error||Error("Vault unavailable"));
    operation(store,v=>{output=v;});
   }catch(e){reject(e);}
  });
 }
 const read=k=>tx("readonly",(store,done)=>{const r=store.get(k);r.onsuccess=()=>done(r.result);});
 const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(dbName+":"+v))),b=>b.toString(16).padStart(2,"0")).join("");
 async function initKey(){
  const current=await read("key");if(current)return current;
  const made=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
  return tx("readwrite",(store,done)=>{const r=store.get("key");r.onsuccess=()=>{if(!r.result)store.add(made,"key");done(r.result||made);};});
 }
 const metadata=mode=>enc.encode(dbName+":"+mode);
 const ops={owner:Promise.resolve(),team:Promise.resolve()};
 function serial(mode,fn){const run=ops[mode].catch(()=>{}).then(fn);ops[mode]=run;return run;}
 async function put(mode,token){
  const hash=await digest(token);const old=await read(mode);
  if(old?.hash===hash)return true;
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:metadata(mode)},secret,enc.encode(token));
  return tx("readwrite",(store,done)=>{
   const request=store.get("revoked:"+mode);request.onsuccess=()=>{
    if(request.result===hash){done(false);return;}
    store.put({hash,iv,ciphertext},mode);done(true);
   };
  });
 }
 async function erase(mode,token,revoke){
  const hash=valid(token)?await digest(token):null;
  const erased=await tx("readwrite",(store,done)=>{
   const r=store.get(mode);r.onsuccess=()=>{
    if(revoke&&hash)store.put(hash,"revoked:"+mode);
    if(!hash||r.result?.hash===hash){store.delete(mode);done(true);}else done(false);
   };
  });
  return {erased,hash};
 }
 async function restore(mode){
  if(valid(get(tab,keyNames[mode])))return;
  const item=await read(mode);if(!item)return;
  try{
   const raw=dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:item.iv,additionalData:metadata(mode)},secret,item.ciphertext));
   if(!valid(raw)||await digest(raw)!==item.hash)return;
   const fresh=await read(mode);if(fresh?.hash!==item.hash||valid(get(tab,keyNames[mode])))return;
   assign(tab,keyNames[mode],raw);
  }catch{}
 }
 const ready=(async()=>{
  try{
   connection=await open();if(!connection)return false;
   secret=await initKey();if(!secret)return false;
   const legacy=get(local,legacyKey);
   if(valid(legacy)){
    const active=get(tab,legacyKey);
    if(!valid(active)||active===legacy){
     assign(tab,legacyKey,legacy);
     try{if(await put("team",legacy))remove(local,legacyKey,legacy);}catch{}
    }else remove(local,legacyKey,legacy);
   }
   await Promise.all([restore("owner"),restore("team")]);return true;
  }catch{return false;}
 })();
 if(channel)channel.onmessage=async event=>{
  const mode=event.data?.mode, hash=event.data?.hash;if(!Object.hasOwn(keyNames,mode)||!valid(hash))return;
  const token=get(tab,keyNames[mode]);if(!valid(token))return;
  try{if(await digest(token)!==hash||get(tab,keyNames[mode])!==token)return;}catch{return;}
  remove(tab,keyNames[mode],token);
  if(mode==="owner")remove(tab,"freeman-owner-comment-session-v1");
  window.dispatchEvent(new CustomEvent("freeman-session-invalidated",{detail:{mode}}));
 };
 window.FreemanSessionVault={
  ready,
  ownerRemember:()=>get(local,ownerPreference)!=="off",
  setOwnerRemember:on=>assign(local,ownerPreference,on?"on":"off"),
  remember(mode,token,on=true){
   if(!Object.hasOwn(keyNames,mode)||!valid(token))return Promise.resolve(false);
   return serial(mode,async()=>{if(!await ready)return false;if(on)return put(mode,token);await erase(mode,null,false);return true;}).catch(()=>false);
  },
  clear(mode,token){
   if(!Object.hasOwn(keyNames,mode)||!valid(token))return Promise.resolve(false);
   if(mode==="team")remove(local,legacyKey,token);
   return serial(mode,async()=>{
    if(!await ready){if(channel&&crypto?.subtle)channel.postMessage({mode,hash:await digest(token)});return false;}
    const {hash}=await erase(mode,token,true);if(channel&&hash)channel.postMessage({mode,hash});return true;
   }).catch(()=>false);
  }
 };
})();