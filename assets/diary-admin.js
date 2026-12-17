(()=>{"use strict";
const by=id=>document.getElementById(id);
const form=by("login-form"), loginName=by("login-name"), pass=by("password"), code=by("setup-code"), loginStatus=by("login-status"), select=by("entries"), list=by("rows"), result=by("result"), more=by("more");
const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/diary-moderation";
const key="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
let setup=false, token="", generation=0, next=null;
const editor=window.makeFreemanEditor({getToken:()=>token,authLost:()=>lock("Сеанс закончился. Войди снова.")});
function showTab(tab){by("site-editor").hidden=tab!=="content";by("moderation").hidden=tab!=="comments";by("tab-content").setAttribute("aria-pressed",String(tab==="content"));by("tab-comments").setAttribute("aria-pressed",String(tab==="comments"));if(tab==="content")void editor.open();else if(select.value)void load();}
by("tab-content").onclick=()=>showTab("content");by("tab-comments").onclick=()=>showTab("comments");
const eld=(tag,value)=>{const el=document.createElement(tag);if(value)el.textContent=value;return el;};
async function api(params={}, method="GET", data){
 const headers={apikey:key}; if(token)headers["x-moderator-key"]=token;
 const options={method,headers,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"};
 if(data){headers["Content-Type"]="application/json";options.body=JSON.stringify(data);}
 const res=await fetch(endpoint+"?"+new URLSearchParams(params),options);
 if(!res.ok){const e=new Error("Request failed");e.status=res.status;throw e;}
 return res.json();
}
const verification=makeVerification(()=>api({action:"challenge",mode:setup?"setup":"login"}));
form.insertBefore(verification.area,by("login-button"));
void verification.load();
function loginMode(on){
 setup=on;by("login-title").textContent=on?"Первый вход":"Вход";
 by("setup-label").hidden=!on;by("setup-help").hidden=!on;
 code.required=on;code.value="";pass.autocomplete=on?"new-password":"current-password";
 by("login-button").textContent=on?"Задать пароль и войти":"Войти";
 by("setup-mode").textContent=on?"Назад ко входу":"Первый вход";loginStatus.textContent="";void verification.load();
}
by("setup-mode").onclick=()=>loginMode(!setup);
function lock(message){
 token="";generation++;list.replaceChildren();select.replaceChildren();next=null;more.hidden=true;
 editor.clear();by("site-editor").hidden=true;by("admin-tabs").hidden=true;by("moderation").hidden=true;by("login").hidden=false;loginMode(false);
 loginStatus.textContent=message||"";
}
function showError(e){
 if(e.status===401)lock("Сеанс закончился. Войди снова.");
 else result.textContent="Не удалось выполнить действие. Попробуй ещё раз.";
}
function makeRow(row,entry){
 const li=eld("li");const name=eld("strong",row.nickname);
 const date=new Date(row.created_at);const ts=Number.isNaN(date.getTime())?"":new Intl.DateTimeFormat("ru-RU",{dateStyle:"short",timeStyle:"short"}).format(date);
 const meta=eld("p",(row.approved?"На сайте":"Скрыт")+(ts?" · "+ts:""));meta.className="meta";
 const body=eld("p",row.body);
 const actions=eld("div");actions.className="actions";
 const visibility=eld("button",row.approved?"Скрыть":"Показать");visibility.className="secondary";
 const remove=eld("button","Удалить");remove.className="danger";
 async function action(method, params={}){
  const current=select.value;visibility.disabled=true;remove.disabled=true;result.textContent="Сохраняю…";
  try{await api({entry,id:row.id,...params},method);if(token&&select.value===current){await load();result.textContent=method==="DELETE"?"Комментарий удалён.":params.show?"Комментарий снова виден.":"Комментарий скрыт.";}}
  catch(e){showError(e);}finally{visibility.disabled=false;remove.disabled=false;}
 }
 visibility.onclick=()=>action("PATCH",{show:!row.approved});
 remove.onclick=()=>{if(window.confirm("Удалить этот комментарий навсегда?"))void action("DELETE");};
 actions.append(visibility,remove);li.append(name,meta,body,actions);return li;
}
async function load(append=false){
 const entry=select.value;if(!entry)return;
 const g=++generation;const cursor=append?next:null;more.hidden=true;
 if(!append)list.replaceChildren();result.textContent="Загружаю…";
 try{
  const data=await api(cursor?{entry,before:cursor}:{entry});
  if(g!==generation||!token)return;
  list.append(...data.comments.map(r=>makeRow(r,entry)));
  next=data.next;more.hidden=!next;
  result.textContent=list.children.length?"":"У этой записи пока нет комментариев.";
 }catch(e){if(g===generation)showError(e);}
}
select.onchange=()=>load();more.onclick=()=>load(true);
form.addEventListener("submit",async e=>{
 e.preventDefault();const button=by("login-button");if(button.disabled)return;
 const proof=verification.answer();
 if(!proof){loginStatus.textContent="Ответь на короткий пример перед входом.";if(!verification.has())void verification.load();else verification.focus();return;}
 button.disabled=true;loginStatus.textContent="Проверяю…";
 const mode=setup?"setup":"login", input={login:loginName.value,password:pass.value,verification:proof};
 let keepPassword=false;
 if(setup)input.code=code.value;
 try{
  const auth=await api({action:mode},"POST",input);token=auth.token;
  const {entries}=await api();
  let titles=new Map();
  try{const r=await fetch("content.json",{cache:"no-store"});if(r.ok){const d=await r.json();titles=new Map((d.diary||[]).map(x=>[x.comment_id,x.title]));}}catch{}
  select.replaceChildren(...entries.map(entry=>{const opt=eld("option",titles.get(entry)||"Запись №"+entry.slice(6));opt.value=entry;return opt;}));
  by("login").hidden=true;by("admin-tabs").hidden=false;showTab("content");
 }catch(err){
  keepPassword=err.status===422;
  token="";loginStatus.textContent=keepPassword?"Ответ не подошёл или время истекло. Реши новый пример.":err.status===401?(setup?"Ключ неверный, уже использован или истёк.":"Не удалось войти. Проверь логин и пароль; после нескольких попыток подожди 5 минут."):err.status===400?"Проверь логин и пароль. Пароль должен содержать от 12 до 128 символов.":"Сервис входа не ответил. Попробуй ещё раз.";
 }finally{if(!keepPassword){pass.value="";code.value="";}button.disabled=false;if(token)verification.reset();else void verification.load();}
});
by("logout").onclick=()=>{const p=api({action:"logout"},"POST");lock("Ты вышел.");void p.catch(()=>{});};

function makeVerification(getChallenge){
 const area=document.createElement("div"), label=document.createElement("label"), prompt=document.createElement("span");
 const input=document.createElement("input"), refresh=document.createElement("button");
 const message=document.createElement("p");message.setAttribute("role","status");
 input.type="text";input.inputMode="numeric";input.autocomplete="off";input.maxLength=2;input.required=true;input.pattern="[0-9]{1,2}";input.disabled=true;
 prompt.textContent="Проверка: реши короткий пример";
 refresh.type="button";refresh.className="secondary";refresh.textContent="Другой пример";
 label.append(prompt,input);area.append(label,refresh,message);
 let nonce="", until=0, generation=0;
 async function load(){
  const run=++generation;nonce="";until=0;input.value="";input.disabled=true;refresh.disabled=true;
  message.textContent="Загружаю проверку…";
  try{
   const v=await getChallenge();
   if(run!==generation)return;
   if(!/^[a-f0-9]{48}$/.test(v.nonce||"")||typeof v.question!=="string")throw Error();
   nonce=v.nonce;until=Date.now()+255000;prompt.textContent=v.question;input.disabled=false;message.textContent="";
  }catch{if(run===generation)message.textContent="Проверка не загрузилась. Нажми «Другой пример».";}
  finally{if(run===generation)refresh.disabled=false;}
 }
 refresh.onclick=()=>void load();
 return {area,load,answer(){return nonce&&Date.now()<until&&/^[0-9]{1,2}$/.test(input.value.trim())?{nonce,answer:input.value.trim()}:null;},has(){return Boolean(nonce)&&Date.now()<until;},focus(){if(!input.disabled)input.focus();},reset(){generation++;nonce="";until=0;input.value="";input.disabled=true;refresh.disabled=false;message.textContent="";}};
}
})();