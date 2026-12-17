(()=>{
"use strict";
const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-owner-archive";
const apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
const kinds={baseline:"Первая сохранённая копия",draft:"Сохранён черновик",published:"Опубликована версия",settings:"Сохранены настройки или расписание"};
const date=new Intl.DateTimeFormat("ru-RU",{dateStyle:"medium",timeStyle:"short"});
const github="https://github.com/posedko863/mr-freeman-site";
const idOk=id=>/^[1-9][0-9]{0,17}$/.test(id||"");
function node(tag,value){const e=document.createElement(tag);if(value)e.textContent=value;return e;}
function displayDate(v){const d=new Date(v);return v&&!Number.isNaN(d.valueOf())?date.format(d):"";}
window.makeFreemanOwnerArchive=({getToken,authLost})=>{
 const box=document.getElementById("owner-archive");if(!box)return null;
 const dom=id=>document.getElementById(id);
 const rows=dom("archive-rows"),releases=dom("archive-releases"),more=dom("archive-more"),refresh=dom("archive-refresh"),status=dom("archive-status"),codeStatus=dom("archive-code-status");
 let gen=0,next=null,pending=false,urls=new Set();
 function clear(){
  gen++;next=null;pending=false;rows.replaceChildren();releases.replaceChildren();status.textContent="";codeStatus.textContent="";more.hidden=true;more.disabled=false;refresh.disabled=false;
  for(const url of urls)URL.revokeObjectURL(url);urls.clear();
 }
 async function api(token,params){
  const r=await (window.freemanServerFetch||fetch)(endpoint+"?"+new URLSearchParams(params),{method:"GET",headers:{apikey,"x-moderator-key":token},
     credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});
  if(!r.ok)throw Object.assign(Error("request"),{status:r.status});
  return r.json();
 }
 const live=(run,token)=>run===gen&&token===getToken()&&!box.hidden;
 function failed(e,run,token,message,target=status){
  if(!live(run,token))return;
  if(e.status===401)authLost();else target.textContent=message;
 }
 function buildRow(v){
  if(!idOk(v.id)||!Object.hasOwn(kinds,v.kind))return null;
  const row=node("li"),label=node("strong",kinds[v.kind]),when=node("span"," "+displayDate(v.saved_at));
  const version=node("p","Сохранение №"+v.editor_version+" · публикация №"+v.published_revision);
  const get=node("button","Скачать копию");get.className="secondary";get.type="button";
  const link=node("a","Открыть скачивание");link.hidden=true;
  get.onclick=async()=>{
   const token=getToken(),run=gen;if(!live(run,token)||!token||get.disabled)return;
   get.disabled=true;status.textContent="Готовлю копию…";
   try{
    const {snapshot}=await api(token,{action:"export",id:v.id});
    if(!live(run,token))return;
    if(snapshot?.format!=="mr-freeman-content-backup-v1"||!snapshot.content)throw Error("format");
    if(link.href&&urls.has(link.href)){URL.revokeObjectURL(link.href);urls.delete(link.href);}
    const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)+"\n"],{type:"application/json"}));urls.add(url);
    link.href=url;link.download="mr-freeman-version-"+v.id+".json";link.hidden=false;link.click();
    status.textContent="Копия готова. Если скачивание не началось, нажми ссылку рядом.";
   }catch(e){failed(e,run,token,"Не удалось скачать копию.");}
   finally{get.disabled=false;}
  };
  row.append(label,when,version,get," ",link);return row;
 }
 async function load(append=false){
  const token=getToken(),run=gen;if(!token||box.hidden||pending||(append&&!next))return;
  pending=true;more.disabled=true;refresh.disabled=true;status.textContent="Загружаю сохранения…";
  try{
   const data=await api(token,{action:"list",...(append?{before:next}:{})});
   if(!live(run,token))return;
   if(!Array.isArray(data.rows))throw Error("format");
   const added=data.rows.map(buildRow).filter(Boolean);
   if(append)rows.append(...added);else rows.replaceChildren(...added);
   next=idOk(data.next)?data.next:null;more.hidden=!next;
   status.textContent=rows.childElementCount?"":"Здесь появятся сохранения и публикации.";
  }catch(e){failed(e,run,token,"Не удалось загрузить историю сохранений.");}
  finally{if(live(run,token)){pending=false;more.disabled=false;refresh.disabled=false;}}
 }
 async function loadReleases(){
  const token=getToken(),run=gen;if(!token||box.hidden)return;
  codeStatus.textContent="Загружаю версии кода…";
  try{
   const data=await api(token,{action:"versions"});
   if(!live(run,token))return;
   if(!Array.isArray(data.versions))throw Error("format");
   const items=data.versions.filter(v=>/^[a-f0-9]{40}$/.test(v.sha||"")).map(v=>{
    const row=node("li"),a=node("a",String(v.message||"Версия "+v.sha.slice(0,7)));a.href=github+"/commit/"+v.sha;
    const zip=node("a","ZIP исходников");zip.href=github+"/archive/"+v.sha+".zip";
    row.append(a," · "+(displayDate(v.date)||v.sha.slice(0,7))+" · ",zip);return row;
   });
   releases.replaceChildren(...items);
   codeStatus.textContent=data.fallback?"Показаны сохранённые версии. Полная история открывается на GitHub.":"Последние изменения основной ветки.";
  }catch(e){failed(e,run,token,"Список временно недоступен. Полная история открывается на GitHub.",codeStatus);}
 }
 function open(){
  clear();void load();
  if(dom("archive-code").open)void loadReleases();
 }
 more.onclick=()=>void load(true);refresh.onclick=open;
 dom("archive-code").addEventListener("toggle",()=>{if(dom("archive-code").open&&!releases.childElementCount)void loadReleases();});
 return {open,clear};
};
})();
