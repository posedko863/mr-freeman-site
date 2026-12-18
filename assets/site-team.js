(()=>{"use strict";
const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-team";
const apiKey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
const $=id=>document.getElementById(id);
const create=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
const button=(label,fn)=>{const b=create("button",label);b.type="button";b.className="secondary";b.onclick=fn;return b;};
const roles={pending:"Уровень 0 · Без доступа",draft:"Уровень 1 · Автор",moderation:"Модератор · только комментарии",draft_moderation:"Уровень 2 · Редактор",publish_moderation:"Уровень 3 · Администратор",senior:"Уровень 4 · Старший администратор",custom:"Индивидуальные права",blocked:"Заблокирован"};
const choices={draft:"Создавать и редактировать свои черновики",publish:"Публиковать свои посты",hide:"Скрывать комментарии",show:"Возвращать скрытые комментарии",delete_comment:"Удалять комментарии навсегда"};
const legacy={pending:[],blocked:[],draft:["draft"],moderation:["hide","show"],draft_moderation:["draft","hide","show"],publish_moderation:["draft","publish","hide","show"]};
function permissions(account,pending=false){
 const role=pending?account.pending_role:account.role,cfg=pending?account.pending_permissions:account.permissions;
 return Array.isArray(cfg)?cfg.filter(k=>Object.hasOwn(choices,k)):(legacy[role]||[]);
}
const adminNameRole=a=>["moderation","draft_moderation","publish_moderation","senior"].includes(a.role)||(a.role==="custom"&&permissions(a).some(r=>["publish","hide","show","delete_comment"].includes(r)));
const palette={red:"Красный",pink:"Розовый",orange:"Оранжевый",gold:"Золотой",green:"Зелёный",purple:"Фиолетовый"};
const colorKey=color=>Object.hasOwn(palette,color)?color:"red";
function applyNameStyle(el,active,color){
 el.classList.toggle("team-admin-name",active);
 el.classList.toggle("team-member-name",!active);
 el.dataset.adminColor=active?colorKey(color):"";
}
const seniorPermissions=Object.freeze(Object.keys(choices));
function roleKey(account,pending=false){
 const role=pending?account.pending_role:account.role;
 return role==="custom"&&seniorPermissions.every(p=>permissions(account,pending).includes(p))?"senior":role;
}
const delegationPresets=["draft","moderation","draft_moderation","publish_moderation"];
function seniorDelegationSection(session,isCurrent){
 const box=create("details");box.className="team-custom-rights senior-delegation";
 const body=create("div"),status=create("p"),reload=button("Обновить список",()=>void load());status.setAttribute("role","status");
 box.append(create("summary","Выдать права участнику"),create("p","Можно только добавить права ниже своего уровня и в пределах решения владельца. Новые права вступают в силу после подтверждения почты и повторного входа."),reload,status,body);
 let busy=false,first=true;
 const id=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
 const login=/^[a-z0-9][a-z0-9_]{2,23}$/;
 function setBusy(value){busy=value;reload.disabled=value;box.setAttribute("aria-busy",String(value));}
 async function load(success=""){
  if(busy||!isCurrent())return;
  setBusy(true);body.replaceChildren();status.textContent="Проверяем доступные назначения…";
  try{
   const data=await request("senior-delegation-options",{team:session});if(!isCurrent())return;
   const items=Array.isArray(data.accounts)?data.accounts:[];
   for(const a of items){
    if(!id.test(a?.id||"")||!login.test(a?.login||"")||typeof a.name!=="string"||!Array.isArray(a.options))continue;
    const options=delegationPresets.filter(role=>a.options.includes(role));if(!options.length)continue;
    const item=create("article"),heading=create("strong",a.name+" · @"+a.login);
    const caption=create("p",["Текущие права: "+(roles[a.role]||"Индивидуальные права"),a.pending_role?"Ожидают входа: "+(roles[a.pending_role]||"Индивидуальные права"):""].filter(Boolean).join(" · "));
    const label=create("label","Доступная роль"),select=create("select"),blank=create("option","Не выбрано");blank.value="";select.append(blank);
    for(const role of options){const opt=create("option",roles[role]);opt.value=role;select.append(opt);}
    label.append(select);item.className="panel";
    const grant=button("Выдать права",async()=>{
     const role=select.value;
     if(busy||!isCurrent()||!options.includes(role)||!confirm("Выдать @"+a.login+" права: "+roles[role]+"?"))return;
     grant.disabled=true;select.disabled=true;setBusy(true);status.textContent="Сохраняем назначение…";
     let saved=false,stale=false;
     try{
      const out=await request("senior-delegate-role",{team:session,data:{id:a.id,login:a.login,role,confirm:true}});
      if(!isCurrent())return;
      if(out?.ok!==true)throw Error("invalid");
      saved=true;
     }catch(e){
      if(!isCurrent())return;
      stale=e.status===409;
      status.textContent=e.status===403?"Нет доступа к назначению прав.":e.status===409?"Назначение изменилось или ограничено владельцем. Обновляем список.":"Не удалось подтвердить назначение. Обнови список перед повтором.";
     }finally{setBusy(false);if(isCurrent()){select.disabled=false;grant.disabled=!options.includes(select.value);}}
     if(isCurrent()&&(saved||stale))await load(saved?"Назначение сохранено. Новые права вступят в силу после подтверждения почты и повторного входа.":"Назначение не изменено.");
    });
    grant.disabled=true;select.addEventListener("change",()=>{grant.disabled=busy||!options.includes(select.value);});
    item.append(heading,caption,label,grant);body.append(item);
   }
   status.textContent=success||(!body.children.length?"Нет участников, которым сейчас можно добавить права.":"Выбери участника и доступную роль.");
  }catch(e){if(isCurrent())status.textContent=e.status===403?"Выдача прав доступна только администратору 4-го уровня.":"Не удалось загрузить список. Попробуй ещё раз.";}
  finally{setBusy(false);}
 }
 box.addEventListener("toggle",()=>{if(box.open&&first){first=false;void load();}});
 return box;
}
function roleLabel(account,pending=false){
 const role=roleKey(account,pending);
 return role==="custom"?("Индивидуальные права: "+permissions(account,pending).map(k=>choices[k]).join(", ")):(roles[role]||"Без доступа");
}
const timestamp=new Intl.DateTimeFormat("ru-RU",{dateStyle:"short",timeStyle:"short"});
const date=v=>{const d=new Date(v);return v&&Number.isFinite(d.getTime())?timestamp.format(d):"—";};
// A cached sign-in page can outlive an upgrade to the site verification form.
const sourceBuild=Number(new URL(document.currentScript?.src||location.href).searchParams.get("v"));
if(Number.isSafeInteger(sourceBuild)&&sourceBuild>0){
 let lastBuildCheck=0;
 async function checkSignInBuild(){
  if(document.hidden||Date.now()-lastBuildCheck<30000)return;
  const helper=new URLSearchParams(location.search).get("mode")==="helper";
  const form=helper?$("team-sign"):$("login")||$("team-sign");
  if(!form||form.closest("[hidden]")||$("fresh-sign-in"))return;
  lastBuildCheck=Date.now();
  try{
   const url=new URL("version.json",location.href);url.searchParams.set("check",String(lastBuildCheck));
   const response=await (window.freemanServerFetch||fetch)(url,{credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(5000)});
   if(!response.ok)return;
   const next=Number((await response.json()).build);if(!Number.isSafeInteger(next)||next<=sourceBuild||form.closest("[hidden]"))return;
   const rebuilt=new URL(location.href);rebuilt.searchParams.set("v",String(next));
   const msg=create("p"),link=create("a","Открыть свежую форму входа");
   msg.id="fresh-sign-in";msg.setAttribute("role","status");link.href=rebuilt.href;msg.append("Форма входа обновилась. ",link);form.before(msg);
  }catch{}
 }
 setTimeout(checkSignInBuild,1500);document.addEventListener("visibilitychange",checkSignInBuild);
}

async function request(action,opts={}){
 const q=new URLSearchParams({action,...opts.query}),h={apikey:apiKey};
 if(opts.team)h["x-team-token"]=opts.team;
 if(opts.owner)h["x-moderator-key"]=opts.owner;
 if(opts.data)h["Content-Type"]="application/json";
 const r=await (window.freemanServerFetch||fetch)(endpoint+"?"+q,{credentials:"omit",cache:"no-store",headers:h,method:opts.data?"POST":"GET",body:opts.data?JSON.stringify(opts.data):undefined,signal:AbortSignal.timeout(18000)});
 const j=await r.json();if(!r.ok)throw Object.assign(Error(j.error),{status:r.status});return j;
}
const emailStatusLabel=value=>({verified:"Подтверждена",added:"Добавлена, не подтверждена",none:"Нет почты"})[value]||"";
function statsSection({label,fetchStats,changeNetwork,showMine=true,showAccounts=false}){
 const box=create("details");box.className="team-stats";
 const state=create("p");state.setAttribute("role","status");const body=create("div");
 const refresh=button("Обновить статистику",()=>void load());
 box.append(create("summary",label),state,body,refresh);
 let busy=false,revision=0;
 function row(item,other=false){
  const card=create(other?"article":"div");if(other){card.className="team-stats-row";card.append(create("strong",item.name+" · @"+item.login));}
  const metrics=create("dl");
  const add=(key,value)=>{metrics.append(create("dt",key),create("dd",String(value)));};
  if(item.registered_at)add("Регистрация",date(item.registered_at));
  if(item.last_login_at)add("Последний вход",date(item.last_login_at));
  if(other&&emailStatusLabel(item.email_status))add("Почта",emailStatusLabel(item.email_status));
  add("Комментарии",item.comments??0);
  if(Number.isInteger(item.drafts))add("Черновики",item.drafts);
  if(Number.isInteger(item.published))add("Публикации",item.published);
  card.append(metrics);
  if(other&&changeNetwork){
   if(!item.network_available)card.append(create("p","Нет свежих данных о сети. Они появятся после нового входа."));
   else if(item.network_blocked)card.append(create("p","Сеть заблокирована до "+date(item.network_until)+"."));
   if(item.network_available&&(!item.network_blocked||item.can_unblock)){
    const op=item.network_blocked?"unblock":"block";
    const toggle=button(op==="block"?"Заблокировать сеть до часа":"Разблокировать сеть",async()=>{
     if(op==="block"&&!confirm("До часа закрыть вход, регистрацию и комментарии из сети последнего входа @"+item.login+"? Это может затронуть других людей в этой сети."))return;
     toggle.disabled=true;
     try{await changeNetwork(item.id,op);await load();state.textContent=op==="block"?"Сеть временно заблокирована.":"Блокировка снята.";}
     catch(e){const messages={no_network:"Нет свежих данных о сети.",already_blocked:"Сеть уже заблокирована.",same_network:"Нельзя заблокировать свою сеть.",network_blocked:"Действие недоступно из заблокированной сети.",limit:"Достигнут лимит временных блокировок.",denied:"Недостаточно прав для изменения блокировки."};state.textContent=messages[e.message]||"Не удалось изменить блокировку.";}
     finally{toggle.disabled=false;}
    });if(op==="block")toggle.classList.add("danger");card.append(toggle);
   }
  }
  return card;
 }
 async function load(){
  if(busy)return;const run=++revision;busy=true;refresh.disabled=true;state.textContent="Загружаю статистику…";
  try{
   const data=await fetchStats();
   if(!box.isConnected||run!==revision)return;
   body.replaceChildren();
   if(showMine&&data.mine){if(showAccounts)body.append(create("h3","Твой аккаунт"));body.append(row(data.mine));}
   if(showAccounts){
    const accounts=Array.isArray(data.accounts)?data.accounts:[];
    if(!accounts.length)body.append(create("p","В списке пока нет аккаунтов."));
    else for(const account of accounts)body.append(row(account,true));
   }
   state.textContent="";
  }catch(e){if(box.isConnected&&run===revision)state.textContent=e.status===403?"Эта статистика доступна только владельцу и старшему администратору.":"Не удалось загрузить статистику. Попробуй ещё раз.";}
  finally{if(run===revision){busy=false;refresh.disabled=false;}}
 }
 box.resetStats=()=>{revision++;busy=false;refresh.disabled=false;box.open=false;body.replaceChildren();state.textContent="";};
 box.addEventListener("toggle",()=>{if(box.open)void load();});return box;
}

const commandEndpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-live";
const commandRights={mute:"Мут и снятие своего мута",hide:"Скрытие на время",ban:"Бан и снятие своего бана",remove:"Удаление"};
function inheritedCommands(account){
 const level=account.level,site=permissions(account);
 if(level==="4")return Object.keys(commandRights);
 if(level==="3")return ["mute","hide"];
 if(level==="2"||level==="М")return ["mute"];
 if(level==="И"){
  const hidden=site.includes("hide"),removed=site.includes("delete_comment");
  return hidden&&removed?["mute","hide"]:hidden||removed?["mute"]:[];
 }
 return [];
}
function ownerCommandSettings(account,token,isCurrent,authLost,scope="chat"){
 const box=create("details"),body=create("div"),status=create("p");
 box.className="team-custom-rights owner-command-settings";
 status.setAttribute("role","status");
 const handle=account.login,isDiscussion=scope==="discussion",column=isDiscussion?"discussion_rights":"chat_rights";
 const operation=isDiscussion?"discussion-rights":"chat-rights";
 if(!/^[a-z0-9][a-z0-9_]{2,23}$/.test(handle||"")||handle==="mrfreeman"||account.role==="blocked")return null;
 const url=commandEndpoint+"?"+new URLSearchParams({scope:"profile",handle});
 let busy=false,loaded=false;
 async function call(next){
  const write=next!==undefined;
  const headers={apikey:apiKey,"x-moderator-key":token};
  if(write)headers["Content-Type"]="application/json";
  const response=await (window.freemanServerFetch||fetch)(url,{method:write?"POST":"GET",headers,
   body:write?JSON.stringify({operation,rights:next}):undefined,credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});
  if(response.status===401){if(isCurrent())authLost();return null;}
  if(!response.ok)throw Error("permissions");
  const {account:row}=await response.json();
  if(row?.login!==handle||row.id!==account.id||(row[column]!==null&&!Array.isArray(row[column])))throw Error("profile");
  return row;
 }
 const reload=button("Обновить команды",()=>void load());
 box.append(create("summary",isDiscussion?"Команды под записями":"Команды общего чата"),
  create("p","По умолчанию команды зависят от действующего уровня. Индивидуальный выбор здесь не меняет роль, другой раздел или защиту решений владельца."),reload,status,body);
 function setBusy(value){busy=value;reload.disabled=value;box.setAttribute("aria-busy",String(value));}
 function render(row){
  body.replaceChildren();
  if(row.role==="blocked"){body.append(create("p","Аккаунт заблокирован."));return;}
  const inherited=row[column]===null,active=inherited?inheritedCommands(row):row[column];
  body.append(create("p",inherited?"Режим: по уровню.":row[column].length?"Режим: вручную.":"Режим: все команды отключены."));
  const fields=create("fieldset");fields.append(create("legend","Разрешить команды для @"+handle));
  const inputs=[];
  for(const [key,title] of Object.entries(commandRights)){
   if(key==="ban"&&row.level!=="4")continue;
   const input=create("input"),label=create("label",title);
   input.type="checkbox";input.checked=active.includes(key);label.className="team-right-label";label.prepend(input);fields.append(label);inputs.push([key,input]);
  }
  const save=button("Сохранить команды",()=>void write(inputs.filter(([,input])=>input.checked).map(([key])=>key)));
  const restore=button("Вернуть права по уровню",()=>void write(null));restore.hidden=inherited;
  if(row.level!=="4")body.append(create("p","Бан работает только на действующем 4-м уровне."));
  async function write(next){
   if(busy||!box.open||!box.isConnected||!isCurrent())return;
   const prompt=next===null?"Вернуть права по уровню для @"+handle+"?":next.length?"Сохранить выбранные команды для @"+handle+"?":"Отключить все команды модерации для @"+handle+"?";
   if(!window.confirm(prompt))return;
   setBusy(true);fields.disabled=save.disabled=restore.disabled=true;status.textContent="Сохраняю…";
   try{
    const updated=await call(next);
    if(!isCurrent()||!box.isConnected||!updated)return;
    render(updated);status.textContent="Команды для @"+handle+" сохранены.";
   }catch{if(isCurrent()&&box.isConnected)status.textContent="Не удалось сохранить команды. Проверь текущие права перед повторной попыткой.";}
   finally{fields.disabled=save.disabled=restore.disabled=false;setBusy(false);}
  }
  body.append(fields,save," ",restore);
 }
 async function load(){
  if(busy||!box.open||!box.isConnected||!isCurrent())return;
  setBusy(true);body.replaceChildren();status.textContent="Загружаю команды…";
  try{
   const row=await call();
   if(!isCurrent()||!box.isConnected||!row)return;
   render(row);loaded=true;status.textContent="";
  }catch{if(isCurrent()&&box.isConnected){loaded=false;status.textContent="Не удалось загрузить команды. Попробуй обновить.";}}
  finally{setBusy(false);}
 }
 box.addEventListener("toggle",()=>{if(box.open&&!loaded)void load();});
 return box;
}

window.makeFreemanTeamOwner=({getToken,authLost})=>{
 const list=$("owner-team-list"),draft=$("owner-team-drafts"),status=$("owner-team-status"),code=$("owner-team-code");
 const requestedLogin=new URLSearchParams(window.location.search).get("account")||"";
 let visitedAccount=false;
 const count=create("p");count.setAttribute("role","status");
 const search=create("input");search.type="search";search.placeholder="Поиск по имени или логину";search.setAttribute("aria-label","Поиск участников");
 const filter=create("input");filter.type="checkbox";filter.disabled=true;
 const filterLine=create("label","Только с действующим входом");filterLine.prepend(filter);
 const noMatch=create("p","Сейчас нет пользователей с действующим входом.");noMatch.hidden=true;
 const note=create("p","Действующий вход означает, что сеанс ещё не истёк. Это не обязательно открытая вкладка.");
 const levels=create("details");levels.append(create("summary","Что разрешено на каждом уровне"));
 const levelsList=create("ul");
 for(const item of [
  "0 · Без доступа: аккаунт может комментировать, админ-панель недоступна.",
  "1 · Автор: создаёт и редактирует свои черновики.",
  "2 · Редактор: права автора плюс скрытие и восстановление комментариев.",
  "3 · Администратор: права редактора плюс публикация своих постов.",
  "4 · Старший администратор: все права уровня 3 плюс удаление комментариев, кроме комментариев владельца.",
  "Отдельно: модератор управляет только видимостью комментариев.",
  "Удаление комментариев доступно на уровне 4 или после ручного назначения. Управление аккаунтами, правами и материалами владельца остаётся у владельца."
 ])levelsList.append(create("li",item));
 levels.append(levelsList);
 const sessionPanel=create("details");sessionPanel.className="team-session-controls";
 sessionPanel.append(create("summary","Управление сеансами"),create("p","Можно завершить вход одного аккаунта или всех. Аккаунты и права останутся прежними, войти заново можно сразу."));
 const includeOwner=create("input");includeOwner.type="checkbox";
 const includeLabel=create("label","Включая мой сеанс");includeLabel.className="team-right-label";includeLabel.prepend(includeOwner);
 const sessionStatus=create("p");sessionStatus.setAttribute("role","status");
 const terminateAll=button("Завершить все сеансы",async()=>{
  const token=getToken(),include=includeOwner.checked;
  if(!token||terminateAll.disabled||!confirm(include?"Завершить все сеансы, включая твой? Придётся войти заново.":"Завершить сеансы всех пользователей, кроме твоего?"))return;
  terminateAll.disabled=true;includeOwner.disabled=true;sessionStatus.textContent="Завершаю сеансы…";
  try{
   const result=await request("owner-revoke-all",{owner:token,data:{includeOwner:include}});
   if(getToken()!==token)return;
   if(result.ownerEnded===true){authLost("Все сеансы завершены, включая твой. Войди заново.");return;}
   await load(true);
   if(getToken()===token)sessionStatus.textContent="Завершено сеансов пользователей: "+result.ended+". Твой вход сохранён.";
  }catch(e){if(getToken()===token){if(e.status===401)authLost();else sessionStatus.textContent="Не удалось завершить сеансы. Попробуй ещё раз.";}}
  finally{terminateAll.disabled=false;includeOwner.disabled=false;includeOwner.checked=false;}
 });
 terminateAll.classList.add("danger");sessionPanel.append(includeLabel,terminateAll,sessionStatus);
 const ownerStats=statsSection({label:"Статистика аккаунтов",showAccounts:true,
  fetchStats:()=>request("owner-account-stats",{owner:getToken()}),
  changeNetwork:(id,operation)=>request("owner-network-block",{owner:getToken(),data:{id,operation}})});
 list.before(count,search,filterLine,note,noMatch,sessionPanel,ownerStats,levels);
 let generation=0,resetBusy=false,resetExpiry=0;
 function applyFilter(){
  let shown=0;
  for(const card of list.children){card.hidden=(filter.checked&&card.dataset.signedIn!=="true")||!(card.dataset.search||"").includes(search.value.trim().toLowerCase());if(!card.hidden)shown++;}
  noMatch.textContent="Нет участников по выбранным условиям.";noMatch.hidden=shown>0;
 }
 filter.onchange=applyFilter;search.oninput=applyFilter;
 function clearCode(){clearTimeout(resetExpiry);resetExpiry=0;code.hidden=true;code.value="";}
 function clear(){generation++;list.replaceChildren();draft.replaceChildren();filter.checked=false;filter.disabled=true;count.textContent="";noMatch.hidden=true;clearCode();status.textContent="";sessionStatus.textContent="";includeOwner.checked=false;ownerStats.resetStats();}
 function error(e){if(e.status===401)authLost();else status.textContent="Действие не удалось. Обнови список и попробуй ещё раз.";}
 const load=async(keepCode=false)=>{
  const token=getToken();if(!token||resetBusy)return;const g=++generation;status.textContent="Загружаю…";
  try{
   const data=await request("owner-list",{owner:token});
   if(g!==generation||getToken()!==token)return;
   list.replaceChildren();draft.replaceChildren();status.textContent=data.accounts.length?"":"Новых аккаунтов пока нет.";
   filter.disabled=false;count.textContent="Аккаунтов: "+data.accounts.length+" · С действующим входом: "+data.accounts.filter(a=>a.signed_in===true).length;
   for(const a of data.accounts){
    const card=create("article");card.className="panel";
    const display=create("strong",(a.admin_name||a.name)+" · @"+a.login);applyNameStyle(display,adminNameRole(a),a.admin_color);card.append(display);
    card.dataset.signedIn=String(a.signed_in===true);card.dataset.search=((a.admin_name||"")+" "+a.name+" "+a.login).toLowerCase();
    if(a.signed_in===true){
     const terminate=button("Завершить сеанс",async()=>{
      if(terminate.disabled||!confirm("Завершить сеанс @"+a.login+"? Пользователь сможет войти заново."))return;
      terminate.disabled=true;sessionStatus.textContent="";
      try{
       const result=await request("owner-revoke-session",{owner:token,data:{id:a.id}});
       if(getToken()!==token)return;
       await load(true);
       if(getToken()===token)status.textContent=result.ended>0?"Сеанс @"+a.login+" завершён.":"У @"+a.login+" уже нет действующего сеанса.";
      }catch(e){if(getToken()===token)error(e);}
      finally{terminate.disabled=false;}
     });
     terminate.classList.add("danger");card.append(terminate);
    }
    card.append(create("p",(a.signed_in===true?"Вошёл · ":"Вне сеанса · ")+"Последний вход: "+date(a.last_login_at)+" · Заявка: "+date(a.registered_at)));
    if(emailStatusLabel(a.email_status))card.append(create("p","Почта: "+emailStatusLabel(a.email_status)));
    card.append(create("p","Права: "+roleLabel(a)+(a.pending_role?" · Ожидают подтверждения почты и входа: "+roleLabel(a,true):"")));
    if(a.role!=="blocked"){
     const actual=create("details");actual.className="team-custom-rights";
     actual.append(create("summary","Действующие и ожидающие права"));
     const describe=right=>right.length?right.map(k=>choices[k]).join("; "):"нет";
     actual.append(create("p","Действуют сейчас: "+describe(permissions(a))+"."));
     if(a.pending_role)actual.append(create("p","После активации: "+describe(permissions(a,true))+"."));
     card.append(actual);
    }
    if(a.role!=="blocked"&&roleKey(a)!=="senior"&&roleKey(a,true)!=="senior"&&!["mrfreeman","admin","administrator","owner"].includes(a.login)){
     const ceiling=create("details");ceiling.className="team-custom-rights owner-delegation-ceiling";
     ceiling.append(create("summary","Что 4-й уровень может назначить"));
     const held=Array.isArray(a.owner_role_ceiling)?a.owner_role_ceiling.filter(x=>Object.hasOwn(choices,x)):null;
     const cap=create("p",held?.length?"Разрешено назначать в пределах: "+held.map(k=>choices[k]).join("; ")+".":held?"Делегирование заблокировано решением владельца.":"Ты пока не разрешал назначать права этому аккаунту через 4-й уровень.");
     ceiling.append(cap,create("p","Это ограничение для будущих назначений. Чтобы забрать уже выданные или ожидающие права, измени роль или используй снятие доступа."));
     const selectCeiling=create("select"),labelCeiling=create("label","Предел назначения"),feedbackCeiling=create("p");feedbackCeiling.setAttribute("role","status");
     const placeholder=create("option","Выбери предел");placeholder.value="";selectCeiling.append(placeholder);
     const allowedCeilings=["pending",...delegationPresets];
     function ceilingRights(role){return legacy[role]||[];}
     for(const k of allowedCeilings){const option=create("option",k==="pending"?"Запретить выдачу через 4-й уровень":roles[k]);option.value=k;selectCeiling.append(option);}
     if(held){selectCeiling.value=allowedCeilings.find(k=>ceilingRights(k).length===held.length&&held.every(x=>ceilingRights(k).includes(x)))||"";}
     labelCeiling.append(selectCeiling);
     const saveCeiling=button("Сохранить предел",async()=>{
      const chosen=selectCeiling.value;
      if(saveCeiling.disabled||g!==generation||getToken()!==token||!allowedCeilings.includes(chosen)||!confirm("Изменить, какие будущие права 4-й уровень может назначить @"+a.login+"? Текущая роль не изменится."))return;
      saveCeiling.disabled=true;selectCeiling.disabled=true;feedbackCeiling.textContent="Сохраняем…";
      const before=generation;
      try{
       const result=await request("owner-delegation-ceiling",{owner:token,data:{id:a.id,login:a.login,role:chosen,confirm:true}});
       if(getToken()!==token||generation!==before||!result?.ok)return;
       await load(true);
       if(getToken()===token)status.textContent="Предел назначения для @"+a.login+" сохранён. Текущие права не изменились.";
      }catch(e){if(getToken()===token&&generation===before)feedbackCeiling.textContent=e.status===409?"Этот аккаунт нельзя передать под управление 4-го уровня. Обнови список.":"Не удалось сохранить предел назначения.";}
      finally{selectCeiling.disabled=false;saveCeiling.disabled=!allowedCeilings.includes(selectCeiling.value);}
     });
     selectCeiling.onchange=()=>{saveCeiling.disabled=!allowedCeilings.includes(selectCeiling.value);};selectCeiling.onchange();
     ceiling.append(labelCeiling,saveCeiling,feedbackCeiling);card.append(ceiling);
    }
    const rightsPane=create("details");rightsPane.className="team-custom-rights";
    rightsPane.append(create("summary","Настройка команд по разделам"));
    const current=()=>g===generation&&getToken()===token;
    const chatSettings=ownerCommandSettings(a,token,current,authLost,"chat"),discussionSettings=ownerCommandSettings(a,token,current,authLost,"discussion");
    if(chatSettings&&discussionSettings){
     rightsPane.append(chatSettings,discussionSettings);
     if(!visitedAccount&&a.login===requestedLogin){
      visitedAccount=true;rightsPane.open=true;
      requestAnimationFrame(()=>{if(card.isConnected&&current())card.scrollIntoView({block:"center"});});
     }
     card.append(rightsPane);
    }
    const appearance=create("details");appearance.className="team-appearance";
    appearance.append(create("summary","Имя и цвет администратора"));
    const nameField=create("input");nameField.type="text";nameField.maxLength=32;nameField.value=a.admin_name||"";nameField.placeholder=a.name;
    const nameLabel=create("label","Имя на сайте");nameLabel.append(nameField);
    const colorField=create("select"),colorLabel=create("label","Цвет имени");colorLabel.append(colorField);
    for(const [key,title] of Object.entries(palette)){const option=create("option",title);option.value=key;colorField.append(option);}
    colorField.value=colorKey(a.admin_color);
    const preview=create("strong"),previewLine=create("p","Предпросмотр: ");previewLine.append(preview);
    const showPreview=()=>{preview.textContent=nameField.value.trim()||a.name;applyNameStyle(preview,true,colorField.value);};
    nameField.oninput=showPreview;colorField.onchange=showPreview;showPreview();
    const feedback=create("p");feedback.setAttribute("role","status");
    const save=button("Сохранить имя и цвет",async()=>{
     const name=nameField.value.trim(),color=colorField.value;
     if(name&&Array.from(name).length<2){feedback.textContent="Введи хотя бы две буквы или оставь поле пустым.";return;}
     save.disabled=true;feedback.textContent="Сохраняю…";
     try{
      await request("owner-appearance",{owner:token,data:{id:a.id,name,color}});
      if(g!==generation||getToken()!==token)return;
      display.textContent=(name||a.name)+" · @"+a.login;applyNameStyle(display,adminNameRole(a),color);
      feedback.textContent="Имя и цвет сохранены.";
     }catch(e){if(g===generation&&getToken()===token){if(e.status===401)authLost();else feedback.textContent="Не удалось сохранить. Проверь имя и попробуй ещё раз.";}}
     finally{save.disabled=false;}
    });
    appearance.append(create("p","Пустое поле возвращает имя профиля. Цвет виден только пока действуют права администратора."),nameLabel,colorLabel,previewLine,save,feedback);
    card.append(appearance);
    const select=create("select"),label=create("label","Назначить права");label.append(select);
    for(const [k,v] of Object.entries(roles)){const o=create("option",v);o.value=k;o.disabled=k==="senior"&&a.role==="blocked";select.append(o);}
    select.value=roleKey(a,Boolean(a.pending_role));
    const apply=button("Подтвердить выбор",async()=>{
     const next=select.value;if(next==="custom"||!confirm("Изменить права @"+a.login+" на «"+roles[next]+"»?"))return;
     apply.disabled=true;clearCode();const before=generation;
     try{
      const r=next==="senior"
       ?await request("owner-permissions",{owner:token,data:{id:a.id,permissions:seniorPermissions}})
       :await request("owner-role",{owner:token,data:{id:a.id,role:next}});
      if(before!==generation||getToken()!==token)return;
      await load();
      if(!getToken()||getToken()!==token||generation!==before+1)return;
      status.textContent=r.requiresLogin?"Новые права @"+a.login+" вступят в силу после принятия условий, подтверждения почты и повторного входа.":"Доступ изменён сразу.";
     }catch(e){if(before===generation)error(e);}
     finally{apply.disabled=select.value==="custom";}
    });
    select.onchange=()=>{apply.disabled=select.value==="custom";};select.onchange();
    card.append(label,apply);
    if(a.role!=="blocked"){
     const custom=create("details");custom.className="team-custom-rights";custom.append(create("summary","Настроить права вручную"));
     const current=permissions(a,Boolean(a.pending_role));const selected={};
     for(const [key,labelText] of Object.entries(choices)){
      const l=create("label",labelText);l.className="team-right-label";const input=create("input");input.type="checkbox";input.checked=current.includes(key);selected[key]=input;l.prepend(input);custom.append(l);
     }
     const save=button("Сохранить выбранные права",async()=>{
      const wants=Object.keys(selected).filter(k=>selected[k].checked);
      if(!confirm("Сохранить права @"+a.login+"? Снятые разрешения отключатся сразу."))return;
      save.disabled=true;clearCode();const before=generation;
      try{
       const result=await request("owner-permissions",{owner:token,data:{id:a.id,permissions:wants}});
       if(before!==generation||getToken()!==token)return;
       await load();
       if(generation!==before+1||getToken()!==token)return;
       status.textContent=result.requiresLogin?"Новые права @"+a.login+" вступят в силу после принятия условий, подтверждения почты и повторного входа.":"Права изменены сразу.";
      }catch(e){if(generation===before&&getToken()===token)error(e);}
      finally{save.disabled=false;}
     });
     custom.append(save);card.append(custom);
    }
    if(a.role!=="blocked"){
     const reset=button("Выдать код сброса пароля",async()=>{
      if(!confirm("Выдать код сброса пароля для @"+a.login+"? Передавай его только владельцу этого аккаунта."))return;
      if(resetBusy||getToken()!==token)return;
      resetBusy=true;reset.disabled=true;clearCode();
      try{
       const result=await request("owner-reset",{owner:token,data:{id:a.id}});
       if(getToken()!==token)return;
       if(!/^[0-9A-F]{12}$/.test(result.code||""))throw Error();
       resetExpiry=setTimeout(clearCode,30*60*1000);
       code.value=result.code;code.hidden=false;code.focus();code.select();
       status.textContent="Код сброса для @"+a.login+" действует 30 минут. Передай его лично. Роль не изменится.";
      }catch(e){if(getToken()===token){if(e.status===401)authLost();else status.textContent="Не удалось подтвердить выдачу ключа. Не отправляй старый ключ: новый запрос мог его заменить." ;}}
      finally{resetBusy=false;reset.disabled=false;}
     });
     card.append(" ",reset);
    }
    if(a.can_revoke_staff_access===true){
     const details=create("details");details.className="team-custom-rights";
     details.append(create("summary","Снять административный доступ"));
     const explanation=create("p","Участник @"+a.login+" получит личное уведомление с правилом и причиной. Его аккаунт, вход и публикации сохранятся.");
     const ruleLabel=create("label","Нарушенное правило"),reasonLabel=create("label","Причина снятия доступа");
     const rule=create("input"),reason=create("input");rule.type=reason.type="text";rule.maxLength=120;reason.maxLength=240;
     rule.required=reason.required=true;ruleLabel.append(rule);reasonLabel.append(reason);
     const revoke=button("Подтвердить снятие доступа",async()=>{
      const r=rule.value.trim(),why=reason.value.trim();
      if(revoke.disabled||!r||!why||getToken()!==token||!confirm("Снять административный доступ у @"+a.login+"? Правило и причина будут видны этому участнику и владельцу."))return;
      revoke.disabled=rule.disabled=reason.disabled=true;
      const before=generation;
      try{
       const result=await request("owner-revoke-staff-access",{owner:token,data:{id:a.id,login:a.login,rule:r,reason:why,confirm:true}});
       if(result.ok!==true)throw Error("Access removal not confirmed");
       if(before!==generation||getToken()!==token)return;
       await load(true);
       if(generation===before+1&&getToken()===token)status.textContent="Административный доступ @"+a.login+" снят. Личное уведомление добавлено.";
      }catch(e){
       if(before!==generation||getToken()!==token)return;
       if(e.status===409){await load(true);if(generation===before+1&&getToken()===token)status.textContent="Доступ уже изменился. Список обновлён.";}
       else error(e);
      }finally{if(revoke.isConnected){rule.disabled=reason.disabled=false;updateRevoke();}}
     });
     const updateRevoke=()=>{revoke.disabled=!rule.value.trim()||!reason.value.trim();};
     rule.oninput=reason.oninput=updateRevoke;updateRevoke();
     details.append(explanation,ruleLabel,reasonLabel,revoke);card.append(details);
    }
    const dangerZone=create("div");dangerZone.className="team-delete-action";
    const warning=create("p","Удаление необратимо: аккаунт, сеансы и черновики будут удалены. Публикации и комментарии останутся.");
    warning.className="meta";warning.id="delete-warning-"+a.id;
    const remove=button("Удалить аккаунт навсегда",async()=>{
     if(remove.disabled||getToken()!==token)return;
     remove.disabled=true;remove.textContent="Удаляю аккаунт…";
     const before=generation;
     try{
      const result=await request("owner-delete",{owner:token,data:{id:a.id,login:a.login}});
      if(result.ok!==true)throw Error("Deletion not confirmed");
      if(before!==generation||getToken()!==token)return;
      card.remove();applyFilter();
      await load(true);
      if(generation===before+1&&getToken()===token)status.textContent="Аккаунт @"+a.login+" удалён.";
     }catch(e){
      if(before!==generation||getToken()!==token)return;
      if(e.status===401)authLost();
      else if(e.status===404){await load(true);if(generation===before+1&&getToken()===token)status.textContent="Аккаунта @"+a.login+" больше нет в списке.";}
      else status.textContent="Не удалось проверить удаление. Обнови список аккаунтов.";
     }finally{if(remove.isConnected){remove.disabled=false;remove.textContent="Удалить аккаунт навсегда";}}
    });
    remove.className="danger";
    remove.setAttribute("aria-label","Удалить аккаунт @"+a.login+" навсегда");
    remove.setAttribute("aria-describedby",warning.id);
    dangerZone.append(warning,remove);card.append(dangerZone);
    const menu=create("details");menu.className="team-participant-menu";const heading=create("summary");heading.className="button";heading.style.cssText="cursor:pointer;padding:6px 10px;font-size:.9rem;max-width:260px;overflow-wrap:anywhere";heading.append(display,document.createTextNode(a.signed_in===true?" · Вошёл":" · Вне сеанса"));menu.append(heading);while(card.firstChild)menu.append(card.firstChild);card.append(menu);card.style.padding="6px";if(a.login===requestedLogin)menu.open=true;list.append(card);
   }
   applyFilter();
   if(!data.submissions.length)draft.append(create("p","Черновиков от команды пока нет."));
   for(const d of data.submissions){
    const card=create("article");card.className="panel";card.append(create("strong",d.title),create("p",d.display_name+" · "+date(d.created_at)),create("p",d.body));
    card.append(button("Опубликовать этот пост",async()=>{
     if(!confirm("Опубликовать «"+d.title+"» на сайте?"))return;
     try{await request("owner-publish",{owner:token,data:{id:d.id}});if(getToken()===token){await load();status.textContent="Пост опубликован.";}}
     catch(e){if(getToken()===token)error(e);}
    }));draft.append(card);
   }
  }catch(e){if(g===generation)error(e);}
 };
 $("owner-team-refresh").onclick=()=>void load();
 return {open:()=>void load(),clear};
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

(async()=>{
await window.FreemanSessionVault?.ready;
if(!$("team-form"))return;
const adminHelper=$("admin-helper");
const helperMode=Boolean(adminHelper)&&new URLSearchParams(location.search).get("mode")==="helper";
if(adminHelper&&!helperMode)return;
if(helperMode){$("owner-workspace").hidden=true;adminHelper.hidden=false;}
const form=$("team-form"),work=$("team-work"),status=$("team-status"),area=$("team-roles");
const passwordTools=window.FreemanPasswords?.mount($("team-refresh-challenge"),$("team-password"),$("team-new-confirm"));
const ownerLink=$("team-owner-login"),ownerTip=$("team-owner-tip");
const ownerPage=new URL("admin.html",location.href);
ownerPage.searchParams.set("mode","owner");
const helperPage=new URL("admin.html",location.href);
const memberPage=new URL("team.html",location.href);
const accessDenied=new URLSearchParams(location.search).get("panel")==="denied";
helperPage.searchParams.set("mode","helper");
if(Number.isSafeInteger(sourceBuild)&&sourceBuild>0){
 helperPage.searchParams.set("v",String(sourceBuild));memberPage.searchParams.set("v",String(sourceBuild));
}
function leaveRestrictedPanel(){
 work.hidden=true;
 const target=new URL(memberPage.href);
 target.searchParams.set("panel","denied");
 location.replace(target.href);
}
function sessionRetained(session){return readSession(sessionStorage)===session||readSession(localStorage)===session;}
if($("team-open-admin"))$("team-open-admin").href=helperPage.href;
if(Number.isSafeInteger(sourceBuild)&&sourceBuild>0)ownerPage.searchParams.set("v",String(sourceBuild));
if(ownerLink)ownerLink.href=ownerPage.href;
const loginField=$("team-login"),loginError=$("team-login-error");
const reservedOwner=()=>loginField.value.trim().toLowerCase()==="mrfreeman";
const rememberIdentifier=$("team-remember-identifier"),identifierState=$("team-remember-identifier-state");
const identifierKey="freeman-team-remembered-login-v1";
const validIdentifier=value=>typeof value==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_]{2,23}$/.test(value)&&value.toLowerCase()!=="mrfreeman";
function readIdentifier(){
 try{const value=localStorage.getItem(identifierKey);return validIdentifier(value)?value:"";}catch{return "";}
}
const savedIdentifier=readIdentifier();
if(savedIdentifier&&!loginField.value)loginField.value=savedIdentifier;
function renderIdentifierPreference(enabled){
 if(!rememberIdentifier)return;
 rememberIdentifier.setAttribute("aria-pressed",String(enabled));
 if(identifierState)identifierState.textContent=enabled?"Включено":"Выключено";
}
renderIdentifierPreference(Boolean(savedIdentifier));
if(rememberIdentifier)rememberIdentifier.onclick=()=>{
 const enabled=rememberIdentifier.getAttribute("aria-pressed")!=="true";
 if(!enabled)try{localStorage.removeItem(identifierKey);}catch{}
 renderIdentifierPreference(enabled);
};
function saveIdentifier(value){
 if(rememberIdentifier?.getAttribute("aria-pressed")!=="true"||!validIdentifier(value))return;
 try{localStorage.setItem(identifierKey,value);}catch{renderIdentifierPreference(false);}
}
const loginRejected="Не удалось войти. Проверь логин аккаунта и пароль. Если пароль забыт, нажми «Забыл пароль».";
function clearLoginError(){
 loginField.setCustomValidity("");loginField.removeAttribute("aria-invalid");
 loginField.setAttribute("aria-describedby","team-login-hint");
 loginError.hidden=true;loginError.textContent="";
}
const nextComment=new URLSearchParams(location.search).get("comment")||"";
const commentReturn=/^(?:diary-[1-9][0-9]{0,7}|photo-(?:[1-9]|1[012])|(?:post|photo)-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.test(nextComment)?nextComment:"";
const returnCommentURL=commentReturn.startsWith("photo-")?"./?photo="+encodeURIComponent(commentReturn)+"#gallery":"./#"+commentReturn;
const accessKey="freeman-team-session-v1";
let mode=helperMode||commentReturn||savedIdentifier?"login":"register",nonce="",token="",operation=0,proofRun=0;
function readSession(storage){
 try{const raw=storage.getItem(accessKey)||"";return /^[0-9a-f]{64}$/.test(raw)?raw:"";}catch{return "";}
}
async function saveSession(value,remember=false){
 const previous=token;
 token=value;
 try{if(value)sessionStorage.setItem(accessKey,value);else if(readSession(sessionStorage)===previous)sessionStorage.removeItem(accessKey);}catch{}
 try{
  if(value||readSession(localStorage)===previous)localStorage.removeItem(accessKey);
 }catch{}
 if(value)await window.FreemanSessionVault?.remember("team",value,remember);
 else if(previous)await window.FreemanSessionVault?.clear("team",previous);
}
token=readSession(sessionStorage)||readSession(localStorage);
if(token)try{sessionStorage.setItem(accessKey,token);}catch{}
if(!token&&!helperMode&&!commentReturn){
 try{if(/^[0-9a-f]{64}$/.test(sessionStorage.getItem("freeman-owner-admin-window-v1")||"")){
  $("team-sign").hidden=true;location.replace(ownerPage.href);return;
 }}catch{}
}
if(commentReturn){
 const back=$("team-comment-return");back.href=returnCommentURL;back.hidden=false;
}
const message=(e,fallback)=>e.status===403&&e.message==="network_blocked"?"Вход из этой сети временно заблокирован.":e.status===429?"Слишком много попыток. Подожди немного.":e.status===401?loginRejected:e.status===409&&e.message==="session_active"?"У этого аккаунта уже есть активный сеанс. Выйди из него на первом устройстве или дождись его окончания.":e.status===409&&e.message==="login_taken"?"Этот логин уже занят. Выбери другой.":e.status===422&&e.message==="reset_code"?"Код сброса не подошёл, истёк или больше не действует. Попроси у Сергея новый код.":e.status===422?"Проверка не прошла. Введи цифры с новой картинки.":e.status===403?"У тебя нет права выполнить это действие. Обнови статус.":fallback;
async function challenge(){
 if(mailStep)return;
 const k=++proofRun;nonce="";$("team-answer").value="";$("team-enter").disabled=true;$("team-challenge").textContent="Загружаем проверку…";
 try{const a=await request("challenge",{query:{stage:mode==="reset"?"login":mode}});if(k!==proofRun)return;if(!/^[0-9a-f]{48}$/.test(a.nonce||"")||typeof a.question!=="string")throw Error();
  nonce=a.nonce;showCaptcha($("team-challenge"),$("team-answer"),a);$("team-enter").disabled=false;}
 catch(e){if(k===proofRun)status.textContent=message(e,"Не удалось загрузить проверку. Нажми «Другая картинка».");}
}
$("team-refresh-challenge").onclick=()=>void challenge();
const keepLogin=$("team-remember");
if(keepLogin)keepLogin.onclick=()=>{
 const keep=keepLogin.getAttribute("aria-pressed")!=="true";
 keepLogin.setAttribute("aria-pressed",String(keep));
 const state=$("team-remember-state");if(state)state.textContent=keep?"Включено":"Выключено";
};
function renderMode(){
 const register=mode==="register",reset=mode==="reset";
 clearLoginError();
 $("team-mode-help").textContent=register?"Выбери логин для входа и отдельный псевдоним для отображения на сайте.":reset?"Введи логин и одноразовый ключ сброса от владельца сайта (12 символов, действует 30 минут). Задай новый пароль от 16 символов, повтори его, пройди проверку с картинки и нажми «Сменить пароль». Старые сеансы будут завершены. При необходимости подтверди новый вход по почте.":"Введи логин, который выбрал при регистрации, а не имя из профиля. Если для аккаунта настроено подтверждение по почте, код запросят после пароля. Забыл пароль? Обратись к владельцу сайта за ключом сброса, нажми кнопку сброса пароля и следуй инструкции. Никому не сообщай свой новый пароль.";
 if(helperMode&&!register)$("team-mode-help").textContent=reset?"Восстановление доступа администратора: запроси у владельца персональный одноразовый ключ сброса (12 символов, 30 минут). Введи свой логин, ключ, новый пароль от 16 символов и его подтверждение, затем пройди проверку и нажми «Сменить пароль». Все старые сеансы завершатся. Назначенный уровень и индивидуальные права сохранятся. При повторном входе подтверди код из письма, если он требуется.":"Вход для пользователей с назначенными правами: введи свой логин и пароль, затем подтверди вход по электронной почте, если это требуется. Забыл пароль? Запроси ключ сброса у владельца и нажми кнопку сброса пароля. Восстановление пароля не отменяет назначенный уровень и индивидуальные права.";
 $("team-name-label").hidden=!register;$("team-name").disabled=!register;
 $("team-reset-code-label").hidden=$("team-new-confirm-label").hidden=!reset;
 $("team-reset-code").disabled=$("team-new-confirm").disabled=!reset;
 $("team-forgot").hidden=mode!=="login";
 $("team-password").autocomplete=mode==="login"?"current-password":"new-password";
 $("team-password-label").textContent=mode==="login"?"Пароль":"Новый пароль (от 16 символов)";
 $("team-password").minLength=mode==="login"?12:16;
 $("team-new-confirm").minLength=16;
 passwordTools?.set(mode==="login"?"off":"new");
 $("team-form-title").textContent=register?"Регистрация":reset?"Сброс пароля":"Вход";
 $("team-enter").textContent=register?"Создать аккаунт":reset?"Сменить пароль":"Войти";
 $("team-switch").textContent=register?"У меня уже есть аккаунт":reset?"Вернуться ко входу":"Создать аккаунт";
}
function changeMode(next){
 mode=next;$("team-password").value="";$("team-new-confirm").value="";$("team-reset-code").value="";
 renderMode();status.textContent="";void challenge();
}
$("team-switch").onclick=()=>changeMode(mode==="login"?"register":"login");
$("team-forgot").onclick=()=>{if(reservedOwner()){location.assign(ownerPage.href);return;}changeMode("reset");};
loginField.addEventListener("invalid",()=>{
 const hint=loginField.validity.valueMissing?"Введи логин аккаунта.":/\s/.test(loginField.value)&&mode!=="register"?"Введи логин аккаунта без пробелов, а не имя из профиля.":"Логин: от 3 до 24 символов, только латинские буквы, цифры и подчёркивание. Начни с буквы или цифры.";
 if(status.textContent===loginRejected)status.textContent="";
 loginField.setCustomValidity(hint);loginField.setAttribute("aria-invalid","true");
 loginField.setAttribute("aria-describedby","team-login-hint team-login-error");
 loginError.hidden=false;loginError.textContent=hint;
});
function refreshLoginField(event){
 if(event.isComposing)return;
 const entered=loginField.value,normalized=entered.replace(/\s/g,"_");
 if(entered!==normalized){
  const start=loginField.selectionStart,end=loginField.selectionEnd,direction=loginField.selectionDirection;
  loginField.value=normalized;
  if(start!==null&&end!==null)loginField.setSelectionRange(start,end,direction||"none");
 }
 clearLoginError();if(status.textContent===loginRejected)status.textContent="";
 if(ownerTip)ownerTip.hidden=!reservedOwner();
}
for(const event of ["input","change","compositionend"])loginField.addEventListener(event,refreshLoginField);
if(ownerTip)ownerTip.hidden=!reservedOwner();
function leave(message="Вы вышли из аккаунта."){saveSession("");operation++;area.replaceChildren();work.hidden=true;$("team-sign").hidden=false;loginField.value=readIdentifier();renderIdentifierPreference(Boolean(loginField.value));mode="login";renderMode();$("team-password").value="";status.textContent=message;void challenge();}
$("team-logout").onclick=async()=>{
 const b=$("team-logout"),prev=token;if(!prev||b.disabled)return;b.disabled=true;
 try{await window.freemanPushLogout?.("team",prev);await request("logout",{team:prev,data:{}});if(token===prev)leave();}
 catch{if(token===prev)status.textContent="Не удалось завершить сеанс. Проверь подключение и нажми «Выйти» ещё раз.";}
 finally{b.disabled=false;}
};
let restoringTeam=false,restoreAgain=false;
function restore(){
 if(!token||restoringTeam||document.hidden)return;
 $("team-sign").hidden=true;
 $("team-enter").disabled=true;
 status.textContent="Проверяю сохранённый вход…";
 restoringTeam=true;
 void dashboard().finally(()=>{
  restoringTeam=false;
  if(restoreAgain){restoreAgain=false;if(token&&work.hidden&&!document.hidden)void restore();}
 });
}
let boundSession="";
function bindTeamDevice(session){
 if(!session||boundSession===session)return;
 const device=window.freemanDeviceProof?.();if(!device)return;
 boundSession=session;
 void request("bind-device",{team:session,data:{device}}).catch(()=>{if(boundSession===session)boundSession="";});
}
let renderedRights="";
const effectiveRightsSignature=a=>roleKey(a)+":"+permissions(a).slice().sort().join(",");
async function dashboard({openAdmin=false}={}){
 const k=++operation,session=token;if(!session)return;
 try{
  const {account}=await request("me",{team:session});if(k!==operation||session!==token)return;
  bindTeamDevice(session);
  const rights=new Set(permissions(account));
  renderedRights=effectiveRightsSignature(account);
  const retained=sessionRetained(session);
  if(helperMode&&rights.size===0){leaveRestrictedPanel();return;}
  if(commentReturn&&retained){location.replace(returnCommentURL);return;}
  if(openAdmin&&!helperMode&&rights.size>0&&retained){location.replace(helperPage.href);return;}
  if(status.textContent==="Проверяю сохранённый вход…")status.textContent="";
  $("team-sign").hidden=true;work.hidden=false;area.replaceChildren();area.hidden=false;$("team-profile").textContent="Привет, "+(adminNameRole(account)&&account.admin_name||account.name)+"! · @"+account.login;
  applyNameStyle($("team-profile"),adminNameRole(account),account.admin_color);

  if(accessDenied&&!helperMode&&rights.size===0&&status.dataset.denialShown!=="1"){
   status.dataset.denialShown="1";
   status.textContent="Доступ к админ-панели закрыт. Если Сергей недавно выдал права, выйди из аккаунта и войди снова.";
   const clean=new URL(location.href);clean.searchParams.delete("panel");history.replaceState(null,"",clean);
  }
  if($("team-admin-shortcut"))$("team-admin-shortcut").hidden=helperMode||rights.size===0;
  const sessionClock=create("p");area.append(sessionClock);window.freemanSessionClock?.(sessionClock,"team",session);
  const emailProfile=create("div");area.append(emailProfile);window.freemanProfileContact?.(emailProfile,"team",session);
  const pushProfile=create("div");area.append(pushProfile);window.freemanPushProfile?.(pushProfile,"team",session);
  const mentionInbox=create("div");area.append(mentionInbox);window.freemanMentionInbox?.(mentionInbox,"team",session);
  area.append(statsSection({label:"Моя статистика",fetchStats:()=>request("account-stats",{team:session})}));
  if(helperMode&&roleKey(account)==="senior"){
   area.append(seniorDelegationSection(session,()=>token===session&&k===operation&&!work.hidden));
   area.append(statsSection({label:"Статистика аккаунтов",showMine:false,showAccounts:true,
    fetchStats:()=>request("member-stats",{team:session}),
    changeNetwork:(id,operation)=>request("network-block",{team:session,data:{id,operation}})}));
  }
  if(helperMode&&rights.size){
   const ownFunctions=create("p","Доступные действия: "+Object.entries(choices).filter(([key])=>rights.has(key)).map(([,label])=>label.toLocaleLowerCase("ru")).join("; ")+".");
   ownFunctions.className="meta";area.prepend(ownFunctions);
   const introduction=create("section");introduction.className="panel";introduction.setAttribute("aria-label","Приветствие системного администратора");
   introduction.append(create("h3","Системный администратор"),create("p","Привет, @"+account.login+"! Я — системный администратор сайта «Жизнь от Mr. Freeman»."),create("p","Я слежу за работоспособностью сайта, диагностирую сбои авторизации и контролирую соблюдение административных полномочий. При повторных нарушениях система может направить предупреждение по правилам владельца."),create("p","Я не меняю права и пароли самостоятельно. Моими настройками управляет владелец."));area.prepend(introduction);
  }
  $("team-role").textContent=(account.role==="pending"?"Заявка отправлена. Пока никаких прав нет.":("Твои права: "+roleLabel(account)+"."))+(account.pending_role?(" Новые права: "+roleLabel(account,true)+". Подтверди почту и прими условия обязательных писем в настройках. Затем выйди и войди снова."):"");
  if(rights.has("draft")||rights.has("publish")){
   const title=create("input"),body=create("textarea"),heading=create("h3","Мои черновики");title.maxLength=160;body.maxLength=4000;body.rows=4;let editing=null;
   const l=create("label","Заголовок");l.append(title);const d=create("label","Текст");d.append(body);
   const save=button("Сохранить черновик",async()=>{
    if(!title.value.trim()||!body.value.trim()){status.textContent="Заполни заголовок и текст.";return;}
    save.disabled=true;
    try{await request("draft-save",{team:session,data:{id:editing,title:title.value,body:body.value}});if(session===token){await dashboard();status.textContent="Черновик сохранён.";} }
    catch(e){if(session===token)status.textContent=message(e,"Не удалось сохранить черновик.");}
    finally{save.disabled=false;}
   });
   const box=create("div");area.append(heading);if(rights.has("draft"))area.append(l,d,save);area.append(box);
   const {drafts}=await request("drafts",{team:session});if(k!==operation||session!==token)return;
   for(const p of drafts){
    const item=create("article");item.className="panel";item.append(create("strong",p.title),create("p",date(p.created_at)+(p.status==="published"?" · Опубликован":" · Черновик")));
    if(p.status==="pending"){
     if(rights.has("draft"))item.append(button("Редактировать",()=>{editing=p.id;title.value=p.title;body.value=p.body;title.focus();}));
     if(rights.has("publish"))item.append(button("Опубликовать",async()=>{
      if(!confirm("Опубликовать этот пост для всех?"))return;
      try{await request("publish",{team:session,data:{id:p.id}});if(session===token){await dashboard();status.textContent="Пост опубликован.";}}
      catch(e){if(session===token)status.textContent=message(e,"Не удалось опубликовать пост.");}
     }));
    }
    box.append(item);
   }
  }
  if(["hide","show","delete_comment"].some(right=>rights.has(right))){
   const {comments}=await request("comments",{team:session});if(k!==operation||session!==token)return;
   area.append(create("h3","Управление комментариями"));
   if(!comments.length)area.append(create("p","Комментариев пока нет."));
   for(const c of comments){
    const item=create("article");item.className="panel";item.append(create("strong",c.nickname),create("p",c.body),create("p",date(c.created_at)+(c.approved?" · Публичный":" · Скрыт")));
    if(c.is_owner_comment===true)item.append(create("p","Комментарий владельца защищён."));
    else if(c.owner_hidden===true)item.append(create("p","Скрыто владельцем. Восстановить может только владелец."));
    else if(c.other_staff_hidden===true)item.append(create("p","Скрыто другим администратором."));
    else if(c.timed_hidden===true)item.append(create("p","Временное скрытие. Свои действия можно отменять в журнале."));
    if(c.is_owner_comment!==true&&c.owner_hidden!==true&&c.other_staff_hidden!==true&&c.timed_hidden!==true&&rights.has(c.approved?"hide":"show"))item.append(button(c.approved?"Скрыть":"Показать",async()=>{
     try{await request("moderate",{team:session,data:{id:c.id,approved:!c.approved}});if(session===token)await dashboard();}
     catch(e){if(session===token)status.textContent=message(e,"Не удалось изменить видимость комментария.");}
    }));
    if(c.is_owner_comment!==true&&c.owner_hidden!==true&&c.other_staff_hidden!==true&&c.timed_hidden!==true&&rights.has("delete_comment")){
     const del=button("Удалить комментарий",async()=>{
      if(!confirm("Удалить комментарий навсегда?"))return;
      try{await request("moderate-delete",{team:session,data:{id:c.id}});if(session===token)await dashboard();}
      catch(e){if(session===token)status.textContent=message(e,"Не удалось удалить комментарий.");}
     });del.className="danger";item.append(" ",del);
    }
    area.append(item);
   }
  }
 }catch(e){if(k===operation){
  if(e.status===401)leave("Сеанс закончился. Войди снова.");
  else if(work.hidden){
   status.textContent="Не удалось проверить сохранённый сеанс. ";
   status.append(button("Повторить проверку",restore));
  }else status.textContent=message(e,"Не удалось обновить кабинет.");
 }}
}
const mailForm=$("team-mail-step"),mailCode=$("team-mail-code"),mailVerify=$("team-mail-verify"),mailBack=$("team-mail-back");
let mailStep=null,mailTimer=0,mailBusy=false,mailPageDevice="";
function loginDevice(){
 const current=window.freemanDeviceProof?.();
 if(/^[a-f0-9]{64}$/.test(current||""))return current;
 if(!mailPageDevice)mailPageDevice=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
 return mailPageDevice;
}
function closeMailStep(){
 clearTimeout(mailTimer);mailStep=null;mailBusy=false;
 if(mailForm)mailForm.hidden=true;
 if(mailCode)mailCode.value="";
 if(mailVerify)mailVerify.disabled=false;
 if(mailBack)mailBack.disabled=false;
 form.hidden=false;
}
function showMailStep(r,device,identifier){
 if(!mailForm||typeof r.challenge!=="string"||!/^[a-zA-Z0-9_-]{24,128}$/.test(r.challenge))throw Error("invalid_mail_response");
 let seconds=Number(r.expiresIn??600);if(!Number.isFinite(seconds)||seconds<1||seconds>900)seconds=600;
 clearTimeout(mailTimer);
 mailStep={challenge:r.challenge,device,identifier,until:Date.now()+seconds*1000,remember:$("team-remember")?.getAttribute("aria-pressed")==="true"};
 proofRun++;nonce="";
 $("team-password").value="";$("team-new-confirm").value="";$("team-reset-code").value="";$("team-answer").value="";
 if(passwordTools?.next)passwordTools.next.value="";if(passwordTools?.repeat)passwordTools.repeat.value="";
 passwordTools?.set("off");
 form.hidden=true;mailForm.hidden=false;mailCode.value="";mailVerify.disabled=false;
 status.textContent="Запрос на отправку кода принят. Проверь почту и папку «Спам».";
 mailCode.focus();
 const step=mailStep;
 mailTimer=setTimeout(()=>{if(mailStep===step&&!mailBusy){mailVerify.disabled=true;status.textContent="Срок действия кода истёк. Вернись ко входу и получи новый код.";}},seconds*1000);
}
if(mailBack)mailBack.onclick=()=>{
 if(mailBusy)return;
 closeMailStep();changeMode("login");$("team-login").focus();
};
if(mailForm)mailForm.onsubmit=async e=>{
 e.preventDefault();
 if(!mailStep||mailBusy||token)return;
 const step=mailStep,code=mailCode.value.trim();
 if(!/^\d{6}$/.test(code))return;
 if(Date.now()>=step.until){mailVerify.disabled=true;status.textContent="Код истёк. Вернись ко входу, чтобы запросить новый.";return;}
 mailBusy=true;mailVerify.disabled=mailBack.disabled=true;
 status.textContent="Проверяю код…";
 try{
  const data={challenge:step.challenge,code},device=step.device;
  if(device)data.device=device;
  const r=await request("login-email-verify",{data});
  if(mailStep!==step)return;
  if(!/^[a-f0-9]{64}$/.test(r.token||""))throw Error("invalid_mail_response");
  await saveSession(r.token,step.remember);
  saveIdentifier(step.identifier);
  closeMailStep();
  mode="login";renderMode();
  status.textContent="";
  await dashboard({openAdmin:true});
 }catch(e){
  if(mailStep!==step)return;
  if(["email_code_expired","email_challenge_expired","email_attempt_limit","email_login_restart","challenge_expired","session_active","email_code_device"].includes(e.message)){
   mailStep=null;clearTimeout(mailTimer);
   status.textContent=e.message==="session_active"?message(e,"Другой сеанс уже активен."):"Этот код больше не действует. Вернись ко входу, чтобы запросить новый.";
  }else if(["email_code_pending","email_code_not_delivered","email_code_not_sent","mail_not_sent"].includes(e.message)){
   status.textContent="Письмо ещё отправляется. Дождись кода и попробуй снова.";
  }else if(["email_code_invalid","invalid_code","invalid_email_code"].includes(e.message)||e.status===422){
   status.textContent="Код не подошёл. Проверь цифры в последнем письме.";mailCode.select();
  }else if(e.status===429)status.textContent="Слишком много попыток. Подожди или начни вход заново.";
  else status.textContent="Не удалось проверить код. Можно попробовать ещё раз.";
 }finally{
  mailBusy=false;mailBack.disabled=false;
  if(mailForm&&!mailForm.hidden)mailVerify.disabled=!mailStep||Date.now()>=step.until;
 }
};
$("team-reload").onclick=()=>void dashboard();
form.onsubmit=async e=>{
 e.preventDefault();
 if(token){restore();return;}
 if(reservedOwner()){location.assign(ownerPage.href);return;}
 if(!nonce||mailStep)return;
 const reset=mode==="reset",wasLogin=mode==="login",password=$("team-password").value;
 const upgrading=mode==="login"&&passwordTools?.mode==="upgrade";
 const newValue=upgrading?passwordTools.next.value:password;
 if((upgrading||mode!=="login")&&window.FreemanPasswords&&!window.FreemanPasswords.strong(newValue,$("team-login").value.trim())){
  status.textContent=window.FreemanPasswords.hint;return;
 }
 if(upgrading&&newValue!==passwordTools.repeat.value){status.textContent="Новые пароли не совпадают.";return;}
 if(reset&&password!==$("team-new-confirm").value){status.textContent="Новые пароли не совпадают.";return;}
 const saved=nonce;nonce="";$("team-enter").disabled=true;$("team-switch").disabled=true;$("team-forgot").disabled=true;
 try{
  const data={login:$("team-login").value,password,nonce:saved,answer:$("team-answer").value};
  const device=wasLogin?loginDevice():window.freemanDeviceProof?.();if(device)data.device=device;
  if(upgrading){data.newPassword=newValue;data.confirmPassword=passwordTools.repeat.value;}
  if(reset){data.resetCode=$("team-reset-code").value;data.confirmPassword=$("team-new-confirm").value;}
  else if(mode==="register")data.name=$("team-name").value;
  const r=await request(reset?"reset-password":mode,{data});
  if(wasLogin&&r.state==="email_code_required"){showMailStep(r,device,data.login);return;}
  if(reset&&!r.token&&(r.state==="password_reset"||r.state==="password_reset_login_required"||r.requiresLogin===true||r.password_reset===true)){
   changeMode("login");status.textContent="Пароль изменён, старые сеансы завершены. Войди заново с новым паролем.";return;
  }
  if(!/^[a-f0-9]{64}$/.test(r.token||""))throw Error("invalid_session_response");
  await saveSession(r.token,$("team-remember")?.getAttribute("aria-pressed")==="true");
  saveIdentifier(data.login);$("team-password").value="";$("team-new-confirm").value="";$("team-reset-code").value="";
  mode="login";renderMode();
  status.textContent=reset?"Пароль изменён. Другие сеансы завершены.":upgrading?"Пароль изменён.":"";await dashboard({openAdmin:wasLogin});
 }catch(error){
  if(error.status===409&&error.message==="password_upgrade"){
   if(passwordTools?.mode!=="upgrade")passwordTools?.set("upgrade");
   status.textContent="Старый пароль слишком простой. Задай новый и повтори вход с цифрами с новой картинки.";
  }else if(["login_email_unverified","staff_email_unverified","email_unverified"].includes(error.message))status.textContent="Для входа администратора нужна подтверждённая почта. Если доступа к аккаунту больше нет, обратись к владельцу.";
  else if(["login_mail_unavailable","email_worker_unavailable","mail_not_configured"].includes(error.message))status.textContent="Почтовая служба сейчас не отвечает. Вход без кода не выполнен. Попробуй позже.";
  else if(error.status===422&&error.message==="weak_password")status.textContent=window.FreemanPasswords?.hint||"Новый пароль слишком простой.";
  else status.textContent=message(error,reset?"Не удалось сменить пароль.":"Не удалось войти или создать аккаунт.");
  void challenge();
 }
 finally{$("team-switch").disabled=false;$("team-forgot").disabled=false;}
};
window.addEventListener("storage",event=>{
 if(event.key!==accessKey)return;
 if(token&&event.oldValue===token&&event.newValue!==token)leave();
 if(!token){const saved=readSession(localStorage);if(saved){token=saved;try{sessionStorage.setItem(accessKey,saved);}catch{}restore();}}
});
if(helperMode){
 let checking=false;
 async function recheckPanel(){
  const session=token;
  if(!session||work.hidden||checking||document.hidden)return;
  checking=true;
  try{
   const {account}=await request("me",{team:session});
   if(token!==session)return;
   if(permissions(account).length===0){leaveRestrictedPanel();return;}
   if(effectiveRightsSignature(account)!==renderedRights){area.hidden=true;await dashboard();}
  }catch(e){
   if(e.status===401&&token===session)leave("Сеанс закончился. Войди снова.");
  }finally{checking=false;}
 }
 window.addEventListener("pageshow",event=>{if(event.persisted)void recheckPanel();});
 window.addEventListener("freeman-server-restored",()=>{void recheckPanel();});
 window.addEventListener("online",()=>{void recheckPanel();});
 setInterval(()=>{if(!document.hidden)void recheckPanel();},30000);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)void recheckPanel();});
}
function restoreOnRecovery(){
 if(document.hidden)return;
 if(!token){if(!nonce&&!mailStep&&!form.hidden)void challenge();return;}
 if(!work.hidden)return;
 if(restoringTeam)restoreAgain=true;else void restore();
}
window.addEventListener("online",restoreOnRecovery);
window.addEventListener("freeman-server-restored",restoreOnRecovery);
document.addEventListener("visibilitychange",restoreOnRecovery);
window.addEventListener("freeman-session-invalidated",event=>{if(event.detail?.mode==="team"&&token)leave("Сеанс закончен в другой вкладке.");});
renderMode();if(token)restore();else void challenge();
})();
})();
