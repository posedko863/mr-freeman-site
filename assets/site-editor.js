(()=>{"use strict";
const by=id=>document.getElementById(id), endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-content", key="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
const videoApi="https://verbdiztsyltevzshobd.supabase.co/functions/v1/post-video";
const videoId=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const photoApi="https://verbdiztsyltevzshobd.supabase.co/functions/v1/gallery-media";
const mediaId=id=>typeof id==="string"&&/^photo-[0-9a-f-]{36}$/.test(id);
async function photoData(file){
 if(!file.size||file.size>24*1024*1024||!(["image/jpeg","image/png","image/webp"].includes(file.type)||(!file.type&&/\.(jpe?g|png|webp)$/i.test(file.name))))throw Error("type");
 const url=URL.createObjectURL(file);
 try {
  const img=new Image();img.src=url;
  await new Promise((ok,fail)=>{if(img.complete&&img.naturalWidth)ok();else{img.onload=ok;img.onerror=fail;}});
  if(!img.naturalWidth||img.naturalWidth*img.naturalHeight>50000000)throw Error("size");
  function encode(cap,bytes){
   const canvas=document.createElement("canvas");
   const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw Error("size");
   for(let attempt=0;attempt<7;attempt++){
    const scale=Math.min(1,cap/Math.max(img.naturalWidth,img.naturalHeight));
    canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    ctx.fillStyle="#ffffff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
    const raw=canvas.toDataURL("image/jpeg",Math.max(.48,.86-.06*attempt));
    if(raw.startsWith("data:image/jpeg;base64,")&&raw.length<Math.floor(bytes/3)*4+23)return raw.split(",")[1];
    if(attempt>=2)cap=Math.max(180,Math.floor(cap*.8));
   }
   throw Error("size");
  }
  return {jpeg:encode(1600,750000),thumb:encode(420,100000)};
 }finally{URL.revokeObjectURL(url);}
}
const sections={"about":"Обо мне","life":"Моя жизнь","gallery":"Фото","diary":"Дневник","vk-posts":"Посты","music":"Музыка","irkutsk":"Иркутск","goals":"Цели","contact":"Контакты","site-stats":"Статистика"};
const el=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x;};
const btn=(text,fn)=>{const x=el("button",text);x.type="button";x.className="secondary";x.onclick=fn;return x;};
window.makeFreemanEditor=({getToken,authLost})=>{
 const fields=by("editor-fields"),status=by("editor-status"),actions=by("editor-actions"),get=by("editor-fetch"),save=by("editor-save"),publish=by("editor-publish"),rollback=by("editor-rollback");
 let state=null,working=false,dirty=false,generation=0,wantPosts=false;
 const previews=new Map();
 const restorePanel=by("restore-panel"), restoreFile=by("restore-file"), restoreVersion=by("restore-version"), restorePreview=by("restore-preview"), restoreApply=by("restore-apply"), restoreStatus=by("restore-status");
 let restoreRun=0,restoreBusy=false,restorePlan=null;
 function restoreWorking(on){restoreBusy=on;restoreApply.disabled=on;restorePreview.disabled=on;restoreFile.disabled=on;restoreVersion.disabled=on;}
 function clearRestore(clear=false){
  restoreRun++;restorePlan=null;restoreApply.hidden=true;restoreWorking(false);restoreStatus.textContent="";
  if(clear){restorePanel.open=false;restoreFile.value="";}
 }
 restoreFile.onchange=restoreVersion.onchange=()=>clearRestore();
 function selectedMedia(content){return [...new Set((content?.gallery||[]).map(x=>x.id).filter(mediaId))];}
 async function mediaRequest(id,action,body){
  const h={apikey:key,"x-moderator-key":getToken()},o={headers:h,credentials:"omit",cache:"no-store"};
  if(body){o.method="POST";h["Content-Type"]="application/json";o.body=JSON.stringify(body);}
  const res=await (window.freemanServerFetch||fetch)(photoApi+"?"+new URLSearchParams({action,id:id.slice(6)}),o);
  const data=await res.json();
  if(!res.ok)throw Object.assign(Error(data.error||"image"),{status:res.status});
  return data;
 }
 restorePreview.onclick=async()=>{
  if(!getToken()||!state||working||restoreBusy)return;
  if(dirty){restoreStatus.textContent="Сначала сохрани текущие правки как черновик.";return;}
  const file=restoreFile.files?.[0];if(!file){restoreStatus.textContent="Выбери файл резервной копии.";return;}
  restoreWorking(true);restoreApply.hidden=true;restorePlan=null;const run=++restoreRun,version=state.version;
  restoreStatus.textContent="Читаю и проверяю файл…";
  try{
   const {snapshot,media}=await window.freemanArchive.read(file);
   const content=snapshot?.content?.[restoreVersion.value];
   if(snapshot?.format!=="mr-freeman-content-backup-v1"||snapshot?.site!=="https://posedko863.github.io/mr-freeman-site/"||!content||!Array.isArray(content.gallery)||!Array.isArray(content.diary))throw Error("format");
   if(run!==restoreRun||!getToken())return;
   const summary=await api("restore-preview",{version,content});
   if(run!==restoreRun||!getToken())return;
   const includes=selectedMedia(content).filter(id=>media.has(id)).length;
   restorePlan={content,media,version};restoreApply.hidden=false;
   restoreStatus.textContent="В черновике будет записей: "+summary.posts+" (добавится "+summary.addedPosts+", уйдёт "+summary.removedPosts+"). Фото в галерее: "+summary.photos+" (добавится "+summary.addedPhotos+", уйдёт "+summary.removedPhotos+"). Файлов загруженных фото в архиве: "+includes+". Ручных постов: "+(summary.manualPosts||0)+". Рабочий сайт пока не изменится.";
  }catch(e){
   if(run!==restoreRun)return;
   if(e.status===401)authLost();
   else restoreStatus.textContent=e.status===409?"Черновик изменился. Загрузи редактор заново.":e.message==="unsupported"?"Распакуй старый ZIP и выбери snapshot.json.":"Файл не прошёл проверку. Выбери копию этого сайта.";
  }finally{if(run===restoreRun)restoreWorking(false);}
 };
 restoreApply.onclick=async()=>{
  if(!getToken()||!restorePlan||working||restoreBusy)return;
  if(dirty||state.version!==restorePlan.version){restoreStatus.textContent="Черновик изменился. Сохрани правки и проверь копию заново.";restoreApply.hidden=true;return;}
  if(!confirm("Заменить черновик выбранной копией? Сайт, комментарии и расписание сейчас не изменятся."))return;
  const plan=restorePlan,run=++restoreRun;restoreWorking(true);working=true;buttons();restoreStatus.textContent="Восстанавливаю черновик…";
  try{
   const required=selectedMedia(plan.content).filter(id=>plan.media.has(id));let done=0;
   for(const id of required){
    if(run!==restoreRun||!getToken())return;
    restoreStatus.textContent="Проверяю фото: "+(++done)+" из "+required.length+"…";await mediaRequest(id,"restore",plan.media.get(id));
   }
   if(run!==restoreRun||!getToken())return;
   const saved=await api("restore-draft",{version:plan.version,content:plan.content});
   if(run!==restoreRun||!getToken())return;
   state=saved;dirty=false;redraw();restorePlan=null;restoreApply.hidden=true;status.textContent="Черновик восстановлен.";
   restoreStatus.textContent="Черновик восстановлен. Чтобы изменения увидели посетители, нажми «Опубликовать».";
  }catch(e){
   if(run!==restoreRun)return;
   if(e.status===401)authLost();
   else restoreStatus.textContent=e.status===409?"Черновик изменился или не хватило места для фото. Рабочий сайт не изменился.":e.field==="gallery"?"В копии не хватает файлов. Выбери ZIP с фото; черновик не заменён.":"Восстановление не удалось. Рабочий сайт не изменился.";
  }finally{if(run===restoreRun){working=false;restoreWorking(false);buttons();}}
 };
 const backupPanel=by("backup-panel"),backupDate=by("backup-date"),backupPrepare=by("backup-prepare"),backupStatus=by("backup-status"),backupDownload=by("backup-download");
 let backupURL="",backupSeq=0,backupReady=false,backupBusy=false;
 function forgetDownload(){
  if(backupURL)URL.revokeObjectURL(backupURL);
  backupURL="";backupDownload.removeAttribute("href");backupDownload.hidden=true;
 }
 async function loadBackup(action,date){
  const q=new URLSearchParams({action});if(date)q.set("date",date);
  const res=await (window.freemanServerFetch||fetch)(endpoint+"?"+q.toString(),{headers:{apikey:key,"x-moderator-key":getToken()},cache:"no-store",credentials:"omit"});
  if(!res.ok){const e=Error("Backup unavailable");e.status=res.status;throw e;}return res.json();
 }
 async function backupChoices(){
  if(!getToken()||backupReady)return;
  const run=backupSeq;
  try{
   const {copies}=await loadBackup("backup-list");
   if(run!==backupSeq||!getToken())return;
   const current=backupDate.value;
   for(const opt of Array.from(backupDate.options).slice(1))opt.remove();
   for(const item of copies){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(item.date||""))continue;
    const opt=el("option",item.date.split("-").reverse().join("."));opt.value=item.date;backupDate.append(opt);
   }
   if(current)backupDate.value=current;
   backupReady=true;
  }catch(e){if(run!==backupSeq)return;if(e.status===401)authLost();else backupStatus.textContent="Список сохранённых копий недоступен. Можно подготовить свежую.";}
 }
 backupPanel.addEventListener("toggle",()=>{if(backupPanel.open)void backupChoices();else{forgetDownload();backupStatus.textContent="";}});
 backupDate.onchange=()=>{forgetDownload();backupStatus.textContent="";};
 backupPrepare.onclick=async ()=>{
  if(!getToken()||backupBusy)return;
  forgetDownload();backupBusy=true;backupPrepare.disabled=true;backupStatus.textContent="Готовлю файл…";
  const run=++backupSeq,date=backupDate.value;backupDate.disabled=true;
  try{
   const {snapshot}=await loadBackup("backup-export",date);
   if(run!==backupSeq||!getToken()||!backupPanel.open)return;
   if(snapshot?.format!=="mr-freeman-content-backup-v1"||!snapshot.content||!Array.isArray(snapshot.comments))throw Error("Format");
   const text=JSON.stringify(snapshot,null,2)+"\n";
   const withPhotos=by("backup-photos").checked;
   let blob;
   if(withPhotos){
    const ids=[...new Set(["published","draft","previous"].flatMap(k=>selectedMedia(snapshot.content[k])))];
    const parts=[["snapshot.json",text],["README.txt","Архив сайта. Не передавайте его другим: он содержит черновики и может содержать скрытые комментарии. В папке media сохранены загруженные фото. Оригинальные 12 файлов остаются на GitHub."]];
    for(const [i,id] of ids.entries()){
     if(run!==backupSeq||!getToken()||!backupPanel.open)return;
     backupStatus.textContent="Добавляю фото "+(i+1)+" из "+ids.length+"…";
     const asset=await mediaRequest(id,"archive");
     if(asset.id!==id||typeof asset.jpeg!=="string"||typeof asset.thumb!=="string")throw Error("missing");
     parts.push(["media/"+id+".json",JSON.stringify(asset)]);
    }
    blob=window.freemanArchive.pack(parts);
   }else blob=new Blob([text],{type:"application/json"});
   const filename="mr-freeman-backup-"+(date||String(snapshot.created_at||"").slice(0,10)||"current")+(withPhotos?".zip":".json");
   backupURL=URL.createObjectURL(blob);backupDownload.href=backupURL;backupDownload.download=filename;backupDownload.hidden=false;
   backupStatus.textContent="Копия готова. Нажми «Скачать файл» и сохрани её в надёжном месте.";
  }catch(e){if(run!==backupSeq)return;if(e.status===401)authLost();else backupStatus.textContent=e.status===404?"Эта копия уже недоступна. Выбери свежую.":"Не удалось подготовить файл. Попробуй ещё раз.";}
  finally{if(run===backupSeq){backupBusy=false;backupPrepare.disabled=false;backupDate.disabled=false;}}
 };
 function clearBackup(){
  backupSeq++;backupReady=false;backupBusy=false;
  backupPanel.open=false;forgetDownload();backupStatus.textContent="";
  backupDate.value="";backupPrepare.disabled=false;backupDate.disabled=false;
  for(const opt of Array.from(backupDate.options).slice(1))opt.remove();
 }
 const draft=()=>{const d=state.draft;if(typeof d?.title==="string"&&/^(?:Жизнь от\s+)?Mr\.\s*Freeman$/i.test(d.title.trim()))d.title="ZORIVANT";return d;};
 function buttons(){
  get.disabled=working;const photoPick=fields.querySelector('input[type="file"]');if(photoPick)photoPick.disabled=working;save.disabled=working||!state||!dirty;
  publish.disabled=working||!state||(!dirty&&!state.unpublished);
  rollback.disabled=working||!state?.can_rollback;
  for(const field of fields.querySelectorAll("input,textarea,button"))field.disabled=working;
  if(!working)for(const upload of fields.querySelectorAll('[data-post-video-upload]'))upload.disabled=!upload.closest('details')?.querySelector('[data-post-video-picker]')?.files?.length;
 }
 function mark(){dirty=true;status.textContent="Есть несохранённые изменения.";buttons();}
 function input(label,obj,key,{area=false,max=200,type="text"}={}){
  const l=el("label",label),x=el(area?"textarea":"input");if(!area)x.type=type;x.maxLength=max;x.value=obj[key]??"";
  x.oninput=()=>{obj[key]=x.value;mark();};l.append(x);return l;
 }
 function check(label,obj,key){const l=el("label"),x=el("input");x.type="checkbox";x.checked=obj[key]===true;x.onchange=()=>{obj[key]=x.checked;mark();};l.append(x,document.createTextNode(label));return l;}
 function group(name,open=false){const d=el("details");d.open=open;d.append(el("summary",name));fields.append(d);return d;}
 function box(parent,label){const f=el("fieldset");if(label)f.append(el("legend",label));parent.append(f);return f;}
 function showPosts(){
  const posts=by("editor-posts");
  if(posts){wantPosts=false;posts.open=true;posts.scrollIntoView({block:"start"});}
 }
 by("tab-posts").onclick=()=>{if(!getToken())return;wantPosts=true;by("tab-content").click();showPosts();};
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
  const postEditor=group("Посты на сайте"),postList=el("div");postEditor.id="editor-posts";
  postEditor.append(el("p","Эти посты публикуются только на сайте. Видеофайлы хранятся отдельно и не входят в скачиваемую резервную копию."),postList);
  if(!Array.isArray(d.posts))d.posts=[];
  function renderPosts(openId){
   postList.replaceChildren();
   for(const [n,post] of d.posts.entries()){
    const row=el("details");row.open=post.id===openId;row.append(el("summary",post.title||"Новый пост"));postList.append(row);
    row.append(check("Показывать на сайте после публикации",post,"visible"),
      input("Заголовок поста",post,"title",{max:160}),input("Дата (ДД.ММ.ГГГГ)",post,"date",{max:10}),
      input("Текст поста",post,"text",{area:true,max:4000}),input("Ссылка HTTPS (необязательно)",post,"link",{type:"url",max:600}));
    const videoNote=el("p",post.video?"Видео прикреплено. Изменения вступят в силу после публикации.":"Видео необязательно. MP4 до 20 МБ, лучше H.264.");
    videoNote.setAttribute("role","status");
    const videoPicker=el("input");videoPicker.type="file";videoPicker.accept="video/mp4,.mp4";videoPicker.dataset.postVideoPicker="";
    const videoLabel=el("label","Выбрать видео с телефона");videoLabel.append(videoPicker);
    const sendVideo=btn(post.video?"Заменить видео":"Прикрепить видео",()=>void uploadVideo());sendVideo.dataset.postVideoUpload="";sendVideo.disabled=true;
    videoPicker.onchange=()=>{sendVideo.disabled=!videoPicker.files?.length||working;};
    async function uploadVideo(){
     const file=videoPicker.files?.[0],token=getToken();
     if(!file||!token||working)return;
     if(!/\.mp4$/i.test(file.name)){videoNote.textContent="Выбери файл с расширением .mp4.";return;}
     if(file.size>20*1024*1024||!file.size){videoNote.textContent="Нужен непустой MP4 до 20 МБ.";return;}
     const run=generation;working=true;buttons();sendVideo.disabled=true;videoPicker.disabled=true;
     videoNote.textContent="Загружаю видео… Не закрывай админку.";
     try{
      const res=await (window.freemanServerFetch||fetch)(videoApi,{method:"POST",headers:{apikey:key,"x-moderator-key":token,"Content-Type":"video/mp4"},credentials:"omit",body:file,signal:AbortSignal.timeout(110000)});
      const body=await res.json().catch(()=>({}));
      if(!res.ok)throw Object.assign(Error(),{status:res.status});
      if(!videoId.test(body.id||""))throw Error();
      if(run!==generation||!getToken()||!d.posts.includes(post))return;
      post.video=body.id;renderPosts(post.id);mark();
     }catch(e){
      if(run===generation)videoNote.textContent=e.status===413?"Видео больше 20 МБ.":e.status===415?"Файл не похож на MP4 с видео. Попробуй экспортировать его как MP4 (H.264).":e.status===409?"Хранилище видео достигло лимита.":e.status===401?"Сессия закончилась. Войди в админку снова.":"Не удалось загрузить видео. Можно попробовать ещё раз.";
     }finally{if(run===generation){working=false;buttons();videoPicker.disabled=false;sendVideo.disabled=!videoPicker.files?.length;}}
    }
    row.append(videoLabel,sendVideo,videoNote);
    if(post.video)row.append(btn("Убрать видео из поста",()=>{if(working)return;delete post.video;renderPosts(post.id);mark();}));
    if(n>0)row.append(btn("Поднять выше",()=>{[d.posts[n-1],d.posts[n]]=[d.posts[n],d.posts[n-1]];renderPosts(post.id);mark();}));
    if(n+1<d.posts.length)row.append(btn("Опустить ниже",()=>{[d.posts[n+1],d.posts[n]]=[d.posts[n],d.posts[n+1]];renderPosts(post.id);mark();}));
    const remove=btn("Убрать пост",()=>{if(confirm("Убрать пост из черновика? На сайте он исчезнет только после публикации изменений.")){d.posts.splice(n,1);renderPosts();mark();}});
    remove.className="danger";row.append(remove);
   }
   if(d.posts.length<50)postList.append(btn("Добавить пост",()=>{
    const id="post-"+crypto.randomUUID();
    const date=new Intl.DateTimeFormat("ru-RU",{day:"2-digit",month:"2-digit",year:"numeric"}).format(new Date());
    d.posts.unshift({id,date,title:"",text:"",link:"",visible:true});renderPosts(id);mark();
   }));
  }renderPosts();
  const gallery=group("Галерея: фото, подписи и порядок"),photos=el("div");
  const launchStatus=el("p");launchStatus.setAttribute("role","status");
  const picker=el("input");picker.type="file";picker.accept="image/jpeg,image/png,image/webp";
  const pickLabel=el("label","Выбрать фото с телефона");pickLabel.append(picker);
  const upload=btn("Добавить фото в черновик",()=>void sendPhoto());upload.disabled=true;
  const note=el("p","JPG, PNG или WebP, до 24 МБ. Фото уменьшается для сайта. Оригинал остаётся на телефоне.");
  gallery.append(pickLabel,upload,note,launchStatus,photos);
  picker.onchange=()=>{upload.disabled=!picker.files?.length||working;launchStatus.textContent="";};
  async function sendPhoto(){
   const file=picker.files?.[0];
   if(!file||working||!getToken())return;
   if(d.gallery.length>=48){launchStatus.textContent="В галерее уже 48 фотографий.";return;}
   const run=generation;working=true;buttons();upload.disabled=true;launchStatus.textContent="Обрабатываю фото…";
   try{
    const data=await photoData(file);if(run!==generation||!getToken())return;
    launchStatus.textContent="Загружаю фото…";
    const res=await (window.freemanServerFetch||fetch)(photoApi+"?action=upload",{method:"POST",headers:{apikey:key,"x-moderator-key":getToken(),"Content-Type":"application/json"},credentials:"omit",body:JSON.stringify(data)});
    const body=await res.json();
    if(!res.ok)throw Object.assign(Error(body.error||"network"),{status:res.status});
    if(run!==generation||!getToken())return;
    if(!mediaId(body.id))throw Error("response");
    const local=URL.createObjectURL(new Blob([Uint8Array.from(atob(data.thumb),c=>c.charCodeAt(0))],{type:"image/jpeg"}));previews.set(body.id,local);
    d.gallery.push({id:body.id,caption:"",visible:true});
    picker.value="";renderPhotos();mark();launchStatus.textContent="Фото добавлено. Сохрани черновик или опубликуй изменения.";
   }catch(e){
    if(run!==generation)return;
    if(e.status===401)authLost();
    else launchStatus.textContent=e.message==="type"||e.message==="size"||e.status===400?"Не удалось обработать фото. Выбери JPG, PNG или WebP до 24 МБ.":e.status===429?"Загружено слишком много фото подряд. Попробуй через несколько минут.":e.status===409?"Хранилище фото заполнено.":"Загрузка не удалась. Попробуй ещё раз.";
   }finally{
    if(run===generation){working=false;buttons();upload.disabled=!picker.files?.length;}
   }
  }
  async function preview(id,img){
   if(previews.has(id)){img.src=previews.get(id);return;}
   const run=generation;
   try{
    const res=await (window.freemanServerFetch||fetch)(photoApi+"?action=preview&id="+encodeURIComponent(id.slice(6)),{headers:{apikey:key,"x-moderator-key":getToken()},credentials:"omit",cache:"no-store"});
    if(!res.ok)return;const blob=await res.blob();
    if(run!==generation||!getToken())return;
    if(!previews.has(id))previews.set(id,URL.createObjectURL(blob));
    if(img.isConnected)img.src=previews.get(id);
   }catch{}
  }
  function showPreviews(){
   if(!gallery.open||!getToken())return;
   for(const img of photos.querySelectorAll("img[data-private-photo]:not([src])"))void preview(img.dataset.privatePhoto,img);
  }
  gallery.addEventListener("toggle",showPreviews);
  function renderPhotos(){
   photos.replaceChildren();
   d.gallery.forEach((p,n)=>{
    const added=mediaId(p.id), row=box(photos,added?"Загруженное фото":"Фото №"+p.id);
    const img=el("img");img.alt=added?"Загруженное фото":"Фото №"+p.id;img.loading="lazy";img.width=84;img.height=84;img.className="admin-gallery-thumb";
    if(added)img.dataset.privatePhoto=p.id;else img.src="assets/thumbs/"+String(p.id).padStart(2,"0")+".webp";
    row.append(img,check("Показывать на сайте",p,"visible"),input("Подпись",p,"caption",{max:250}));
    if(n>0)row.append(btn("Выше",()=>{[d.gallery[n-1],d.gallery[n]]=[d.gallery[n],d.gallery[n-1]];renderPhotos();mark();}));
    if(n+1<d.gallery.length)row.append(btn("Ниже",()=>{[d.gallery[n+1],d.gallery[n]]=[d.gallery[n],d.gallery[n+1]];renderPhotos();mark();}));
    if(added){
     const remove=btn("Убрать фото",()=>{if(confirm("Убрать это фото из галереи после публикации изменений?")){d.gallery.splice(n,1);renderPhotos();mark();}});
     remove.className="danger";row.append(remove);
    }
   });
   showPreviews();
  }renderPhotos();
  actions.hidden=false;buttons();if(wantPosts)showPosts();
 }
 async function api(action, payload){
  const auth=getToken(),opts={headers:{apikey:key,"x-moderator-key":auth},credentials:"omit",cache:"no-store"};
  if(payload){opts.method="POST";opts.headers["Content-Type"]="application/json";opts.body=JSON.stringify(payload);}
  const r=await (window.freemanServerFetch||fetch)(endpoint+"?action="+encodeURIComponent(action),opts);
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
   else{state={...result,draft:draft()};dirty=false;}
   if(action==="schedule"||action==="unschedule"){redraw();const all=fields.querySelectorAll("summary");for(const summary of all)if(summary.textContent==="Дневник")summary.parentElement.open=true;}
   const msg={draft:"Черновик сохранён. Сайт не изменился.",publish:"Изменения опубликованы. Запланированные записи выйдут отдельно в своё время.",rollback:"Предыдущая публичная версия возвращена.",schedule:"Запись запланирована. До выбранного времени она не опубликуется.",unschedule:"Расписание отменено."};
   status.textContent=msg[action];
  }catch(e){
   if(id!==generation)return;
   if(e.status===401)authLost();
   else if(e.status===409)status.textContent="Версия изменилась в другой вкладке. Скопируй свои правки и загрузи редактор заново.";
   else if(e.status===400)status.textContent=e.field==="post_video"?"Файл видео не найден. Прикрепи видео заново или убери его из поста.":e.field==="post_link"?"Укажи ссылку на пост, которая начинается с https://, или оставь поле пустым.":e.field==="link"?"Проверь ссылки: нужен HTTPS и адрес ВК или TikTok в соответствующем поле.":e.field==="gallery"?"Не удалось найти добавленное фото. Загрузи его заново.":e.field==="date"?"Проверь дату записи: ДД.ММ.ГГГГ.":e.field==="schedule"?"Выбери дату и время в будущем, не дальше чем на год.":"Заполни заголовки и тексты новых карточек и записей.";
   else status.textContent="Сохранить не удалось. Правки остались в редакторе.";
  }finally{if(id===generation){working=false;buttons();}}
 }
 get.onclick=()=>load(true);save.onclick=()=>write("draft");publish.onclick=()=>write("publish");rollback.onclick=()=>write("rollback");
 window.addEventListener("beforeunload",event=>{if(dirty){event.preventDefault();event.returnValue="";}});
 return {open:()=>load(),clear:()=>{generation++;wantPosts=false;clearBackup();clearRestore(true);state=null;dirty=false;working=false;for(const path of previews.values())URL.revokeObjectURL(path);previews.clear();fields.replaceChildren();actions.hidden=true;status.textContent="";buttons();}};
};
})();
