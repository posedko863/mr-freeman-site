(()=>{
"use strict";
const room=document.getElementById("chat-room"),form=document.getElementById("chat-form");
const messages=document.getElementById("chat-messages"),dismiss=document.getElementById("chat-keyboard-dismiss");
if(!room||!form||!messages||!dismiss)return;
const vv=window.visualViewport,body=document.body;
let raf=0,dock=0,applied=0,lastWidth=0,fullHeight=0,keepLast=true;
const nearEnd=()=>messages.scrollHeight-messages.clientHeight-messages.scrollTop<=36;
const editable=()=>{const n=document.activeElement;return form.contains(n)&&n?.matches("textarea,input:not([readonly]):not([type=button]):not([type=submit]),[contenteditable=true]");};
function reset(){
 if(!applied)return;
 applied=0;dismiss.hidden=true;
 body.classList.remove("chat-keyboard-visible","chat-keyboard-overlay");
 body.style.removeProperty("--chat-keyboard-height");body.style.removeProperty("--chat-keyboard-top");
}
function update(){
 raf=0;
 if(room.hidden||document.hidden||Math.abs((vv?.scale??1)-1)>.025){reset();return;}
 const h=Math.round(vv?.height||window.innerHeight),width=Math.round(vv?.width||window.innerWidth);
 if(!Number.isFinite(h)||h<100)return;
 const active=editable(),layoutHeight=Math.max(window.innerHeight,document.documentElement.clientHeight);
 const overlay=layoutHeight-h>=80;
 if(!lastWidth||Math.abs(lastWidth-width)>60){lastWidth=width;fullHeight=active&&overlay?layoutHeight:h;}
 if(!active||h>fullHeight)fullHeight=h;
 const visible=active&&(fullHeight-h>=80||overlay);
 const stick=keepLast,was=applied;
 if(visible){
  applied=h;dismiss.hidden=false;
  body.classList.add("chat-keyboard-visible");
  body.classList.toggle("chat-keyboard-overlay",overlay);
  body.style.setProperty("--chat-keyboard-height",h+"px");
  body.style.setProperty("--chat-keyboard-top",Math.max(0,Math.round(vv?.offsetTop||0))+"px");
 }else reset();
 if(stick&&(visible||was)&&was!==applied){
  cancelAnimationFrame(dock);dock=requestAnimationFrame(()=>{if(!room.hidden&&keepLast)messages.scrollTop=messages.scrollHeight;});
 }
}
function schedule(){if(!raf)raf=requestAnimationFrame(update);}
dismiss.addEventListener("pointerdown",e=>e.preventDefault());
dismiss.addEventListener("click",()=>{if(editable())document.activeElement.blur();schedule();});
form.addEventListener("focusin",()=>{keepLast=nearEnd();schedule();});
form.addEventListener("focusout",schedule);
messages.addEventListener("scroll",()=>{keepLast=nearEnd();},{passive:true});
window.addEventListener("resize",schedule,{passive:true});
vv?.addEventListener("resize",schedule,{passive:true});
vv?.addEventListener("scroll",schedule,{passive:true});
document.addEventListener("visibilitychange",schedule);
if(typeof MutationObserver==="function")new MutationObserver(schedule).observe(room,{attributes:true,attributeFilter:["hidden"]});
schedule();
})();
