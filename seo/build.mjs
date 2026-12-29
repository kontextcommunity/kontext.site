import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const origin='https://kontext-site.kntxt-comm.workers.dev';
const routes=JSON.parse(fs.readFileSync('seo/routes.json'));
const file=p=>'.'+p+(p.endsWith('/')?'index.html':'.html');
const find=(g,l)=>routes.find(r=>r.group===g&&r.lang===l);
const esc=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const block=s=>'<!-- kx:start -->'+s+'<!-- kx:end -->';
const clean=s=>s.replace(/<!-- kx:start -->[\s\S]*?<!-- kx:end -->/g,'');
const pages=new Map();
const cases={feduk:['FEDUK','1187777151'],sanya:['Amway Sanya','1187766178']};
const contact='https://t.me/kontextcommunity';
const mail='mailto:film@kontext.studio';
const link=(url,text)=>'<a href="'+url+'">'+text+'</a>';
function head(r,pair){
 const url=origin+r.path;
 const image=origin+(r.group==='peak'?'/dsgn/peak/assets/photos/hero-studio.jpg':'/social-card.png');
 const org={'@type':'Organization','@id':origin+'/#organization',name:'kontext.',url:origin+'/'};
 const site={'@type':'WebSite','@id':origin+'/#website',url:origin+'/',name:org.name,publisher:{'@id':org['@id']}};
 const page={'@type':cases[r.group]?'ItemPage':r.group==='film'?'CollectionPage':'WebPage',
  url,name:r.title,description:r.description,inLanguage:r.lang,isPartOf:{'@id':site['@id']}};
 if(cases[r.group]) page.mainEntity={'@type':'CreativeWork',name:cases[r.group][0],creator:{'@id':org['@id']},dateCreated:'2025',url:'https://vimeo.com/'+cases[r.group][1]};
 const tags={'og:type':'website','og:url':url,'og:title':r.title,'og:description':r.description,'og:image':image,'og:locale':r.lang==='ru'?'ru_RU':'en_US','twitter:card':'summary_large_image','twitter:title':r.title,'twitter:description':r.description,'twitter:image':image,description:r.description};
 if (r.group === 'peak') {
  const source = fs.readFileSync(file(r.path), 'utf8');
  const list = source.split('<div class="plist fade">')[1].split('</div>')[0];
  const sameAs = [...list.matchAll(/href="(https:[^"]+)"/g)].map(m=>m[1]);
  if (sameAs.length !== 5) throw Error('Review PEAK artist links');
  page['@type'] = 'ProfilePage';
  page.mainEntity = {
   '@type':'Person', '@id':url+'#artist', name:'Andrey Glotov',
   alternateName:['PEAK','Андрей Глотов'], jobTitle:['DJ','Sound Designer'],
   url, image, sameAs, description:'Moscow-based DJ and sound designer performing as PEAK.'
  };
  Object.assign(tags,{'og:type':'profile','og:image:alt':'Andrey Glotov (PEAK) in the studio',
    'twitter:image:alt':'Andrey Glotov (PEAK) in the studio','og:image:width':'1733','og:image:height':'2600'});
 }
 if (r.path === '/') {
  tags['google-site-verification']='NngH15LBA5JR0RiAeBH_3BP1HmwZ4EBLL47Tu2DW494';
  tags['yandex-verification']='8f3bd181dcae947a';
 }
 return block([
 '<title>'+esc(r.title)+'</title>',
 '<link rel="canonical" href="'+url+'">',
 ...pair.map(a=>'<link rel="alternate" hreflang="'+a.lang+'" href="'+origin+a.path+'">'),
 ...Object.entries(tags).map(([k,v])=>'<meta '+(k.startsWith('og:')?'property':'name')+'="'+k+'" content="'+esc(v)+'">'),
 '<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@graph':[org,site,page]}).replaceAll('<','\\u003c')+'</script>',
 '<link rel="stylesheet" href="/assets/kx.css"><script defer src="/assets/js/kx-events.js" data-section="'+r.group+'"></script>',
 '<noscript><style>#loader,#intro-panel,#intro-spacer,.cursor,.cursor-ring{display:none!important}html,body{overflow:auto!important;height:auto!important;cursor:auto!important}body *{animation:none!important;opacity:1!important;visibility:visible!important;transform:none!important;cursor:auto!important}.kx-info{display:block!important;position:relative!important;z-index:99999}</style></noscript>'
 ].join('\n'));
}
function translate(s,g){
 s=s.replaceAll(/(["'(])(assets\/|dsgn\/)/g,'$1/$2')
 .replaceAll('href="/"','href="/ru/"');
 for(const id of ['design','film','stage','plug']) s=s.replaceAll('href="'+find(id,'en').path+'"','href="'+find(id,'ru').path+'"');
 if(g==='film'){
  const descriptions=[
   'Концерт FEDUK в Москве. За один вечер камера проходит путь от общего плана заполненного зала до первых рядов у сцены.',
   'Две ночи на одной площадке. В центре короткометражного фильма HARD — физическое усилие и сопротивление.',
   'Два дня конференции Amway в Санье. Масштаб события раскрывается через личные встречи участников.',
   'Between Us — камерный фильм о близости и о том, что происходит между двумя людьми.',
   'Контраст света и тени, движения и покоя задаёт ритм этой визуальной работы.',
   'Документальный фильм о процессе работы художника и выборе творческого пути.'
  ];
  s=s.replace(/    desc: .*?,\n/g,()=> "    desc: '"+descriptions.shift()+"',\n");
  for(const [en,ru] of Object.entries({'Event Film':'Фильм о событии','Short Film':'Короткий метр',Documentary:'Документальный фильм',Client:'Клиент',Year:'Год',Format:'Формат',Director:'Режиссура'})){
   s=s.replaceAll('>'+en+'<','>'+ru+'<').replaceAll("category: '"+en+"'","category: '"+ru+"'");
  }
  return s.replace('>WORK<','>РАБОТЫ<').replace('>INFO<','>О НАС<').replace('>CONTACT<','>СВЯЗЬ<').replace('Index / Projects','Список проектов');
 }
 // Read only the project's existing literal translation table at build time.
 const data=s.match(/const (?:T|TRANSLATIONS) = (\{[\s\S]*?\n *\});/)[1];
 const dict=vm.runInNewContext('('+data+')',{}, {timeout:500}).ru;
 s=s.replace(/(<([\w-]+)\b[^>]*\bdata-i18n="([^"]+)"[^>]*>)([\s\S]*?)(<\/\2>)/g,
 (_,open,tag,key,old,close)=>open+(dict[key]??old)+close);
 if(g==='stage'){
  const lines=['Сцена','— это','медиум.','Давай построим','комнату.'];
  s=s.replace(/<span class="hl-inner">[^<]*<\/span>/g,()=>'<span class="hl-inner">'+lines.shift()+'</span>');
 }
 return s;
}
function content(r){
 const {group:g,lang:l}=r,ru=l==='ru',t=(a,b)=>ru?b:a;
 const go=(k,label)=>link(find(k,l).path,label);
 const links=['design','film','stage'].map((k,i)=>go(k,['Design','Film','Stage'][i])).join(' · ');
 const films=go('feduk','FEDUK')+' · '+go('sanya','Amway Sanya');
 const download='<a href="/download/plugin" download data-plugin-download>'+t('Download','Скачать')+' kontext.stage.tox ↓</a>';
 const notes={
 home:links,
 design:t('Artist press kits','Пресс-киты артистов')+' · '+link('/dsgn/peak/',t('PEAK — DJ Andrey Glotov','PEAK — диджей Андрей Глотов'))+' · '+link('/dsgn/plaksa/','PLAKSA'),
 stage:t('For a show, send the venue plan, screen layout and cue sheet.','Для расчёта шоу пришлите план площадки, схему экранов и список сцен.')+' '+go('plug',t('TouchDesigner plugin','Плагин TouchDesigner')),
 film:films,
 plug:go('stage',t('Live design studio','Сценический дизайн'))+' · '+download
 };
 const brief=cases[g]||g==='film'?mail:contact;
 const cta=link(brief,g==='plug'?t('Contact the team','Связаться с командой'):t('Send a brief','Отправить бриф'));
 const intro='<p>'+r.description+'</p>';
 if(cases[g]){
  const [name,id]=cases[g];
  const text=g==='feduk'?t('One night in Moscow. The edit moves from wide views of the crowd to the space between FEDUK and the front row. Live sound ties the cuts to the performance.','Один концерт в Москве. Общие планы зала сменяются крупными планами FEDUK и первого ряда. Монтаж держится на живом звуке выступления.'):t('Two days at the Amway conference in Sanya. The film follows the participants through the event, cutting between the scale of the venue and individual encounters.','Два дня конференции Amway в Санье. В центре фильма — участники. Монтаж соединяет общие планы площадки с короткими сценами личных встреч.');
  return '<p>kontext.film / 2025</p><h1>'+name+'</h1><p>'+text+'</p><iframe title="'+name+'" loading="lazy" src="https://player.vimeo.com/video/'+id+'?dnt=1" allowfullscreen></iframe><p>'+link('https://vimeo.com/'+id,t('Open on Vimeo','Открыть на Vimeo'))+'</p><p>'+t('Direction, production and edit','Режиссура, продакшн и монтаж')+' — kontext.<br>'+t('Camera','Оператор')+' — A. Bordacev</p><p>'+go('film',t('Film archive','Все фильмы'))+' · '+cta+'</p>';
 }
 let text='';
 if(g==='plug') text=t('<p>Open a test project in TouchDesigner. Drag the .tox into the network and run Doctor in Settings. For Claude Code, install the CLI and sign in locally. Compatibility across TouchDesigner versions and live Codex and vision calls remains unverified.</p>','<p>Панель kontext.stage открывается внутри TouchDesigner. В чате можно описать нужную сеть операторов, затем проверить результат в stage_work.</p><h2>Первый запуск</h2><ol><li>Скачайте компонент и откройте тестовый проект в TouchDesigner.</li><li>Перетащите .tox в сеть операторов. Для Claude Code нужен установленный CLI и вход в аккаунт.</li><li>Откройте Settings → Doctor. При ошибке сообщите команде версию TouchDesigner и текст ошибки без ключей и личных данных.</li></ol><h2>Ограничения</h2><p>Тесты на симуляторе не подтверждают совместимость со всеми версиями TouchDesigner. Работа Codex и распознавание изображений с реальными моделями ещё не подтверждены.</p>');
 return (g==='film'?'<h1>'+r.title.split(' · ')[0]+'</h1>':'')+intro+text+'<p>'+notes[g]+'</p><p>'+cta+(g==='plug'?'':t(' · Include the city, dates and deliverables.',' · Укажите город, даты и нужные материалы.'))+'</p>';
}
for(const r of routes){
 const {group:g,lang:l}=r;
 const other=find(g,l==='ru'?'en':'ru');
 const pair=other?[r,other]:[];
 const standalone=cases[g]||(g==='plug'&&l==='ru');
 const toggle=other?'<a id="lang-toggle" hreflang="'+other.lang+'" lang="'+other.lang+'" href="'+other.path+'" aria-label="'+(l==='ru'?'English':'Русский')+'">'+other.lang.toUpperCase()+'</a>':'';
 let s;
 if(standalone){
  s='<!doctype html><html lang="'+l+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body class="kx-page"><main><nav>'+link(find('home',l).path,'kontext.')+toggle+'</nav>'+(g==='plug'?'<h1>Плагин kontext.stage для TouchDesigner</h1>':'')+content(r)+'</main></body></html>';
 }else{
  s=clean(fs.readFileSync(file(find(g,'en').path),'utf8'));
  s=s.replace(/<html lang="[^"]+"/,'<html lang="'+l+'"').replace(/<title>.*?<\/title>\s*/,'').replace(/<meta name="description"[^>]*>\s*/,'');
  if(l==='ru')s=translate(s,g);
  if(other){
   s=s.replace(/<(button|a) id="lang-toggle"[^>]*>.*?<\/\1>/,toggle);
   const panel=g==='film';
   const extra=panel?toggle:'';
   if(g==='plug')s=s.replace('<a class="nav__mark" href="#top">k.stage</a>',m=>m+block(toggle));
   if(panel)s=s.replace('<p class="pv-body">${p.desc}</p>',m=>m+block('${pi === 0 ? \`'+link(find('feduk',l).path,l==='ru'?'О проекте →':'View project →')+'\` : pi === 2 ? \`'+link(find('sanya',l).path,l==='ru'?'О проекте →':'View project →')+'\` : ""}'));
   const section='<section id="kx-info" class="kx-info'+(panel?' kx-film':'')+'">'+extra+(panel?'<a href="#" aria-label="'+(l==='ru'?'Закрыть':'Close')+'">×</a>':'')+content(r)+'</section>';
   s=s.replace('</body>',()=>block(section)+'</body>');
   if(panel)s=s.replace('<header class="topbar">',()=>block('<a class="kx-open" href="#kx-info">'+(l==='ru'?'Кейсы · EN':'Cases · RU')+'</a>')+'<header class="topbar">');
  }
 }
 s=s.replace('</head>',()=>head(r,pair)+'</head>');
 if(g==='plug'&&l==='ru')s=s.replace('</head>','<script src="/assets/js/plugin-download.js" defer></script></head>');
 if(pages.has(r.path)||!s.includes('rel="canonical"')||/https?:\/\/(?:localhost|127\.0\.0\.1|[\w-]+-kontext-site\.kntxt-comm\.workers\.dev)/.test(s))throw Error(r.path);
 pages.set(r.path,s);
}
for(const [url,s] of pages){
 const f=file(url);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,s);
}
fs.writeFileSync('robots.txt','User-agent: *\nAllow: /\n\nSitemap: '+origin+'/sitemap.xml\n');
fs.writeFileSync('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+routes.map(r=>'  <url><loc>'+origin+r.path+'</loc></url>').join('\n')+'\n</urlset>\n');
