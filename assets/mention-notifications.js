(() => {
  "use strict";
  if(location.origin!=="https://posedko863.github.io")return;
  const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/diary-comments?action=notifications";
  const apiKey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
  const ownerKey="freeman-owner-admin-window-v1", id=/^[1-9][0-9]{0,17}$/;
  const node=(tag,value)=>{const el=document.createElement(tag);if(value)el.textContent=value;return el;};
  const mounts=new WeakMap();
  const date=new Intl.DateTimeFormat("ru-RU",{dateStyle:"short",timeStyle:"short"});
  window.freemanMentionInbox=(host,mode,token)=>{
    if(!host)return;
    if(!/^[a-f0-9]{64}$/.test(token||"")||!["owner","team"].includes(mode)){
      mounts.delete(host);host.replaceChildren();host.hidden=true;return;
    }
    const old=mounts.get(host);
    if(old?.token===token){if(!old.open()&&Date.now()-old.last>30000)void old.load();return;}
    const state={token};mounts.set(host,state);
    const current=()=>mounts.get(host)===state&&host.isConnected;
    const headers={apikey:apiKey,[mode==="owner"?"x-moderator-key":"x-team-token"]:token};
    const details=node("details"),summary=node("summary","Уведомления"), status=node("p"),list=node("ul"),refresh=node("button","Обновить");
    refresh.type="button";status.setAttribute("role","status");
    const settings=node("a","Настройки push в профиле");
    const profile=new URL(mode==="owner"?"admin.html":"team.html",location.href);
    if(mode==="owner")profile.searchParams.set("mode","owner");
    profile.hash="profile-push";settings.href=profile.href;
    details.append(summary,status,list,refresh,settings);host.replaceChildren(details);host.classList.add("mention-inbox");host.hidden=false;
    let run=0;
    async function load(){
      const seq=++run;state.last=Date.now();
      refresh.disabled=true;
      try{
        const r=await (window.freemanServerFetch||fetch)(endpoint,{headers,credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(8000)});
        if(!current()||seq!==run)return;
        if(r.status===401){window.freemanMentionInbox(host);return;}
        if(!r.ok)throw Error();
        const {notifications}=await r.json();if(!current()||seq!==run)return;
        if(!Array.isArray(notifications))throw Error();
        const rows=notifications.filter(x=>id.test(x.id)&&/^(?:diary-[1-9][0-9]{0,7}|photo-(?:[1-9]|1[012])|(?:post|photo)-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.test(x.entry)&&typeof x.sender==="string");
        const unread=rows.filter(x=>!x.read_at).length;
        summary.textContent="Уведомления"+(unread?" ("+unread+")":"");
        status.textContent=rows.length?"":"Пока никто тебя не упоминал.";
        list.replaceChildren(...rows.map(x=>{
          const li=node("li"),link=node("a",x.sender+" · Упоминание в комментарии");
          const url=new URL("./",location.href);url.searchParams.set("comment",x.id);if(x.entry.startsWith("photo-"))url.searchParams.set("photo",x.entry);url.hash=x.entry.startsWith("photo-")?"gallery":x.entry;link.href=url.href;
          const t=new Date(x.created_at);const stamp=node("small",(x.read_at?"":"Новое · ")+(Number.isFinite(t.valueOf())?date.format(t):""));
          li.append(link,stamp);
          if(!x.read_at){
            const mark=node("button","Прочитано");mark.type="button";mark.setAttribute("aria-label","Отметить прочитанным: "+x.sender);
            const read=async()=>{
              const r=await (window.freemanServerFetch||fetch)(endpoint+"&read="+encodeURIComponent(x.id),{method:"POST",headers,credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(3000)});
              if(!r.ok)throw Error();
            };
            mark.onclick=async()=>{mark.disabled=true;try{await read();if(current())await load();}catch{if(current()){mark.disabled=false;status.textContent="Не удалось отметить. Попробуй ещё раз.";}}};
            link.onclick=async event=>{
              if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
              event.preventDefault();
              try{await read();}catch{}finally{if(current())location.assign(link.href);}
            };
            li.append(mark);
          }
          return li;
        }));
      }catch{if(current()&&seq===run)status.textContent="Не удалось загрузить уведомления. Нажми «Обновить».";}
      finally{if(current()&&seq===run)refresh.disabled=false;}
    }
    state.load=load;state.open=()=>details.open;
    refresh.onclick=()=>void load();
    details.addEventListener("toggle",()=>{if(details.open)void load();});
    void load();
  };
  const ownerHost=document.getElementById("owner-mention-notifications"),ownerTabs=document.getElementById("admin-tabs");
  if(ownerHost&&ownerTabs){
    const sync=()=>{
      let token="";try{if(!ownerTabs.hidden)token=sessionStorage.getItem(ownerKey)||"";}catch{}
      window.freemanMentionInbox(ownerHost,"owner",token);
    };
    new MutationObserver(sync).observe(ownerTabs,{attributes:true,attributeFilter:["hidden"]});sync();window.addEventListener("pageshow",sync);
  }
})();
