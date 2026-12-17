(()=>{"use strict";
const by=id=>document.getElementById(id), root=by("site-helper"), log=by("site-helper-log"), chat=by("site-helper-chat"), form=by("site-helper-form"), input=by("site-helper-question"), quick=by("site-helper-suggestions");
if(!root||!log||!chat||!form||!input||!quick)return;
const topics=[
 {id:"diary",label:"Дневник",match:/дневник|истор|запис|коммент|комментари/,text:"Личные истории собраны в дневнике. Под каждой записью можно открыть форму «Написать комментарий»."},
 {id:"gallery",label:"Фото",match:/фото|галере|снимк|альбом|кадр/,text:"В галерее есть фотографии и подписи к ним. Нажми на снимок, чтобы открыть его крупнее."},
 {id:"music",label:"Музыка",match:/музык|трек|плеер|песн|слушать|аудио/,text:"В разделе «Моя музыка» можно включить инструментал «Неоновая ночь» или открыть плейлист."},
 {id:"contact",label:"Контакты",match:/контакт|связ|вк|вконтакт|тик.?ток|tiktok|подпис|соцсет/,text:"Ссылки на ВКонтакте и TikTok находятся в «Контактах»."},
 {id:"irkutsk",label:"Иркутск",match:/иркут|город|карт|погуля|места|ангара/,text:"В разделе про Иркутск есть карта и несколько мест для прогулки."},
 {id:"vk-posts",label:"Посты",match:/пост|публикац|новост|обновлен/,text:"В разделе «Посты» собраны публикации автора. Лента ВК находится там же, отдельно."},
 {id:"about",label:"Об авторе",match:/об автор|обо мне|кто|сергей|freeman|фримен/,text:"Познакомиться с Сергеем можно в разделе «Обо мне»."},
 {id:"site-stats",label:"Статистика",match:/статист|посетител|просмотр|онлайн|сейчас на сайте/,text:"В статистике видно число открытий сайта и активных вкладок."},
 {id:"goals",label:"Цели",match:/цели|цель|зачем|идея/,text:"О своих планах Сергей рассказал в разделе «Мои цели»."},
 {id:"site-qr",label:"QR-код",match:/qr|куар|поделит|ссылк/,text:"Ссылку на сайт можно скопировать кнопкой «Поделиться сайтом», а QR-код открыть рядом."}
];
const active=t=>{const item=by(t.id);return item&&!item.hidden;};
function updateQuick(){
 quick.replaceChildren();
 for(const t of topics.slice(0,6).filter(active)){
  const b=document.createElement("button");b.type="button";b.textContent=t.label;
  b.addEventListener("click",()=>ask(t.label,t));
  quick.append(b);
 }
}
function message(text,from,topic){
 const card=document.createElement("article");if(from==="Ты")card.className="site-helper-user";
 const name=document.createElement("strong");name.textContent=from;
 const line=document.createElement("p");line.textContent=text;
 card.append(name,line);
 if(topic&&active(topic)){
  const a=document.createElement("a");a.href="#"+topic.id;a.textContent="Открыть: "+topic.label;
  a.addEventListener("click",ev=>{
   if(!active(topic)){ev.preventDefault();message("Этот раздел сейчас скрыт.","Помощник");return;}
   if(topic.id==="site-qr")by(topic.id).open=true;
   root.open=false;
  });
  card.append(a);
 }
 log.append(card);
 while(log.children.length>18)log.firstElementChild.remove();
 log.scrollTop=log.scrollHeight;
}
function ask(question,chosen){
 const text=String(question).trim().slice(0,180);if(!text)return;
 const q=text.toLocaleLowerCase("ru-RU");
 const t=chosen||(q.includes("пост")?topics.find(x=>x.id==="vk-posts"):q.includes("онлайн")?topics.find(x=>x.id==="site-stats"):topics.find(x=>x.match.test(q)));
 message(text,"Ты");
 if(t&&!active(t)){message("Этот раздел сейчас скрыт. Могу показать другие разделы сайта.","Помощник");return;}
 if(t){message(t.text,"Помощник",t);return;}
 if(/привет|добрый|здравств/.test(q)){message("Привет! Могу подсказать, где дневник, фото, музыка и контакты.","Помощник");return;}
 message("Я помогаю ориентироваться на этом сайте. Например, спроси «Как оставить комментарий?» или выбери раздел кнопкой ниже.","Помощник");
}
function submit(event){event.preventDefault();ask(input.value);input.value="";}
form.addEventListener("submit",submit);
root.addEventListener("toggle",()=>{if(root.open)updateQuick();});
root.addEventListener("keydown",e=>{if(e.key==="Escape"&&root.open){root.open=false;root.querySelector("summary")?.focus();}});
by("site-helper-fallback").hidden=true;chat.hidden=false;updateQuick();
message("Привет! Выбери раздел или спроси, где что найти.","Помощник");
})();