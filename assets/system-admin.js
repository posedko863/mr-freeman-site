(async()=>{
"use strict";
if(location.origin!=="https://posedko863.github.io")return;
const by=id=>document.getElementById("system-"+id),work=by("work"),status=by("status"),login=by("login");
const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-system",apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb",sessionKey="freeman-owner-admin-window-v1";
const names={"system-access":"Защита системных данных","system-schedule":"Целостность расписания мониторинга","backup-copy":"Наличие и структура резервной копии",website:"Сайт GitHub Pages",backend:"Основной сервер","backup-api":"Резервный адрес",database:"База данных","owner-protection":"Серверная защита владельца","freeman-content-backup":"Резервное копирование","freeman-discussion-restore":"Восстановление обсуждений","freeman-network-prune":"Сетевые ограничения","freeman-publish-diary":"Автопубликация дневника","freeman-team-expiry":"Истечение сеансов","freeman-team-reset-expiry":"Истечение кодов сброса","freeman-system-push-fast":"Фоновая отправка push","push-backlog":"Очередь системных уведомлений"};
const authActions={login:"Вход","reset-password":"Сброс пароля","login-email-verify":"Проверка почтового кода",register:"Регистрация"};
const authCauses={input:"Некорректные данные формы",weak_password:"Новый пароль не соответствует требованиям",verification:"Не пройдена CAPTCHA",account_not_matched:"Логин или сеанс проверки не найден",account_blocked:"Аккаунт заблокирован",no_active_reset:"Нет выданного ключа сброса",reset_expired:"Ключ сброса истёк",reset_attempt_limit:"Исчерпан лимит проверки ключа",reset_rejected:"Ключ сброса не принят",login_attempt_limit:"Достигнут лимит попыток входа",credentials_rejected:"Учётные данные не приняты",password_upgrade:"Требуется обновить слабый пароль",session_active:"Открыт другой сеанс",network_blocked:"Сеть заблокирована",rate:"Слишком много запросов",mail_rate:"Лимит почтовых кодов",email_unverified:"Почта не подтверждена",mail_not_configured:"Почтовый сервер недоступен",email_code_device:"Код запрошен с другого устройства или недоступен маркер",mail_not_sent:"Код ещё не отправлен",email_code_invalid:"Неверный почтовый код",email_code_expired:"Код истёк или больше не действует",login_taken:"Логин занят",unavailable:"Серверная ошибка"};
const governanceLabels={self_delegation:"Самостоятельное повышение прав",protected_peer:"Изменение защищённого администратора",owner_ceiling:"Превышение разрешённого уровня",system_write:"Изменение настроек системы"};
const labels={incident:"Сбой",recovery:"Восстановление",warning:"Предупреждение администрации",settings:"Настройка"};
const date=new Intl.DateTimeFormat("ru-RU",{dateStyle:"short",timeStyle:"medium"});
const fmt=v=>{const d=new Date(v);return v&&Number.isFinite(d.getTime())?date.format(d):"—"};
const make=(t,v,cls)=>{const n=document.createElement(t);if(v!==undefined)n.textContent=v;if(cls)n.className=cls;return n;};
const session=()=>{try{const v=sessionStorage.getItem(sessionKey)||"";return /^[a-f0-9]{64}$/.test(v)?v:"";}catch{return "";}};
let current="",busy=false,epoch=0,lastData=null;
function hide(message,showLogin=true){epoch++;current="";lastData=null;work.hidden=true;login.hidden=!showLogin;status.textContent=message;for(const k of ["services","events","history","warning-list","error-list","recovery-list","auth-errors","denial-list","governance-list","push-list"])by(k).replaceChildren();}
function liText(s){return make("li",s);}
function list(id,rows,empty){by(id).replaceChildren(...(rows.length?rows:[liText(empty)]));}
function time(v){const n=make("time",fmt(v));if(v)n.dateTime=v;return n;}
async function renderDeviceTest(d){
 const node=by("push-device"),test=(d.pushDeliveries||[]).find(x=>x.kind==="test"),turn=epoch,token=current;
 node.textContent=test?"На этом устройстве получение последнего теста пока не подтверждено.":"Фоновая проверка на этом устройстве ещё не выполнялась.";
 if(!test)return;
 try{
  const cache=await caches.open("freeman-system-push-diagnostic-v1");
  const r=await cache.match(new URL("/mr-freeman-site/__system_push_diagnostic__",location.origin));
  const receipt=r?await r.json():null;
  if(turn!==epoch||current!==token||session()!==token||work.hidden||lastData!==d)return;
  if(receipt?.id!==test.id||!Number.isFinite(receipt.received_at))return;
  const result={created:"Браузер создал уведомление.",blocked:"Браузеру не удалось создать уведомление.",expired:"Сообщение получено после окончания срока доставки."}[receipt.result];
  if(!result)return;
  node.textContent="Получено этим устройством: "+fmt(receipt.received_at)+". "+(receipt.visible===false?"Страница не была видна. ":receipt.visible===true?"Страница была видна. ":"Видимость страницы неизвестна. ")+result;
  const seconds=(receipt.received_at-Date.parse(test.created_at))/1000;
  if(Number.isFinite(seconds)&&seconds>=0)node.textContent+=" Примерно "+seconds.toFixed(1)+" с от постановки теста в очередь (включая задержку; зависит от часов устройства).";
  node.textContent+=" Блокировка экрана не определяется.";
 }catch{}
}
function render(d){
 if(!Array.isArray(d.checks)||!Array.isArray(d.events)||!d.control)throw Error("Invalid response");
 lastData=d;work.hidden=false;login.hidden=true;
 const currentTime=Date.parse(d.control.server_now),lastTick=Date.parse(d.control.last_tick),stale=!Number.isFinite(lastTick)||currentTime-lastTick>11*60000;
 const checks=new Map(d.checks.filter(x=>typeof x.name==="string").map(x=>[x.name,x]));
 // New backend checks must not be omitted or make a healthy panel show 16/14.
 const namesAndChecks=[...new Set([...Object.keys(names),...checks.keys()])];
 const incidents=[...checks.values()].filter(x=>x.incident).length,good=namesAndChecks.filter(id=>checks.get(id)?.healthy===true).length,all=namesAndChecks.length;
 by("health").textContent=stale?"Мониторинг не отвечает вовремя":incidents?"Обнаружены сбои":good===all?"Все проверки в норме":"Ожидаются проверки или повторные попытки";
 by("health").dataset.state=stale||incidents?"bad":good===all?"ok":"pending";by("health").className="system-state";
 by("updated").textContent="Последний цикл: "+fmt(d.control.last_tick)+" · время твоего устройства";
 by("good").textContent=good+"/"+all;by("incidents").textContent=String(incidents);by("unread").textContent=String(d.unread??0);
 by("services").replaceChildren(...namesAndChecks.map(id=>{const label=Object.hasOwn(names,id)?names[id]:id;
  const c=checks.get(id),n=make("div",undefined,"system-service"),state=make("p",!c?"Ожидается":c.healthy?"В норме":c.incident?"Сбой":"Повторная проверка","system-state");
  state.dataset.state=!c?"pending":c.healthy?"ok":c.incident?"bad":"pending";
  n.append(make("strong",label),state,make("p",c?.detail||"Первый результат ещё не получен"),make("p",fmt(c?.last_checked),"meta"));return n;
 }));
 const enabled=d.control.recovery_enabled===true;
 by("recovery-rule").setAttribute("aria-pressed",String(enabled));
 by("recovery-rule").textContent=enabled?"Автовосстановление включено":"Автовосстановление выключено";
 by("recovery-note").textContent=enabled?"Монитор продолжает безопасные повторные попытки при подтверждённых пропусках.":"Контроль работает; изменения и повторные попытки приостановлены.";
 list("recovery-list",(d.recoveries||[]).map(x=>{const n=make("li",x.outcome==="created"?"Копия создана":x.outcome==="already_exists"?"Копия уже существовала":"Попытка не удалась");n.append(time(x.attempted_at),make("p",x.detail),make("span","Дата копии UTC: "+x.backup_day,"meta"));return n;}),"Восстановление пока не понадобилось.");
 by("auth-total").textContent=String(d.auth_total??0);
 list("auth-errors",(d.authFailures||[]).map(x=>{const n=make("li",(x.login?"@"+x.login:"Аккаунт не определён")+" · "+(authActions[x.action]||"Авторизация"));n.append(make("p",(authCauses[x.cause]||"Не удалось выполнить запрос")+" · "+x.attempts+" попыток"),time(x.last_seen));return n;}),"Новых зафиксированных отказов пока нет.");
 const pushEnabled=d.control.system_push_enabled===true;
 by("push-eligible").textContent=String(d.pushInfo?.eligible??0);
 by("push-state").textContent=d.pushInfo?.allowed===true?"Включена":pushEnabled?"Приостановлена политикой":"Отключена";
 by("push-rule").setAttribute("aria-pressed",String(pushEnabled));
 by("push-rule").textContent=pushEnabled?"Отключить системные push":"Включить системные push";
 const pushKinds={test:"Тест",incident:"Сбой",recovery:"Восстановление",warning:"Предупреждение"};
 const pushStates={queued:"В очереди (плановая или повторная отправка)",leased:"Запланировано",sending:"Отправляется",accepted:"Принято push-провайдером",no_subscription:"Нет активной подписки",failed:"Доставка не подтверждена",paused:"Приостановлено",expired:"Истёк срок доставки"};
 list("push-list",(d.pushDeliveries||[]).map(x=>{const n=make("li",(pushKinds[x.kind]||"Система")+" · "+(pushStates[x.state]||"Ожидание"));const elapsed=x.finished_at?(Date.parse(x.finished_at)-Date.parse(x.created_at))/1000:NaN;if(Number.isFinite(elapsed)&&elapsed>=0&&x.state==="accepted")n.append(make("span","До ответа провайдера: "+elapsed.toFixed(1)+" с","meta"));n.append(time(x.created_at),make("span","Попыток: "+x.attempts+(x.eligible==null?"":" · принято: "+(x.accepted??0)+"/"+x.eligible),"meta"));return n;}),"Уведомлений для доставки пока нет.");
 void renderDeviceTest(d);
 const policyEnabled=d.control.governance_warning_enabled===true;
 by("governance-denials").textContent=String(d.governanceCounts?.denials??0);
 by("governance-warnings").textContent=String(d.governanceCounts?.warnings??0);
 by("governance-rule").setAttribute("aria-pressed",String(policyEnabled));
 by("governance-rule").textContent=policyEnabled?"Предупреждения включены":"Предупреждения выключены";
 by("governance-note").textContent=policyEnabled?"Подтверждённые повторные отказы вызывают предупреждение.":"Журналирование и защитные ограничения продолжают работать.";
 list("denial-list",(d.governanceDenials||[]).map(x=>{const n=make("li",(x.actor_login?"@"+x.actor_login:"Аккаунт удалён")+" · "+(governanceLabels[x.rule]||"Защищённое действие"));n.append(time(x.created_at));if(x.target_login)n.append(make("span","Цель: @"+x.target_login,"meta"));return n;}),"Подтверждённых отказов пока нет.");
 list("governance-list",(d.governanceWarnings||[]).map(x=>{const n=make("li",(x.login?"@"+x.login:"Аккаунт удалён")+" · "+(governanceLabels[x.rule]||"Защищённое действие"));n.append(time(x.created_at),make("span",x.read?"Прочитано администратором":"Не прочитано","meta"));return n;}),"Предупреждений пока нет.");
 const counts=d.counts||{};by("actions").textContent=String((counts.chat_actions??0)+(counts.discussion_actions??0));by("errors").textContent=String(counts.errors??0);by("warnings").textContent=String(counts.warnings??0);
 by("extra").textContent="Действия в связи с администрацией: "+(counts.staff_actions??0)+" · делегирование ролей: "+(counts.role_changes??0);
 by("rule").setAttribute("aria-pressed",String(d.warning_enabled===true));by("rule").textContent=d.warning_enabled?"Предупреждения включены":"Предупреждения отключены";by("rule-note").textContent=d.warning_enabled?"Правило активно.":"Отключена только выдача предупреждений, не защита владельца.";
 list("warning-list",(d.warnings||[]).map(x=>{const n=make("li",x.login?"@"+x.login:"Аккаунт недоступен");n.append(time(x.created_at),make("span",x.read?"Прочитано администратором":"Не прочитано","meta"));return n;}),"Предупреждений нет.");
 list("error-list",(d.commandErrors||[]).map(x=>liText(x.source+" · "+x.error_code+" — "+x.count)),"Ошибок нет.");
 list("events",d.events.map(x=>{const n=make("li");n.dataset.unread=String(!x.read);n.append(make("strong",labels[x.kind]||"Событие"),make("p",x.label),time(x.created_at));
 if(!x.read){const b=make("button","Прочитано","secondary");b.type="button";b.onclick=()=>void request({action:"ack",id:x.id});n.append(b);}return n;}),"Новых событий пока нет.");
 list("history",(d.history||[]).map(x=>{const n=make("li",(names[x.name]||x.name)+" · "+(x.healthy?"В норме":"Ошибка"));n.append(time(x.checked_at),make("span",x.detail,"meta"));return n;}),"История пока пуста.");
}
async function request(body){
 if(busy||document.hidden)return;
 const token=session();if(!token){hide("Раздел доступен только владельцу сайта.");return;}
 if(current&&current!==token)hide("Проверяем новый сеанс…",false);
 current=token;const turn=epoch;busy=true;by("check").disabled=by("rule").disabled=by("recovery-rule").disabled=by("governance-rule").disabled=by("push-rule").disabled=by("push-test").disabled=by("push-now").disabled=true;
 if(body)status.textContent="Выполняем запрос…";
 try{
  const headers={apikey,"x-moderator-key":token};if(body)headers["Content-Type"]="application/json";
  const r=await (window.freemanServerFetch||fetch)(endpoint,{method:body?"POST":"GET",headers,body:body?JSON.stringify(body):undefined,credentials:"omit",redirect:"error",cache:"no-store",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});
  if(turn!==epoch||session()!==token)return;
  if([401,403].includes(r.status)){hide("Сеанс владельца не подтверждён. Войди снова.");return;}
  if(!r.ok)throw Error();
  const d=await r.json();if(turn!==epoch||session()!==token)return;
  render(d);status.textContent=body?.action==="check"?(d.started?"Проверка запущена. Сетевой результат появится в следующем цикле.":"Проверка уже запускалась недавно. Подожди минуту."):body?.action==="push-test"?(d.pushQueued?(d.pushDelaySeconds===0?"Мгновенный тест в очереди отправки.":"Фоновый тест поставлен в очередь на 10 секунд. Сверни сайт или заблокируй экран."):"Тест недоступен: настройка отключена или тест недавно отправлялся."):body?"Настройка или действие сохранены.":"";
 }catch{if(turn===epoch){if(!lastData)work.hidden=true;status.textContent="Сервер не ответил. Данные могут быть устаревшими; повторим проверку.";}}
 finally{busy=false;by("check").disabled=by("rule").disabled=by("recovery-rule").disabled=by("governance-rule").disabled=by("push-rule").disabled=by("push-test").disabled=by("push-now").disabled=false;}
}
by("check").onclick=()=>void request({action:"check"});
by("rule").onclick=()=>{if(!lastData)return;const enabled=!lastData.warning_enabled;if(confirm(enabled?"Включить автоматические предупреждения?":"Отключить автоматические предупреждения? Защита решений владельца продолжит действовать."))void request({action:"warning-rule",enabled});};
by("recovery-rule").onclick=()=>{if(!lastData)return;const enabled=lastData.control.recovery_enabled!==true;if(confirm(enabled?"Включить безопасное создание пропущенных копий?":"Приостановить автовосстановление? Мониторинг продолжится."))void request({action:"recovery-rule",enabled});};
by("governance-rule").onclick=()=>{if(!lastData)return;const enabled=lastData.control.governance_warning_enabled!==true;if(confirm(enabled?"Включить предупреждения за превышение полномочий?":"Отключить предупреждения? Защита и журнал продолжат работать."))void request({action:"governance-rule",enabled});};
by("push-rule").onclick=()=>{if(!lastData)return;const enabled=lastData.control.system_push_enabled!==true;if(confirm(enabled?"Включить системные push?":"Отключить только системные push? Уведомления в панели останутся."))void request({action:"push-rule",enabled});};
by("push-test").onclick=()=>{if(lastData&&confirm("Отправить фоновый тест через 10 секунд? После подтверждения очереди сразу заблокируй экран."))void request({action:"push-test",delay_seconds:10});};
by("push-now").onclick=()=>{if(lastData&&confirm("Отправить тестовое уведомление сейчас?"))void request({action:"push-test",delay_seconds:0});};
window.addEventListener("freeman-session-invalidated",e=>{if(e.detail?.mode==="owner")hide("Сеанс завершён.");});
for(const event of ["online","freeman-server-restored","pageshow","storage"])window.addEventListener(event,()=>{if(!session())hide("Сеанс владельца не найден.");else void request();});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)void request();});
await window.FreemanSessionVault?.ready;void request();setInterval(()=>void request(),30000);
})();

