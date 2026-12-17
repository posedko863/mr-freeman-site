(()=>{
 "use strict";
 const isId=id=>typeof id==="string"&&/^[1-9][0-9]{0,17}$/.test(id);
 const compare=(a,b)=>a===b?0:!a?-1:!b?1:a.length-b.length||(a<b?-1:1);
 const label=n=>n+(n%100>=11&&n%100<=14?" новых сообщений":n%10===1?" новое сообщение":n%10>=2&&n%10<=4?" новых сообщения":" новых сообщений");
 function create(list){
  const toolbar=document.createElement("div");toolbar.className="chat-unread-toolbar";toolbar.hidden=true;
  const jump=document.createElement("button");jump.type="button";jump.className="chat-mini";toolbar.append(jump);list.before(toolbar);
  const marker=document.createElement("div");marker.className="chat-unread-divider";marker.textContent="Новые сообщения";
  let key="",cursor="",boundary="",rows=[],seen=new Set(),frame=0,initial=false,first=null;
  const el=id=>Array.from(list.children).find(x=>x.dataset.messageId===id);
  function stored(k){try{const raw=localStorage.getItem(k);return raw==="0"||isId(raw)?raw:"";}catch{return "";}}
  function save(id){
   if(compare(id,cursor)<=0)return;
   const peer=stored(key);cursor=compare(peer,id)>0?peer:id;
   if(compare(cursor,peer)>0)try{localStorage.setItem(key,cursor);}catch{}
  }
  function reset(){
   if(frame)cancelAnimationFrame(frame);frame=0;key="";cursor="";boundary="";rows=[];seen.clear();initial=false;first=null;marker.remove();toolbar.hidden=true;
  }
  function refresh(){
   const unread=rows.filter(id=>compare(id,cursor)>0);
   first=unread[0]||null;
   if(!boundary&&first)boundary=first;
   const divider=boundary&&rows.find(id=>compare(id,boundary)>=0);
   const row=divider&&el(divider);
   if(row){if(marker.parentElement!==row)row.prepend(marker);}
   else marker.remove();
   toolbar.hidden=!first;
   if(first)jump.textContent=label(unread.length)+" ↓";
  }
  function go(id,focus=false){
   const row=el(id);if(!row)return;
   const top=list.scrollTop+row.getBoundingClientRect().top-list.getBoundingClientRect().top-list.clientTop;
   list.scrollTo({top,behavior:"instant"});
   if(focus){row.tabIndex=-1;row.focus({preventScroll:true});}
  }
  function check(){
   frame=0;if(!key||!rows.length||document.hidden||!list.clientHeight||!cursor)return;
   const r=list.getBoundingClientRect(),top=Math.max(r.top,0),bottom=Math.min(r.bottom,window.innerHeight);
   if(bottom<=top)return;
   const children=new Map(Array.from(list.children).map(node=>[node.dataset.messageId,node]));
   for(const id of rows){
    if(compare(id,cursor)<=0)continue;
    const b=children.get(id)?.getBoundingClientRect();if(!b)continue;
    const overlap=Math.min(b.bottom,bottom)-Math.max(b.top,top);
    if(overlap>=Math.min(34,b.height*.65))seen.add(id);
   }
   let next=cursor;
   for(const id of rows){
    if(compare(id,cursor)<=0){seen.delete(id);continue;}
    if(!seen.has(id))break;
    seen.delete(id);next=id;
   }
   if(next!==cursor){save(next);refresh();}
  }
  function schedule(){if(!frame&&key&&!document.hidden)frame=requestAnimationFrame(check);}
  function draw(scope,messages,{preferLink=false}={}){
   if(!scope){reset();return;}
   if(key!==scope){reset();key=scope;cursor=stored(key);}
   rows=messages.filter(row=>isId(row.id)&&!row.deleted_by_author).map(row=>row.id).sort(compare);
   const existing=new Set(rows);for(const id of seen)if(!existing.has(id))seen.delete(id);
   if(!rows.length){if(!cursor)save("0");initial=true;refresh();return;}
   const firstDraw=!initial;initial=true;
   // A first visit starts at the current history, not with the entire chat marked new.
   if(!cursor)save(rows[rows.length-1]);
   refresh();
   if(firstDraw&&first&&!preferLink){go(first);sampleNow();}
   schedule();
  }
  function sampleNow(){if(frame)cancelAnimationFrame(frame);check();}
  jump.onclick=()=>{if(first){go(first,true);sampleNow();}schedule();};
  list.addEventListener("scroll",schedule,{passive:true});
  document.addEventListener("visibilitychange",schedule);
  document.addEventListener("focusin",schedule);
  window.addEventListener("resize",schedule,{passive:true});
  window.addEventListener("storage",e=>{
   if(!key||e.key!==key||(e.newValue!=="0"&&!isId(e.newValue))||compare(e.newValue,cursor)<=0)return;
   cursor=e.newValue;refresh();schedule();
  });
  return {draw,reset};
 }
 window.FreemanChatUnread={create};
})();