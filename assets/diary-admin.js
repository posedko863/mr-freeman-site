(async()=>{"use strict";
await window.FreemanSessionVault?.ready;
const requested=new URL(location.href);
const requestedMode=requested.searchParams.get("mode");
if(requestedMode==="helper")return;
function hasStoredSession(storage,key){
 try{return /^[a-f0-9]{64}$/.test(window[storage].getItem(key)||"");}catch{return false;}
}
// A reader/administrator already signed in uses the same team session, never the owner's.
if(!requestedMode&&!requested.searchParams.has("logout")&&!hasStoredSession("sessionStorage","freeman-owner-admin-window-v1")&&
 (hasStoredSession("sessionStorage","freeman-team-session-v1")||hasStoredSession("localStorage","freeman-team-session-v1"))){
 document.getElementById("owner-workspace").hidden=true;
 requested.searchParams.set("mode","helper");
 location.replace(requested.href);return;
}
const by=id=>document.getElementById(id);
const form=by("login-form"), loginName=by("login-name"), pass=by("password"), code=by("setup-code"), loginStatus=by("login-status"), select=by("entries"), list=by("rows"), result=by("result"), more=by("more");
const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/diary-moderation";
const key="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
let loginStep="login",token="",generation=0,next=null,recoveryEpoch=0;
const ownerAdminSession="freeman-owner-admin-window-v1";
const vault=window.FreemanSessionVault;
const rememberOwner=document.createElement("input");rememberOwner.type="checkbox";rememberOwner.checked=vault?.ownerRemember()??false;
if(vault){const l=document.createElement("label");l.className="owner-remember";l.append(rememberOwner," Запомнить вход в этом браузере");form.insertBefore(l,by("login-button"));rememberOwner.addEventListener("change",()=>vault.setOwnerRemember(rememberOwner.checked));}
const confirmPass=by("reset-confirm");
const passwordTools=window.FreemanPasswords?.mount(by("login-button"),pass,confirmPass);
const editor=window.makeFreemanEditor({getToken:()=>token,authLost:()=>lock("Сеанс закончился. Войди снова.")});
const team=window.makeFreemanTeamOwner?.({getToken:()=>token,authLost:message=>lock(message||"Сеанс закончился. Войди снова.")});
const archive=window.makeFreemanOwnerArchive?.({getToken:()=>token,authLost:()=>lock("Сеанс закончился. Войди снова.")});
function showTab(tab){
 if(!token)return;
 if(tab!=="archive"&&location.hash==="#archive"){
  const u=new URL(location.href);u.hash="";history.replaceState(history.state,"",u.href);
 }
 const arch=by("owner-archive");if(arch)arch.hidden=tab!=="archive";
 by("site-editor").hidden=tab!=="content";by("moderation").hidden=tab!=="comments";
 const panel=by("owner-team");if(panel)panel.hidden=tab!=="team";
 for(const key of ["content","comments","team","archive"])by("tab-"+key)?.setAttribute("aria-pressed",String(tab===key));
 if(tab==="content")void editor.open();else if(tab==="team")team?.open();else if(tab==="archive")archive?.open();else if(select.value)void load();
 if(tab!=="archive")archive?.clear();
 if(tab!=="team")team?.clear();
}
by("tab-content").onclick=()=>showTab("content");by("tab-comments").onclick=()=>showTab("comments");
if(by("tab-team"))by("tab-team").onclick=()=>showTab("team");
if(by("tab-archive"))by("tab-archive").onclick=()=>{
 const u=new URL(location.href);u.hash="archive";history.replaceState(history.state,"",u.href);showTab("archive");
};
const eld=(tag,value)=>{const el=document.createElement(tag);if(value)el.textContent=value;return el;};
async function api(params={}, method="GET", data){
 const headers={apikey:key}; if(token)headers["x-moderator-key"]=token;
 const options={method,headers,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(18000)};
 if(data){headers["Content-Type"]="application/json";options.body=JSON.stringify(data);}
 const res=await (window.freemanServerFetch||fetch)(endpoint+"?"+new URLSearchParams(params),options);
 if(!res.ok){const e=new Error("Request failed");e.status=res.status;if(res.status===409||res.status===422)e.code=(await res.json().catch(()=>null))?.error;throw e;}
 return res.json();
}
const verification=makeVerification(mode=>api({action:"challenge",mode}),loginStep);
form.insertBefore(verification.area,by("login-button"));
function loginMode(mode){
 loginStep=mode;const setup=mode==="setup",reset=mode==="reset";
 by("login-title").textContent=setup?"Первый вход":reset?"Восстановление пароля":"Вход";
 by("setup-label").hidden=!(setup||reset);by("setup-label-text").textContent=reset?"Код восстановления":"Одноразовый ключ";by("setup-help").hidden=!(setup||reset);
 by("setup-help").textContent=reset?"Введи сохранённый код и задай новый пароль не короче 16 символов.":"Придумай пароль не короче 16 символов. Ключ используется один раз.";
 by("password-label").textContent=(setup||reset)?"Новый пароль":"Пароль";
 pass.minLength=setup||reset?16:12;confirmPass.minLength=16;
 passwordTools?.set(setup||reset?"new":"off");
 by("reset-confirm-label").hidden=!reset;confirmPass.required=reset;confirmPass.value="";
 code.required=setup||reset;code.value="";pass.value="";pass.autocomplete=setup||reset?"new-password":"current-password";
 by("login-button").textContent=setup?"Задать пароль и войти":reset?"Сохранить новый пароль":"Войти";
 by("setup-mode").hidden=reset;by("reset-mode").hidden=setup;
 by("setup-mode").textContent=setup?"Назад ко входу":"Первый вход";by("reset-mode").textContent=reset?"Назад ко входу":"Забыл пароль";
 loginStatus.textContent="";void verification.load(mode);
}
by("setup-mode").onclick=()=>loginMode(loginStep==="setup"?"login":"setup");
by("reset-mode").onclick=()=>loginMode(loginStep==="reset"?"login":"reset");
for(const [id,mode] of [["setup-mode","setup"],["reset-mode","reset"]]){
 const prepare=()=>verification.prefetch(loginStep===mode?"login":mode);
 by(id).addEventListener("pointerdown",prepare);
 by(id).addEventListener("focus",prepare);
}
function closeRecovery(){
 recoveryEpoch++;by("recovery-panel").hidden=true;by("recovery-password").value="";by("recovery-value").value="";
 by("recovery-result").hidden=true;by("recovery-copy").hidden=true;by("recovery-status").textContent="";by("recovery-generate").disabled=false;
}
by("recovery-open").onclick=()=>{if(token){by("recovery-panel").hidden=false;by("recovery-password").focus();}};
by("recovery-close").onclick=closeRecovery;
by("recovery-form").addEventListener("submit",async event=>{
 event.preventDefault();const b=by("recovery-generate");if(!token||b.disabled)return;
 const password=by("recovery-password"),out=by("recovery-value"),status=by("recovery-status");
 if(!confirm("Создать новый код восстановления? Предыдущий код больше не подойдёт."))return;
 b.disabled=true;status.textContent="Создаю код…";const run=++recoveryEpoch;
 try{
  const {recovery}=await api({action:"recovery"},"POST",{password:password.value});
  if(run!==recoveryEpoch||!token)return;
  if(!/^[a-f0-9]{64}$/.test(recovery))throw Error("Invalid response");
  out.value=recovery;by("recovery-result").hidden=false;by("recovery-copy").hidden=false;
  status.textContent="Сохрани код сейчас. После закрытия я не покажу его снова.";
 }catch(e){
  if(run!==recoveryEpoch)return;
  if(e.status===401)lock("Сеанс закончился. Войди снова.");
  else status.textContent=e.status===403?"Пароль не подошёл. После нескольких попыток подожди 5 минут.":"Код не удалось создать. Попробуй ещё раз.";
 }finally{if(run===recoveryEpoch){password.value="";b.disabled=false;}}
});
by("recovery-copy").onclick=async()=>{
 const out=by("recovery-value");if(!out.value)return;
 try{await navigator.clipboard.writeText(out.value);by("recovery-status").textContent="Код скопирован. Сохрани его в надёжном месте.";}
 catch{out.focus();out.select();by("recovery-status").textContent="Код выделен. Скопируй его через меню телефона.";}
};
function lock(message,session=token){
 if(session)void vault?.clear("owner",session);
 try{sessionStorage.removeItem(ownerAdminSession);sessionStorage.removeItem("freeman-owner-comment-session-v1");}catch{}
 token="";generation++;list.replaceChildren();select.replaceChildren();next=null;more.hidden=true;
 editor.clear();team?.clear();archive?.clear();if(by("owner-archive"))by("owner-archive").hidden=true;if(by("owner-team"))by("owner-team").hidden=true;by("site-editor").hidden=true;by("admin-tabs").hidden=true;by("moderation").hidden=true;by("login").hidden=false;closeRecovery();loginMode("login");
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
let boundOwner="";
function bindOwnerDevice(session){
 if(!session||boundOwner===session)return;
 const device=window.freemanDeviceProof?.();if(!device)return;
 boundOwner=session;
 void api({action:"bind-device"},"POST",{device}).catch(()=>{if(boundOwner===session)boundOwner="";});
}
async function showOwner(current,newLogin=false){
 if(!/^[a-f0-9]{64}$/.test(current||""))throw Object.assign(Error("unauthorized"),{status:401});
 token=current;
 const {entries}=await api();if(token!==current)return;
 if(!Array.isArray(entries))throw Error("Invalid response");
 let titles=new Map();
 try{const r=await (window.freemanServerFetch||fetch)("content.json",{cache:"no-store",signal:AbortSignal.timeout(4000)});if(r.ok){const d=await r.json();titles=new Map((d.diary||[]).map(x=>[x.comment_id,x.title]));}}catch{}
 if(token!==current)return;
 select.replaceChildren(...entries.map(entry=>{const opt=eld("option",titles.get(entry)||"Запись №"+entry.slice(6));opt.value=entry;return opt;}));
 try{sessionStorage.setItem(ownerAdminSession,current);}catch{}
 if(vault){await vault.remember("owner",current,rememberOwner.checked);if(token!==current)return;}
 bindOwnerDevice(current);
 let prior="";try{prior=sessionStorage.getItem("freeman-owner-comment-session-v1")||"";}catch{}
 if(newLogin||!/^[a-f0-9]{64}$/.test(prior))void startOwnerCommentSession(current).catch(()=>{});
 by("login").hidden=true;by("admin-tabs").hidden=false;showTab(location.hash==="#archive"?"archive":"content");
 verification.reset();
}
form.addEventListener("submit",async e=>{
 e.preventDefault();const button=by("login-button");if(button.disabled)return;
 const upgrading=loginStep==="login"&&passwordTools?.mode==="upgrade";
 const newValue=upgrading?passwordTools.next.value:pass.value;
 if((upgrading||loginStep!=="login")&&window.FreemanPasswords&&!window.FreemanPasswords.strong(newValue,loginName.value.trim())){
  loginStatus.textContent=window.FreemanPasswords.hint;return;
 }
 if(upgrading&&newValue!==passwordTools.repeat.value){loginStatus.textContent="Новые пароли не совпадают.";return;}
 if(loginStep==="reset"&&pass.value!==confirmPass.value){loginStatus.textContent="Пароли не совпадают.";confirmPass.focus();return;}
 const proof=verification.answer();
 if(!proof){loginStatus.textContent="Введи код с картинки перед входом.";if(!verification.has())void verification.load();else verification.focus();return;}
 button.disabled=true;loginStatus.textContent="Проверяю…";
 verification.consume();
 const mode=loginStep, input={login:loginName.value,password:pass.value,verification:proof};
 const device=window.freemanDeviceProof?.();if(device)input.device=device;
 let keepPassword=false;
 if(upgrading){input.newPassword=newValue;input.confirmPassword=passwordTools.repeat.value;}
 if(mode!=="login")input.code=code.value;
 try{
  const auth=await api({action:mode},"POST",input);
  if(mode==="reset"&&auth.reset){loginMode("login");loginStatus.textContent="Пароль изменён. Войди с новым паролем и создай новый код.";return;}
  await showOwner(auth.token,true);passwordTools?.set("off");
 }catch(err){
  keepPassword=err.status===422||(err.status===409&&err.code==="password_upgrade");
  token="";
  if(err.status===409&&err.code==="password_upgrade"){
   if(passwordTools?.mode!=="upgrade")passwordTools?.set("upgrade");
   loginStatus.textContent="Старый пароль слишком простой. Задай новый и повтори вход с цифрами с новой картинки.";
  }else if(err.status===422&&err.code==="weak_password")loginStatus.textContent=window.FreemanPasswords?.hint||"Новый пароль слишком простой.";
  else if(err.status===429)loginStatus.textContent="Слишком много попыток. Подожди до 5 минут и повтори вход.";
  else loginStatus.textContent=err.status===409&&err.code==="session_active"?"Админ-сеанс уже открыт. Выйди из него на первом устройстве или дождись его окончания.":keepPassword?"Ответ не подошёл или время истекло. Введи цифры с новой картинки.":err.status===401?(mode==="reset"?"Код восстановления неверный или уже использован.":mode==="setup"?"Ключ неверный, уже использован или истёк.":"Не удалось войти. Проверь логин и пароль; после нескольких попыток подожди 5 минут."):err.status===400?"Проверь логин и пароль. Пароль должен содержать от 12 до 128 символов.":"Сервис входа не ответил. Попробуй ещё раз.";
 }finally{if(!keepPassword){pass.value="";code.value="";confirmPass.value="";}button.disabled=false;if(token)verification.reset();else void verification.load(loginStep);}
});
let ownerCommentJob=null;
function startOwnerCommentSession(current){
 if(ownerCommentJob?.current===current)return ownerCommentJob.promise;
 const promise=(async()=>{
  const data=await api({action:"comment-session"},"POST",{});
  if(token!==current)return false;
  if(!/^[0-9a-f]{64}$/.test(data.token||""))throw Error();
  sessionStorage.setItem("freeman-owner-comment-session-v1",data.token);
  return true;
 })().finally(()=>{if(ownerCommentJob?.promise===promise)ownerCommentJob=null;});
 ownerCommentJob={current,promise};return promise;
}
const commentEntry=by("owner-comment-entry");
if(commentEntry)commentEntry.onclick=async()=>{
 if(!token||commentEntry.disabled)return;
 const status=by("owner-comment-status"),now=token;commentEntry.disabled=true;
 status.textContent="Открываю комментарии…";
 try{
  if(await startOwnerCommentSession(now))location.assign("./#diary");
 }catch(e){
  if(token!==now)return;
  if(e.status===401)lock("Сеанс закончился. Войди снова.");
  else status.textContent="Не удалось открыть комментарии владельца. Попробуй ещё раз.";
 }finally{commentEntry.disabled=false;}
};
by("logout").onclick=async()=>{
 const b=by("logout"),prev=token;if(!prev||b.disabled)return;b.disabled=true;
 try{await window.freemanPushLogout?.("owner",token);await api({action:"logout"},"POST");if(token===prev)lock("Ты вышел.");}
 catch(e){if(token===prev){if(e.status===401)lock("Сеанс уже завершён.");else alert("Не удалось завершить сеанс. Проверь подключение и нажми «Выйти» ещё раз.");}}
 finally{b.disabled=false;}
};

const captchaImages=new WeakMap();
function showCaptcha(prompt,input,data){
 const old=captchaImages.get(prompt);if(old){URL.revokeObjectURL(old);captchaImages.delete(prompt);}
 const image=typeof data.picture==="string"&&data.picture.length<=90000&&/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(data.picture);
 prompt.textContent=data.question;
 input.maxLength=image?4:2;input.pattern=image?"[0-9]{4}":"[0-9]{1,2}";
 if(image){
  const bytes=Uint8Array.from(atob(data.picture),b=>b.charCodeAt(0));
  const url=URL.createObjectURL(new Blob([bytes],{type:"image/png"}));captchaImages.set(prompt,url);
  const img=document.createElement("img");img.className="verification-picture";img.width=212;img.height=82;
  img.alt="Проверочный код из четырёх цифр";img.src=url;prompt.append(img);
 }
 return image;
}

function makeVerification(getChallenge,initialScope){
 const area=document.createElement("div"), label=document.createElement("label"), prompt=document.createElement("span");
 const input=document.createElement("input"), refresh=document.createElement("button");
 const message=document.createElement("p");message.setAttribute("role","status");
 input.type="text";input.inputMode="numeric";input.autocomplete="off";input.maxLength=2;input.required=true;input.pattern="[0-9]{1,2}";input.disabled=true;
 area.hidden=true;prompt.textContent="Проверка: введи код с картинки";
 refresh.type="button";refresh.className="secondary";refresh.textContent="Другая картинка";
 label.append(prompt,input);area.append(label,refresh,message);
 let active=initialScope, shown=null, renderEpoch=0, liveEpoch=0;
 const ready=new Map(),pending=new Map();
 function get(scope,force=false){
  const last=ready.get(scope);
  if(!force&&last&&Date.now()<last.until)return Promise.resolve(last);
  if(pending.has(scope))return pending.get(scope);
  ready.delete(scope);const epoch=liveEpoch,start=Date.now();
  const p=Promise.resolve().then(()=>getChallenge(scope)).then(v=>{
   if(!/^[a-f0-9]{48}$/.test(v?.nonce||"")||typeof v.question!=="string")throw Error("Invalid verification");
   const state={nonce:v.nonce,question:v.question,picture:v.picture,until:start+255000};
   if(liveEpoch===epoch)ready.set(scope,state);return state;
  }).finally(()=>{if(pending.get(scope)===p)pending.delete(scope);});
  pending.set(scope,p);return p;
 }
 async function load(scope=active,force=false){
  if(!force&&!area.hidden&&scope===active&&refresh.disabled)return;
  area.hidden=false;
  const last=ready.get(scope);
  if(!force&&scope===active&&shown&&last===shown&&Date.now()<shown.until)return;
  const run=++renderEpoch;active=scope;shown=null;input.value="";input.disabled=true;refresh.disabled=true;
  message.textContent="Загружаю проверку…";
  try{
   const v=await get(scope,force);if(run!==renderEpoch)return;
   shown=v;showCaptcha(prompt,input,v);input.disabled=false;message.textContent="";
  }catch{if(run===renderEpoch)message.textContent="Проверка не загрузилась. Нажми «Другая картинка».";}
  finally{if(run===renderEpoch)refresh.disabled=false;}
 }
 refresh.onclick=()=>void load(active,true);
 return {area,load,prefetch(scope=active){void get(scope).catch(()=>{});},
  answer(){return shown&&Date.now()<shown.until&&(input.maxLength===4?/^[0-9]{4}$/:/^[0-9]{1,2}$/).test(input.value.trim())?{nonce:shown.nonce,answer:input.value.trim()}:null;},
  has(){return Boolean(shown&&Date.now()<shown.until);},focus(){if(!input.disabled)input.focus();},
  consume(){ready.delete(active);shown=null;},
  reset(){renderEpoch++;liveEpoch++;ready.clear();pending.clear();shown=null;input.value="";input.disabled=true;refresh.disabled=false;message.textContent="";area.hidden=true;}
 };
}
// Startup restores this browser’s encrypted remembered session before checking the server.
let previousOwner="";try{previousOwner=sessionStorage.getItem(ownerAdminSession)||"";}catch{}
function getPublicLogout(){
 const url=new URL(location.href), nonce=url.searchParams.get("logout");
 if(!/^[0-9a-f-]{36}$/.test(nonce||""))return null;
 try{
  const key="freeman-owner-logout-intent-v1",intent=JSON.parse(sessionStorage.getItem(key)||"null");
  if(intent?.nonce!==nonce || !Number.isFinite(intent.at)||intent.at>Date.now()||Date.now()-intent.at>60000)return null;
  sessionStorage.removeItem(key);
  url.searchParams.delete("logout");history.replaceState(null,"",url);
  const target=new URL("./",location.href),v=url.searchParams.get("v");
  if(/^\d+$/.test(v||""))target.searchParams.set("v",v);
  if(/^#[a-z][a-z0-9-]{0,50}$/i.test(intent.hash||""))target.hash=intent.hash;
  return target.href;
 }catch{return null;}
}
window.addEventListener("freeman-session-invalidated",event=>{if(event.detail?.mode==="owner"&&token)lock("Сеанс закончен в другой вкладке.",null);});
const publicLogout=getPublicLogout();
if(publicLogout&&/^[a-f0-9]{64}$/.test(previousOwner)){
 const login=by("login"),status=document.createElement("p");
 status.setAttribute("role","status");login.before(status);login.hidden=true;
 const finish=async()=>{
  status.textContent="Завершаю сеанс…";token=previousOwner;
  try{await window.freemanPushLogout?.("owner",token);const r=await api({action:"logout"},"POST");if(r.ok!==true)throw Error();}
  catch(e){
   if(e.status!==401){
    status.textContent="Не удалось выйти. ";
    const retry=document.createElement("button");retry.type="button";retry.textContent="Повторить выход";
    retry.onclick=()=>void finish();status.append(retry);return;
   }
  }
  try{
   sessionStorage.removeItem(ownerAdminSession);
   sessionStorage.removeItem("freeman-owner-comment-session-v1");
   sessionStorage.setItem("freeman-logout-notice-v1","1");
  }catch{}
  await vault?.clear("owner",previousOwner);
  location.replace(publicLogout);
 };
 void finish();
}else if(/^[a-f0-9]{64}$/.test(previousOwner)){
 const login=by("login"),button=by("login-button"),status=document.createElement("p");
 status.setAttribute("role","status");login.before(status);login.hidden=true;button.disabled=true;
 let restoring=false,recoveredDuringCheck=false,done=false,retryTimer=0,retries=0;
 const stillStored=()=>{try{return sessionStorage.getItem(ownerAdminSession)===previousOwner;}catch{return false;}};
 const cleanup=()=>{
  done=true;clearTimeout(retryTimer);
  window.removeEventListener("online",wake);
  window.removeEventListener("freeman-server-restored",wake);
  document.removeEventListener("visibilitychange",wake);
 };
 const restore=async()=>{
  if(done||restoring||!stillStored()||document.hidden)return;
  clearTimeout(retryTimer);restoring=true;
  status.textContent="Проверяю сохранённый вход…";
  try{
   await showOwner(previousOwner);
   if(token===previousOwner&&!by("admin-tabs").hidden){cleanup();status.remove();button.disabled=false;}
  }catch(e){
   token="";
   if(e.status===401){cleanup();status.remove();button.disabled=false;lock("Сеанс закончился. Войди снова.",previousOwner);}
   else{
    status.textContent="Сервер пока не ответил. Сохранённый вход не удалён. ";
    const retry=document.createElement("button");retry.type="button";retry.textContent="Повторить проверку";
    retry.onclick=()=>void restore();status.append(retry);
    const delay=recoveredDuringCheck?300:[2500,6000,15000][retries++];
    recoveredDuringCheck=false;
    if(delay)retryTimer=setTimeout(()=>void restore(),delay);
   }
  }finally{restoring=false;}
 };
 function wake(){if(done||!stillStored()||document.hidden)return;retries=0;if(restoring)recoveredDuringCheck=true;else void restore();}
 window.addEventListener("online",wake);
 window.addEventListener("freeman-server-restored",wake);
 document.addEventListener("visibilitychange",wake);
 void restore();
}else void verification.load();
})();
