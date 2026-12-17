(()=>{
 "use strict";
 const kinds=[["like","👍","Нравится"],["love","❤️","Сердце"],["laugh","😂","Смешно"]];
 const validId=id=>typeof id==="string"&&/^[1-9][0-9]{0,17}$/.test(id);
 const button=(caption,title,fn)=>{const b=document.createElement("button");b.type="button";b.className="chat-mini";b.textContent=caption;b.setAttribute("aria-label",title);b.onclick=fn;return b;};
 function create(o){
  let rows=new Map(),values=new Map(),active=null,fetcher=null,checked=0,stamp="",scheduled=false,serial=0;
  const pending=new Map();
  function close(focus=false){
   if(!active)return;const {menu,trigger}=active;active=null;menu.hidden=true;trigger.setAttribute("aria-expanded","false");
   if(focus&&trigger.isConnected)trigger.focus({preventScroll:true});
  }
  function reset(){
   serial++;fetcher?.abort();fetcher=null;checked=0;stamp="";scheduled=false;close();
   for(const c of pending.values())c.abort();pending.clear();rows.clear();values.clear();
  }
  function sync(){
   const allowed=o.canWrite();if(!allowed)close();
   for(const [id,v] of rows){
    const disabled=!allowed||pending.has(id);
    v.trigger.disabled=disabled;for(const b of v.wrap.querySelectorAll("button"))b.disabled=disabled;
   }
  }
  function loadValues(list,ids){
   const allow=new Set(ids),mapped=new Map();
   for(const r of Array.isArray(list)?list:[]){
    if(!allow.has(r?.id)||!kinds.some(k=>k[0]===r.emoji)||!Number.isSafeInteger(r.count)||r.count<1)continue;
    if(!mapped.has(r.id))mapped.set(r.id,new Map());
    mapped.get(r.id).set(r.emoji,{count:r.count,mine:r.mine===true});
   }
   for(const id of ids){if(mapped.has(id))values.set(id,mapped.get(id));else values.delete(id);paint(id);}
  }
  function paint(id){
   const view=rows.get(id);if(!view)return;
   const status=values.get(id)||new Map();
   const mark=JSON.stringify(kinds.map(([key])=>status.get(key)||null));
   if(view.mark===mark)return;view.mark=mark;
   for(const [key,_,name] of kinds){
    const pressed=status.get(key)?.mine===true,b=view.options.get(key);b?.setAttribute("aria-pressed",String(pressed));
    if(b)b.title=pressed?"Снять реакцию «"+name+"»":name;
   }
   const chipButtons=kinds.flatMap(([key,symbol,name])=>{
    const r=status.get(key);if(!r)return [];
    const b=button(symbol+" "+r.count,name+" · "+r.count,()=>set(id,key,view.trigger));b.dataset.reactionChip=key;
    b.setAttribute("aria-pressed",String(r.mine));return [b];
   });
   const focus=document.activeElement?.dataset?.reactionChip;
   const restore=Boolean(focus&&view.chips.contains(document.activeElement));
   view.chips.replaceChildren(...chipButtons);view.chips.hidden=!chipButtons.length;
   if(restore)(chipButtons.find(b=>b.dataset.reactionChip===focus)||view.trigger).focus({preventScroll:true});
  }
  function mount(message,id){
   const meta=message.querySelector(".meta");if(!meta||!validId(id))return null;
   const trigger=button("☺＋","Добавить реакцию",()=>{
    const view=rows.get(id);if(!view||!o.canWrite()||pending.has(id))return;
    if(active===view){close(true);return;}
    close();active=view;view.menu.hidden=false;view.trigger.setAttribute("aria-expanded","true");
    view.menu.querySelector("button")?.focus({preventScroll:true});
   });
   trigger.classList.add("chat-reaction-trigger");trigger.setAttribute("aria-expanded","false");
   const wrap=document.createElement("div");wrap.className="chat-reaction-zone";
   const chips=document.createElement("div");chips.className="chat-reaction-chips";chips.hidden=true;
   const menu=document.createElement("div");menu.id="chat-reaction-menu-"+id;menu.className="chat-reaction-options";menu.hidden=true;menu.setAttribute("role","group");menu.setAttribute("aria-label","Выбрать реакцию");
   trigger.setAttribute("aria-controls",menu.id);
   const options=new Map();
   for(const [key,symbol,name] of kinds){const b=button(symbol,name,()=>set(id,key,trigger));options.set(key,b);menu.append(b);}
   wrap.append(chips,menu);message.append(wrap);meta.append(trigger);
   const view={message,trigger,wrap,chips,menu,options,mark:""};
   rows.set(id,view);paint(id);return view;
  }
  function update(visible){
   for(const [id,v] of rows)if(visible.get(id)!==v.message){if(active===v)close();rows.delete(id);}
   for(const [id,el] of visible)if(!rows.has(id))mount(el,id);
   for(const id of values.keys())if(!visible.has(id))values.delete(id);
   sync();
   if(!scheduled){const gen=serial;scheduled=true;queueMicrotask(()=>{if(gen!==serial)return;scheduled=false;load();});}
  }
  async function load(){
   if(!o.canRead()||document.hidden||!rows.size||pending.size)return;
   const ids=[...rows.keys()].slice(-50),key=ids.join(","),gen=serial;
   if(key===stamp&&(fetcher||Date.now()-checked<10000))return;
   fetcher?.abort();const c=new AbortController();fetcher=c;stamp=key;
   const timer=setTimeout(()=>c.abort(),5000);
   try{
    const r=await o.get(ids,c.signal);if(!r.ok)return;
    const data=await r.json();if(c.signal.aborted||gen!==serial||!o.canRead())return;
    loadValues(data.reactions,ids);checked=Date.now();sync();
   }catch{}finally{clearTimeout(timer);if(fetcher===c)fetcher=null;}
  }
  async function set(id,key,trigger){
   if(!o.canWrite()||pending.has(id))return;
   const gen=serial,c=new AbortController(),next=values.get(id)?.get(key)?.mine?null:key;
   fetcher?.abort();fetcher=null;pending.set(id,c);sync();
   let restore=false;const timer=setTimeout(()=>c.abort(),7000);
   try{
    const r=await o.set(id,next,c.signal);if(gen!==serial)return;
    if(!r.ok){o.report(r.status===404?"Это сообщение больше недоступно.":"Не удалось изменить реакцию.");return;}
    const data=await r.json();if(gen!==serial||!o.canRead())return;
    loadValues(data.reactions,[id]);close();restore=true;
   }catch{if(gen===serial)o.report("Не удалось подтвердить реакцию. Обнови чат перед повтором.");}
   finally{clearTimeout(timer);if(pending.get(id)===c)pending.delete(id);if(gen===serial){sync();if(restore&&trigger?.isConnected)trigger.focus({preventScroll:true});checked=0;void load();}}
  }
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&active){e.preventDefault();close(true);}});
  document.addEventListener("click",e=>{if(active&&!active.menu.contains(e.target)&&!active.trigger.contains(e.target))close();});
  return {update,reset,sync,invalidate(){checked=0;}};
 }
 window.FreemanChatReactions={create};
})();