(()=>{
"use strict";
if(location.origin!=="https://posedko863.github.io"||!location.pathname.endsWith("/chat.html")||typeof HTMLDialogElement==="undefined"||typeof HTMLDialogElement.prototype.showModal!=="function")return;
const room=document.getElementById("chat-room"),bar=room?.querySelector(".chat-room-bar");if(!room||!bar)return;
const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-presence",apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb",cap=/^[a-f0-9]{64}$/,handle=/^[a-z0-9][a-z0-9_]{2,23}$/;
const n=(tag,txt,cls)=>{const x=document.createElement(tag);if(txt)x.textContent=txt;if(cls)x.className=cls;return x;};
const button=(label,cls)=>{const x=n("button",label,cls);x.type="button";return x;};
const row=n("div","","chat-roster-tools"),open=button("Участники чата","chat-roster-trigger");row.append(open);row.hidden=true;bar.before(row);
const dialog=n("dialog","","chat-roster-dialog");dialog.id="chat-roster";
open.title="Счётчик показывает участников, которые недавно были активны в открытом чате и не скрыли статус.";open.setAttribute("aria-haspopup","dialog");open.setAttribute("aria-controls",dialog.id);
const title=n("h2","Участники общего чата");title.id="chat-roster-title";dialog.setAttribute("aria-labelledby",title.id);
const head=n("div","","chat-roster-head"),close=button("Закрыть");head.append(title,close);
const search=n("label","Поиск по имени или @нику","chat-roster-search"),input=n("input");input.type="search";input.maxLength=40;input.autocomplete="off";search.append(input);
const status=n("p","","chat-roster-status");status.setAttribute("role","status");
const list=n("ul","","chat-roster-list"),controls=n("div","","chat-roster-navigation"),previous=button("Назад"),next=button("Дальше");
controls.append(previous,next);controls.hidden=true;dialog.append(head,search,status,list,controls);document.body.append(dialog);
let identity=null,timer=null,debounce=null,flight=null,query="",cursor="",history=[],nextCursor=null,lastRows="",allowed=false,lastSuccess=0;
const nums=new Intl.NumberFormat("ru-RU"), every=35000;
function pick(){try{const o=sessionStorage.getItem("freeman-owner-admin-window-v1"),key="freeman-team-session-v1",t=sessionStorage.getItem(key)||localStorage.getItem(key);if(cap.test(o??""))return {name:"x-moderator-key",token:o};if(cap.test(t??""))return {name:"x-team-token",token:t};}catch{}return null;}
const same=(a,b)=>a===b||Boolean(a&&b&&a.token===b.token&&a.name===b.name);
function networkUp(){return window.navigator?.onLine!==false;}
function available(){return !room.hidden&&!document.hidden&&networkUp()&&Boolean(pick());}
function offlineRoster(){
 stop();if(row.hidden||room.hidden||!pick())return;
 open.textContent="Участники · нет подключения";open.setAttribute("aria-label","Список участников: нет подключения");
 lastRows="";list.replaceChildren();controls.hidden=true;
 if(dialog.open)status.textContent="Нет подключения. Список обновится, когда связь вернётся.";
}
function stop(){clearTimeout(timer);clearTimeout(debounce);timer=debounce=null;if(flight){flight.controller.abort();flight=null;}}
function clear(){allowed=false;lastSuccess=0;row.hidden=true;open.textContent="Участники чата";if(dialog.open)dialog.close();input.value="";query=cursor=lastRows="";history=[];nextCursor=null;list.replaceChildren();controls.hidden=true;}
function schedule(ms=every){clearTimeout(timer);timer=available()?setTimeout(()=>{timer=null;void refresh();},ms):null;}
function draw(data){
 if(!Number.isSafeInteger(data?.total)||!Number.isSafeInteger(data?.online)||data.total<0||data.online<0||data.online>data.total)throw Error("result");
 allowed=true;lastSuccess=Date.now();row.hidden=false;
 const counts="Участники "+nums.format(data.total)+" · В чате "+nums.format(data.online);
 if(open.textContent!==counts)open.textContent=counts;
 open.setAttribute("aria-label","Список участников чата: всего "+data.total+", сейчас в чате "+data.online);
 if(!dialog.open||!Array.isArray(data.items))return;
 const items=data.items.slice(0,16).filter(x=>typeof x?.handle==="string"&&handle.test(x.handle)&&typeof x.name==="string");
 const mark=JSON.stringify(items);
 if(mark!==lastRows){lastRows=mark;list.replaceChildren(...items.map(v=>{
  const item=n("li","","chat-roster-row"),id=n("div","","chat-roster-identity");
  const nick=n("a",v.name,"chat-roster-nick");nick.href="profile.html?u="+encodeURIComponent(v.handle);
  const tones=["owner","member","red","pink","orange","gold","green","purple"];
  nick.dataset.nameTone=tones.includes(v.name_tone)?v.name_tone:v.handle==="mrfreeman"?"owner":"member";
  id.append(nick,n("small","@"+v.handle));
  const shown=v.online===true,online=n("span",shown?"В чате":"Не в чате","chat-roster-state");online.dataset.online=String(shown);item.append(id,online);return item;
 }));}
 const label=items.length?"":(query?"Ничего не найдено.":"В списке пока никого нет.");if(status.textContent!==label)status.textContent=label;
 nextCursor=typeof data.next==="string"&&handle.test(data.next)&&data.next!==cursor?data.next:null;
 previous.disabled=history.length===0;next.disabled=nextCursor===null;controls.hidden=previous.disabled&&next.disabled;
}
async function refresh(replace=false){
 const auth=pick();if(room.hidden||!auth){stop();clear();identity=null;return;}if(document.hidden){stop();return;}
 if(!same(auth,identity)){stop();clear();identity=auth;}if(!networkUp()){offlineRoster();return;}if(flight){if(!replace)return;flight.controller.abort();}
 clearTimeout(timer);timer=null;
 const controller=new AbortController(),detail=dialog.open,wanted={controller,detail};flight=wanted;
 const body={operation:"chat-roster",active:true,view:detail?"list":"summary"};
 if(detail){body.query=query;if(cursor)body.after=cursor;}
 if(detail&&!list.childElementCount)status.textContent="Загружаем…";
 const limit=setTimeout(()=>controller.abort(),6000);
 try{
  const r=await (window.freemanServerFetch||fetch)(endpoint,{method:"POST",headers:{apikey,"Content-Type":"application/json",[auth.name]:auth.token},body:JSON.stringify(body),signal:controller.signal,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});
  if(flight!==wanted||!same(auth,pick())||room.hidden||document.hidden)return;
  if(r.status===401||r.status===403){clear();return;}if(!r.ok)throw Error("request");
  const data=await r.json();if(flight===wanted&&same(auth,pick())&&!room.hidden&&!document.hidden)draw(data);
 }catch{
  if(flight===wanted&&!document.hidden&&same(auth,pick())&&!room.hidden){
   if(lastSuccess&&Date.now()-lastSuccess>=80000){
    open.textContent="Участники · статус недоступен";open.setAttribute("aria-label","Список участников: сетевой статус недоступен");
    lastRows="";list.replaceChildren();controls.hidden=true;
   }
   if(detail&&dialog.open)status.textContent="Не удалось обновить список. Попробуй открыть его снова.";
  }
 }finally{clearTimeout(limit);if(flight===wanted){flight=null;schedule();}}
}
open.onclick=()=>{if(!allowed||room.hidden||!pick())return;history=[];query=cursor=lastRows="";input.value="";list.replaceChildren();controls.hidden=true;dialog.showModal();void refresh(true);};
close.onclick=()=>dialog.close();
dialog.addEventListener("close",()=>{clearTimeout(debounce);debounce=null;if(!row.hidden)open.focus({preventScroll:true});});
input.addEventListener("input",()=>{clearTimeout(debounce);debounce=setTimeout(()=>{
 if(!dialog.open)return;query=Array.from(input.value.trim().replace(/[\p{Cc}\p{Cf}]/gu,"")).slice(0,40).join("");cursor=lastRows="";history=[];nextCursor=null;list.replaceChildren();controls.hidden=true;void refresh(true);
},280);});
input.addEventListener("keydown",e=>{if(e.key==="Enter")e.preventDefault();});
next.onclick=()=>{if(!dialog.open||!nextCursor)return;history.push(cursor);cursor=nextCursor;nextCursor=null;previous.disabled=next.disabled=true;void refresh(true);};
previous.onclick=()=>{if(!dialog.open||!history.length)return;cursor=history.pop();nextCursor=null;previous.disabled=next.disabled=true;void refresh(true);};
function visible(){if(room.hidden){stop();clear();identity=null;return;}if(document.hidden){stop();return;}void refresh();}
new MutationObserver(visible).observe(room,{attributes:true,attributeFilter:["hidden"]});
document.addEventListener("visibilitychange",visible);for(const name of ["pageshow","storage","freeman-auth-changed","freeman-session-invalidated"])window.addEventListener(name,visible);window.addEventListener("pagehide",stop);window.addEventListener("offline",offlineRoster);window.addEventListener("online",visible);window.addEventListener("freeman-server-restored",visible);
Promise.resolve(window.FreemanSessionVault?.ready).then(visible,visible);
})();