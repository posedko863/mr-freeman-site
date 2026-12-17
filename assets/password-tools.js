(() => {
"use strict";
function strongPassword(value, login=""){
 if(typeof value!=="string"||[...value].length<16||value.length>128)return false;
 const raw=value.normalize("NFKC").toLowerCase(), compact=raw.replace(/[^\p{L}\p{N}]/gu,"");
 const principal=login.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
 const core=compact.replace(/^\d+|\d+$/g,"");
 if(new Set([...raw]).size<6||/^(.{1,5})\1{2,}$/u.test(raw)||/^\p{N}+$/u.test(compact))return false;
 const common=new Set(["password","passwordpassword","qwerty","qwertyqwerty","qwertyuiop","qwertyuiopasdfghjkl","пароль","парольпароль","йцукен","йцукенгшщз","letmein","letmeinletmein","administrator","administration","changeme","changemechangeme","iloveyou","iloveyouiloveyou","mrfreeman","freeman","welcome","welcomewelcome","correcthorsebatterystaple","p@ssw0rd"].map(x=>x.replace(/[^\p{L}\p{N}]/gu,"")));
 if(common.has(compact)||common.has(core)||principal&&[compact,core].includes(principal))return false;
 const sequence=/^(?:1234567890?|0123456789|0987654321|9876543210?|abcdefghijklmnopqrstuvwxyz|zyxwvutsrqponmlkjihgfedcba|qwertyuiopasdfghjklzxcvbnm)(?:[\d]*)$/u;
 return !sequence.test(compact);
}

const hint="Минимум 16 символов. Не используй логин, распространённые пароли и простые последовательности.";
const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const make=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el;};
const button=text=>{const b=make("button",text);b.type="button";b.className="secondary";return b;};
window.FreemanPasswords={
 hint,strong:strongPassword,
 mount(before,main,confirm){
  const box=make("fieldset");box.className="password-tools";box.hidden=true;
  box.append(make("legend","Новый пароль"),make("p",hint));
  const next=make("input"),repeat=make("input");
  for(const field of [next,repeat]){field.type="password";field.autocomplete="new-password";field.minLength=16;field.maxLength=128;}
  const label=make("label","Новый пароль"),relabel=make("label","Повтори новый пароль");
  label.append(next);relabel.append(repeat);
  const generate=button("Сгенерировать пароль"),copy=button("Скопировать пароль");
  const output=make("input");output.type="text";output.readOnly=true;output.setAttribute("aria-label","Сгенерированный пароль");output.autocomplete="off";output.spellcheck=false;
  const preview=make("div");preview.hidden=true;preview.append(output,copy);
  const status=make("p");status.setAttribute("role","status");
  box.append(label,relabel,generate,preview,status);before.before(box);
  let mode="off";
  function clear(){output.value="";preview.hidden=true;next.value=repeat.value="";status.textContent="";}
  function set(value){
   mode=value;clear();box.hidden=value==="off";
   label.hidden=relabel.hidden=value!=="upgrade";next.disabled=repeat.disabled=value!=="upgrade";next.required=repeat.required=value==="upgrade";
  }
  generate.onclick=()=>{
   let value;
   do{value=Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>alphabet[n&63]).join("");}while(!strongPassword(value));
   const first=mode==="upgrade"?next:main,second=mode==="upgrade"?repeat:confirm;
   first.value=value;if(second&&!second.disabled&&!second.closest("[hidden]"))second.value=value;
   output.value=value;preview.hidden=false;status.textContent="Пароль заполнен. Сохрани его в менеджере паролей. Не пересылай пароль в чат.";
  };
  copy.onclick=async()=>{
   if(!output.value)return;
   try{await navigator.clipboard.writeText(output.value);status.textContent="Пароль скопирован.";}
   catch{output.focus();output.select();status.textContent="Пароль выделен. Скопируй его через меню телефона.";}
  };
  for(const field of [main,confirm,next,repeat].filter(Boolean))field.addEventListener("input",()=>{
   if(!preview.hidden&&output.value!==(mode==="upgrade"?next:main).value){output.value="";preview.hidden=true;status.textContent="";}
  });
  set("off");
  return {set,next,repeat,get mode(){return mode;}};
 }
};
})();

// This browser marker cannot sign in. The server also verifies the password,
// CAPTCHA and trusted network before it can continue an existing session.
window.freemanDeviceProof=()=>{
 try{
  const storageKey="freeman-browser-marker-v1";
  const saved=localStorage.getItem(storageKey);
  if(/^[a-f0-9]{64}$/.test(saved||""))return saved;
  const marker=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,"0")).join("");
  localStorage.setItem(storageKey,marker);
  return localStorage.getItem(storageKey);
 }catch{return null;}
};
