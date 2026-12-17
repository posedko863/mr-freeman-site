(()=>{"use strict";
const by=id=>document.getElementById(id), endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-content", key="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
const sections={"about":"Обо мне","life":"Моя жизнь","gallery":"Фото","diary":"Дневник","vk-posts":"Посты ВК","music":"Музыка","irkutsk":"Иркутск","goals":"Цели","contact":"Контакты","site-stats":"Статистика","emblem-video":"Видеоэмблема"};
const el=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x;};
const btn=(text,fn)=>{const x=el("button",text);x.type="button";x.className="secondary";x.onclick=fn;return x;};
window.makeFreemanEditor=({getToken,authLost})=>{
 const fields=by("editor-fields"),status=by("editor-status"),actions=by("editor-actions"),get=by("editor-fetch"),save=by("editor-save"),publish=by("editor-publish"),rollback=by("editor-rollback");
 let state=null,working=false,dirty=false,generation=0;
 const draft=()=>state.draft;
 function buttons(){
  get.disabled=working;save.disabled=working||!state||!dirty;
  publish.disabled=working||!state||(!dirty&&!state.unpublished);
  rollback.disabled=working||!state?.can_rollback;
  for(const field of fields.querySelectorAll("input,textarea,button"))field.disabled=working;
 }
 function mark(){dirty=true;status.textContent="Есть несохранённые изменения.";buttons();}
 function input(label,obj,key,{area=false,max=200,type="text"}={}){
  const l=el("label",label),x=el(area?"textarea":"input");if(!area)x.type=type;x.maxLength=max;x.value=obj[key]??"";
  x.oninput=()=>{obj[key]=x.value;mark();};l.append(x);return l;
 }
 function check(label,obj,key){const l=el("label"),x=el("input");x.type="checkbox";x.checked=obj[key]===true;x.onchange=()=>{obj[key]=x.checked;mark();};l.append(x,document.createTextNode(label));return l;}
 function group(name,open=false){const d=el("details");d.open=open;d.append(el("summary",name));fields.append(d);return d;}
 function box(parent,label){const f=el("fieldset");if(label)f.append(el("legend",label));parent.append(f);return f;}
 function redraw(){
  fields.replaceChildren();if(!state)return;
  const d=draft(),main=group("Главная и обо мне",true);
  main.append(input("Название сайта",d,"title",{max:100}),input("Подзаголовок",d,"tagline",{max:240}),input("Обо мне",d,"about",{area:true,max:3500}),input("Мои цели",d,"goals",{area:true,max:3500}));
  const c=group("Контакты и музыка");
  c.append(input("Ссылка на ВКонтакте",d,"vk",{type:"url",max:600}),input("Ссылка на TikTok",d,"tiktok",{type:"url",max:600}),input("Ссылка на плейлист ВК",d,"vkPlaylistUrl",{type:"url",max:600}),input("Название трека",d,"trackTitle",{max:100}),input("Подпись к треку",d,"trackNote",{max:240}));
  const visible=group("Разделы сайта");Object.entries(sections).forEach(([k,v])=>visible.append(check("Показывать: "+v,d.sections,k)));
  const interest=group("Моя жизнь");
  const ir=el("div");interest.append(ir);
  const renderInterests=()=>{
   ir.replaceChildren();
   d.interests.forEach((i,n)=>{const b=box(ir,"Карточка "+(n+1));b.append(input("Заголовок",i,"title",{max:120}),input("Текст",i,"text",{area:true,max:600}),btn("Убрать карточку",()=>{d.interests.splice(n,1);renderInterests();mark();}));});
   if(d.interests.length<9)ir.append(btn("Добавить карточку",()=>{d.interests.push({title:"",text:""});renderInterests();mark();}));
  };renderInterests();
  const diary=group("Дневник"),diaryRows=el("div");diary.append(diaryRows);
  function renderDiary(selectId){
   diaryRows.replaceChildren();
   for(const [n,row] of d.diary.entries()){
    const node=el("details");node.open=row.comment_id===selectId;node.append(el("summary",row.title||"Новая запись"));diaryRows.append(node);
    node.append(check("Показывать на сайте",row,"visible"),input("Заголовок",row,"title",{max:160}),input("Дата (ДД.ММ.ГГГГ)",row,"date",{max:10}),input("Текст записи",row,"text",{area:true,max:6000}),input("Слово или фраза для выделения",row,"highlight",{max:70}));
    if(n>0)node.append(btn("Поднять выше",()=>{[d.diary[n-1],d.diary[n]]=[d.diary[n],d.diary[n-1]];renderDiary(row.comment_id);mark();}));
    if(n+1<d.diary.length)node.append(btn("Опустить ниже",()=>{[d.diary[n+1],d.diary[n]]=[d.diary[n],d.diary[n+1]];renderDiary(row.comment_id);mark();}));
    const pending=(state.schedule||[]).find(x=>x.entry===row.comment_id);
    const clock=el("input");clock.type="datetime-local";clock.step="60";
    function wallStamp(date){
     const pad=n=>String(n).padStart(2,"0");
     return date.getFullYear()+"-"+pad(date.getMonth()+1)+"-"+pad(date.getDate())+"T"+pad(date.getHours())+":"+pad(date.getMinutes());
    }
    const scheduled=pending?.status==="queued";
    if(scheduled)clock.value=wallStamp(new Date(pending.publish_at));
    const whenLabel=el("label","Дата и время публикации (как на твоём устройстве)");whenLabel.append(clock);
    node.append(whenLabel);
    if(scheduled)node.append(el("p","Запланировано: "+new Date(pending.publish_at).toLocaleString("ru-RU",{dateStyle:"short",timeStyle:"short"})+". Выйдет версия записи на момент планирования."));
    else if(pending?.status==="published")node.append(el("p","Данная запись уже выходила по расписанию."));
    const scheduleButton=btn(scheduled?"Изменить расписание":"Запланировать",()=>{
      const when=new Date(clock.value);
      if(!clock.value||!Number.isFinite(when.getTime())||when.getTime()<=Date.now()){
       status.textContent="Выбери будущие дату и время.";clock.focus();return;
      }
      if(wallStamp(when)!==clock.value){status.textContent="В этом часовом поясе такого времени нет. Выбери другое.";clock.focus();return;}
      if(confirm("Опубликовать только эту версию записи "+when.toLocaleString("ru-RU")+"?"))void write("schedule",{entry:row.comment_id,publish_at:when.toISOString()});
    });
    node.append(scheduleButton);
    if(scheduled)node.append(btn("Отменить расписание",()=>{if(confirm("Отменить запланированную публикацию этой записи?"))void write("unschedule",{entry:row.comment_id});}));
    const remove=btn("Убрать запись",()=>{
     if(confirm("Убрать запись из черновика? Она исчезнет с сайта после публикации изменений. Комментарии не удаляются.")){
      d.diary.splice(n,1);renderDiary();mark();
     }
    });remove.className="danger";node.append(remove);
   }
   if(d.diary.length<60)diaryRows.append(btn("Новая запись",()=>{
    let id;do{id="diary-"+(10000000+(crypto.getRandomValues(new Uint32Array(1))[0]%85000000));}while(d.diary.some(x=>x.comment_id===id));
    const date=new Intl.DateTimeFormat("ru-RU",{day:"2-digit",month:"2-digit",year:"numeric"}).format(new Date());
    d.diary.push({comment_id:id,title:"",date,text:"",highlight:"",visible:true});renderDiary(id);mark();
   }));
  }renderDiary();
  const gallery=group("Галерея: подписи и порядок"),photos=el("div");gallery.append(photos);
  function renderPhotos(){
   photos.replaceChildren();
   d.gallery.forEach((p,n)=>{
    const row=box(photos,"Фото №"+p.id);
    const img=el("img");img.src="assets/thumbs/"+String(p.id).padStart(2,"0")+".webp";img.alt="Фото №"+p.id;img.loading="lazy";img.width=84;img.height=84;
    row.append(img,check("Показывать на сайте",p,"visible"),input("Подпись",p,"caption",{max:250}));
    if(n>0)row.append(btn("Выше",()=>{[d.gallery[n-1],d.gallery[n]]=[d.gallery[n],d.gallery[n-1]];renderPhotos();mark();}));
    if(n+1<d.gallery.length)row.append(btn("Ниже",()=>{[d.gallery[n+1],d.gallery[n]]=[d.gallery[n],d.gallery[n+1]];renderPhotos();mark();}));
   });
  }renderPhotos();
  actions.hidden=false;buttons();
 }
 async function api(action, payload){
  const auth=getToken(),opts={headers:{apikey:key,"x-moderator-key":auth},credentials:"omit",cache:"no-store"};
  if(payload){opts.method="POST";opts.headers["Content-Type"]="application/json";opts.body=JSON.stringify(payload);}
  const r=await fetch(endpoint+"?action="+encodeURIComponent(action),opts);
  const j=await r.json();if(!r.ok){const e=new Error(j.error||"network");e.status=r.status;e.field=j.field;throw e;}return j;
 }
 async function load(force=false){
  if(!getToken()||working||(!force&&state))return;
  if(force&&dirty&&!confirm("Отбросить несохранённые изменения в этой вкладке?"))return;
  working=true;buttons();status.textContent="Загрузка…";const id=++generation;
  try{const response=await api("editor");if(id!==generation||!getToken())return;state=response;dirty=false;redraw();status.textContent=state.unpublished?"Есть сохранённый черновик, он ещё не опубликован.":"Показана текущая версия сайта.";}
  catch(e){if(id!==generation)return;if(e.status===401)authLost();else status.textContent="Не удалось загрузить редактор. Попробуй ещё раз.";}
  finally{if(id===generation){working=false;buttons();}}
 }
 async function write(action, extra={}){
  if(!getToken()||!state||working)return;
  if(action==="publish"&&!confirm("Опубликовать изменения для всех посетителей?"))return;
  if(action==="rollback"&&!confirm("Вернуть предыдущую публичную версию? Черновик останется."))return;
  working=true;buttons();status.textContent="Сохраняю…";const id=++generation;
  try{
   const result=await api(action,{version:state.version,content:action==="rollback"||action==="unschedule"?undefined:draft(),...extra});if(id!==generation||!getToken())return;
   if((action==="rollback"||action==="unschedule")&&dirty){state.version=result.version;state.revision=result.revision;state.can_rollback=result.can_rollback;state.unpublished=result.unpublished;state.schedule=result.schedule;}
   else{state=result;dirty=false;}
   if(action==="schedule"||action==="unschedule"){redraw();const all=fields.querySelectorAll("summary");for(const summary of all)if(summary.textContent==="Дневник")summary.parentElement.open=true;}
   const msg={draft:"Черновик сохранён. Сайт не изменился.",publish:"Изменения опубликованы. Запланированные записи выйдут отдельно в своё время.",rollback:"Предыдущая публичная версия возвращена.",schedule:"Запись запланирована. До выбранного времени она не опубликуется.",unschedule:"Расписание отменено."};
   status.textContent=msg[action];
  }catch(e){
   if(id!==generation)return;
   if(e.status===401)authLost();
   else if(e.status===409)status.textContent="Версия изменилась в другой вкладке. Скопируй свои правки и загрузи редактор заново.";
   else if(e.status===400)status.textContent=e.field==="link"?"Проверь ссылки: нужен HTTPS и адрес ВК или TikTok в соответствующем поле.":e.field==="date"?"Проверь дату записи: ДД.ММ.ГГГГ.":e.field==="schedule"?"Выбери дату и время в будущем, не дальше чем на год.":"Заполни заголовки и тексты новых карточек и записей.";
   else status.textContent="Сохранить не удалось. Правки остались в редакторе.";
  }finally{if(id===generation){working=false;buttons();}}
 }
 get.onclick=()=>load(true);save.onclick=()=>write("draft");publish.onclick=()=>write("publish");rollback.onclick=()=>write("rollback");
 window.addEventListener("beforeunload",event=>{if(dirty){event.preventDefault();event.returnValue="";}});
 return {open:()=>load(),clear:()=>{generation++;state=null;dirty=false;working=false;fields.replaceChildren();actions.hidden=true;status.textContent="";buttons();}};
};
})();