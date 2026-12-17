(()=>{
"use strict";
const room=document.getElementById("chat-room"),list=document.getElementById("chat-messages");
const form=document.getElementById("chat-form"),outer=document.getElementById("chat-fio-footer");
const drawer=document.getElementById("chat-fio");
if(!room||!list||!form||!outer||!drawer||typeof MutationObserver!=="function")return;
let mounted=false,touch=null,wheel=0,lastWheel=0,lastTop=0;
const setOpen=(value)=>{
 if(!mounted||drawer.open===value)return;
 const returnFocus=!value&&drawer.contains(document.activeElement);
 drawer.open=value;
 if(returnFocus)list.focus({preventScroll:true});
};
const endOfMessages=()=>list.scrollHeight-list.clientHeight-list.scrollTop<=6;
function sync(){
 const active=!room.hidden;
 if(active===mounted)return;
 touch=null;wheel=0;drawer.open=false;mounted=active;
 if(active){form.append(drawer);drawer.classList.add("chat-fio-mounted");outer.hidden=true;lastTop=list.scrollTop;}
 else{outer.append(drawer);drawer.classList.remove("chat-fio-mounted");outer.hidden=false;}
}
new MutationObserver(sync).observe(room,{attributes:true,attributeFilter:["hidden"]});
sync();
function area(target){if(drawer.contains(target))return "sheet";if(list.contains(target))return "messages";return "";}
function direction(delta,where,wasAtEnd){
 if(!mounted)return;
 if(delta>0&&where==="messages"&&wasAtEnd){setOpen(true);return;}
 if(delta<0&&(where==="messages"||(where==="sheet"&&drawer.scrollTop<=1)))setOpen(false);
}
function touchStart(e){
 if(!mounted||e.touches.length!==1||(e.target.closest?.("input,textarea,select,summary")))return;
 const where=area(e.target);if(!where)return;
 const p=e.touches[0];touch={id:p.identifier,x:p.clientX,y:p.clientY,where,atEnd:endOfMessages()};
}
function touchMove(e){
 if(!touch||e.touches.length!==1){touch=null;return;}
 const p=e.touches[0];if(p.identifier!==touch.id)return;
 const dy=touch.y-p.clientY,dx=touch.x-p.clientX;
 if(Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>24){touch=null;return;}
 if(Math.abs(dy)<34||Math.abs(dy)<Math.abs(dx)*1.25)return;
 direction(dy,touch.where,touch.atEnd);touch=null;
}
for(const target of [list,drawer]){
 target.addEventListener("touchstart",touchStart,{passive:true});
 target.addEventListener("touchmove",touchMove,{passive:true});
 target.addEventListener("touchend",()=>{touch=null;},{passive:true});
 target.addEventListener("touchcancel",()=>{touch=null;},{passive:true});
 target.addEventListener("wheel",e=>{
  if(!mounted||e.ctrlKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
  const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?list.clientHeight:1);
  const now=performance.now();if(now-lastWheel>180||Math.sign(dy)!==Math.sign(wheel))wheel=0;
  lastWheel=now;wheel+=dy;
  if(Math.abs(wheel)<24)return;
  direction(wheel,area(e.target),endOfMessages());wheel=0;
 },{passive:true});
}
list.addEventListener("scroll",()=>{
 const top=list.scrollTop;
 if(drawer.open&&lastTop-top>10)setOpen(false);
 lastTop=top;
},{passive:true});
list.addEventListener("keydown",e=>{
 if(e.target!==list)return;
 if((e.key==="End"||e.key==="PageDown")&&endOfMessages())setOpen(true);
 if(e.key==="ArrowUp"||e.key==="PageUp"||e.key==="Home")setOpen(false);
});
room.addEventListener("keydown",e=>{if(e.key==="Escape"&&drawer.open)setOpen(false);});
form.addEventListener("focusin",e=>{if(!drawer.contains(e.target))setOpen(false);});
})();
