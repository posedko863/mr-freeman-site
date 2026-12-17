(()=>{
 "use strict";
 const scope=document.currentScript?.dataset.themeScope;
 if(!["site","chat","settings"].includes(scope))return;
 const keys={site:"freeman-visitor-theme-v1:site",chat:"freeman-visitor-theme-v1:chat"};
 const root=document.documentElement,themeScope=scope==="settings"?"site":scope;
 root.dataset.themeScope=scope;
 const valid=value=>value==="light"?"light":"dark",themes={site:"dark",chat:"dark"};
 function read(){for(const name of Object.keys(keys))try{themes[name]=valid(localStorage.getItem(keys[name]));}catch{}}
 function apply(){
  root.dataset.visitorTheme=themes[themeScope];
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content",themes[themeScope]==="light"?"#f1f7f3":"#080f0a");
 }
 read();apply();
 document.addEventListener("DOMContentLoaded",()=>{
  const fields=[];
  for(const field of document.querySelectorAll("select[data-visitor-theme]")){
   const name=field.dataset.visitorTheme||themeScope;if(!Object.hasOwn(keys,name))continue;
   fields.push([field,name]);field.value=themes[name];field.closest("label").hidden=false;
   field.addEventListener("change",()=>{themes[name]=valid(field.value);apply();try{localStorage.setItem(keys[name],themes[name]);}catch{}});
  }
  window.addEventListener("storage",event=>{if(event.key===null||Object.values(keys).includes(event.key)){read();apply();for(const [field,name] of fields)field.value=themes[name];}});
 });
})();
