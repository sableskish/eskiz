'use strict';
const $=s=>document.querySelector(s), app=$('#app'), dialog=$('#modal');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// В автономном просмотре данные и значки уже включены в index.html.
const sample = document.getElementById('sample-data');
const preview = Boolean(sample);
const settings = preview ? {} : localStorage;
const sprite = preview ? '' : 'icons.svg';
const icon=(name,size=18)=>`<svg class="ic" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><use href="${sprite}#${name}"/></svg>`;
const btn=(action,label,cls='',hint='',extra='')=>`<button type="button" class="${cls}" data-do="${action}" ${hint?`title="${hint}" aria-label="${hint}"`:''} ${extra}>${label}</button>`;
const states={all:'Все',draft:'В работе',review:'На проверке',fix:'Нужны правки',approved:'Согласовано'};
const nav={orders:'Заказы',calendar:'Календарь',artists:'Команда'};
const pad=n=>String(n).padStart(2,'0');
const iso=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const asDate=s=>new Date(s+'T12:00:00');
const pretty=(s,year=false)=>asDate(s).toLocaleDateString('ru-RU',{day:'numeric',month:year?'long':'short',year:year?'numeric':undefined}).replace(/ г\.?$|\.$/g,'');
const modalX=btn('close',icon('X'),'square close','Закрыть');
let db, page, filter='all', search='', person='', view=settings.view||'grid', sort='due', day=settings.studioDay||'2026-12-10', month=asDate(day), current, selected, busy=false, tick;
month.setDate(1);
const late=o=>o.state!=='approved'&&o.due<day;
const badge=s=>`<span class="badge ${s}"><i></i>${states[s]}</span>`;
const avatar=n=>`<span class="avatar" aria-hidden="true">${esc(n.trim()[0].toUpperCase())}</span>`;
const due=o=>`<span class="due ${late(o)?'late':''}" aria-label="${late(o)?'Просрочено, ':''}${pretty(o.due,true)}" title="${late(o)?'Срок прошёл. ':''}Сдать до ${pretty(o.due,true)}">${icon(late(o)?'CalendarClock':'CalendarDays',16)}${pretty(o.due)}${day.slice(0,4)!==o.due.slice(0,4)?' '+o.due.slice(0,4):''}</span>`;
const covers = {104:'light.png',105:'stamp.png'};
const file=o=>o.file || (covers[o.id] ? (preview ? 'Studio/web/' : '') + covers[o.id] : '');
const cover=o=>file(o)?`<img class="${o.file.includes('101/fox_')?'fox':''} ${!o.file?'draftpic':''}" src="${esc(file(o))}" alt="${esc(o.title)}">`:`<span class="blank">${icon('ImagePlus')}Нет эскиза</span>`;
function toast(s){
  const t=$('#toast');t.textContent=s;t.setAttribute('popover','manual');
  if(t.showPopover)t.showPopover();t.className='visible';clearTimeout(tick);
  tick=setTimeout(()=>{t.className='';if(t.hidePopover)t.hidePopover()},3200);
}
function show(html,cls=''){
  dialog.className=cls;dialog.innerHTML=html;
  dialog.setAttribute('aria-label',dialog.querySelector('.panel h2,.dialoghead h2,.dialoghead h3')?.textContent||'Заказ');
  if(!dialog.open)dialog.showModal();else dialog.querySelector("button")?.focus({preventScroll:true});dialog.scrollTop=0;
}
function home(){
  if(dialog.open)dialog.close();
  page=location.hash.slice(1);if(!nav[page]||typeof nav[page]!=='string')page='orders';
  document.title=nav[page]+' · Эскиз';
  $('nav').innerHTML=Object.keys(nav).map(k=>`<a aria-current="${page===k?'page':'false'}" class="${page===k?'on':''}" href="#${k}">${nav[k]}</a>`).join('');
  $('.tools').innerHTML=btn('day',`${icon('CalendarDays')}<span>${pretty(day,true)}</span>${icon('ChevronDown')}`,'date',`Рабочая дата, ${pretty(day,true)}`)+btn('profile','Э','profile','Меню студии');
  if(page==='calendar')return calendar();
  if(page==='artists')return artists();
  app.innerHTML=`<div class="title"><h1>Заказы <small>${db.orders.length}</small></h1><label class="search">${icon('Search')}<input type="search" id="search" placeholder="Поиск по заказам" value="${esc(search)}" aria-label="Поиск заказов"></label>${newOrder()}</div>
    <div class="filters"><div id="tabs" role="group" aria-label="Статус заказа"></div><div class="filter-mobile">${icon("ListFilter")}<select id="stateSelect" aria-label="Статус заказа"></select>${icon("ChevronDown")}</div><div class="sort">${icon('ArrowUpDown')}<select aria-label="Сортировка" id="sort">${Object.entries({due:'По сроку',new:'Сначала новые',name:'По названию'}).map(([k,v])=>`<option value="${k}" ${sort===k?'selected':''}>${v}</option>`).join('')}</select>${icon('ChevronDown')}</div>
    <div class="switch">${btn('grid',icon('LayoutGrid'),'square '+(view==='grid'?'selected':''),'Галерея')}${btn('list',icon('List'),'square '+(view==='list'?'selected':''),'Список')}</div></div>
    <div id="cards"></div>`;
  $('#search').oninput=e=>{search=e.target.value;cards()};
  $('#stateSelect').onchange=e=>{filter=e.target.value;cards()};
  for(const el of document.querySelectorAll('.switch button'))el.setAttribute('aria-pressed',el.dataset.do===view);
  $('#sort').onchange=e=>{sort=e.target.value;cards()};cards();
}
function newOrder(){
  if (preview) return '<span class="readonly">Только просмотр</span>';
  return btn('new',icon('Plus')+'Новый заказ','primary')}
function cards(){
  let a=db.orders.filter(o=>(!person||o.artist===person)&&[o.title,o.client,o.artist,'#'+o.id,'№'+o.id].some(s=>s.toLowerCase().includes(search.trim().toLowerCase())));
  $('#tabs').innerHTML=Object.keys(states).map(s=>btn('filter',states[s]+`<small>${a.filter(o=>s==='all'||o.state===s).length}</small>`,filter===s?'active':'','',`data-key="${s}" aria-pressed="${filter===s}"`)).join('');
  $('#stateSelect').innerHTML=Object.keys(states).map(s=>`<option value="${s}" ${s===filter?'selected':''}>${s==='all'?'Все заказы':states[s]} (${a.filter(o=>s==='all'||o.state===s).length})</option>`).join('');
  if(filter!=='all')a=a.filter(o=>o.state===filter);
  if(sort==='new')a.sort((x,y)=>y.id-x.id);
  if(sort==='name')a.sort((x,y)=>x.title.localeCompare(y.title,'ru'));
  $('#cards').innerHTML=(person?btn('reset',esc(person)+icon('X'),'secondary tag','Убрать фильтр художника'):'')+(a.length?`<div class="${view}">${a.map(o=>`<button class="card" data-do="open" data-id="${o.id}"><div class="cover">${cover(o)}</div><div class="meta"><h2>${esc(o.title)}</h2>${badge(o.state)}<div class="caption"><span class="index">№ ${o.id}</span><span class="client">${esc(o.client)}</span></div><span class="artist">${esc(o.artist)}</span>${due(o)}</div></button>`).join('')}${!preview&&view==='grid'&&!person&&!search&&filter==='all'?btn('new',`${icon('Plus')}Создать заказ`,'add'):''}</div>`:`<section class="empty">${icon('Search')}<h2>Заказов не найдено</h2>${btn('reset','Сбросить фильтры','secondary')}</section>`);
}
function calendar(){
  let m=month.getMonth(),y=month.getFullYear(),start=(month.getDay()+6)%7,last=new Date(y,m+1,0).getDate();
  let label=month.toLocaleDateString('ru-RU',{month:'long',year:'numeric'}).replace(' г.','');
  app.innerHTML=`<div class="title"><h1>Календарь</h1>${newOrder()}</div>
    <div class="calhead">${btn('prev',icon('ChevronLeft'),'square','Предыдущий месяц')}<h2>${label}</h2>${btn('next',icon('ChevronRight'),'square','Следующий месяц')}${btn('today','К рабочей дате','secondary')}</div>
    <div class="calendar">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(w=>`<b>${w}</b>`).join('')}
    ${Array.from({length:Math.ceil((start+last)/7)*7},(_,i)=>{
       const date=new Date(y,m,i-start+1),key=iso(date);
       return `<div class="cell ${date.getMonth()!==m?'off':''} ${key===day?'now':''}">${preview ? `<span class="num">${date.getDate()}</span>` : btn('new',date.getDate(),'num','Новый заказ на '+pretty(key),`data-date="${key}"`)}${db.orders.filter(o=>o.due===key).map(o=>btn('open',esc(o.title),'event '+o.state,esc(o.title)+' · '+states[o.state],`data-id="${o.id}"`)).join('')}</div>`
    }).join('')}</div>`;
}
function artists(){
  app.innerHTML=`<div class="title"><h1>Команда <small>${db.artists.length}</small></h1>${newOrder()}</div><div class="team">${db.artists.map((n,i)=>{
    const art=db.orders.filter(o=>o.artist===n),active=art.filter(o=>o.state!=='approved');
    return `<article><div class="row">${avatar(n)}<h2>${esc(n)}</h2>${btn('person',icon('ArrowRight'),'square','Показать заказы художника',`data-i="${i}"`)}</div><p>Активные заказы: ${active.length} · Просрочено: ${art.filter(late).length}</p>${art.map(o=>btn('open',`<div class="cover">${cover(o)}</div><strong>${esc(o.title)}</strong>${badge(o.state)}`,'mini','',`data-id="${o.id}"`)).join('')}</article>`
  }).join('')}</div>`;
}
function openOrder(id,seq){
  const o=current=db.orders.find(v=>v.id===Number(id));
  const v=selected=o.versions.find(v=>v.seq===seq)||o.versions[0];
  const old=v&&o.seq!==v.seq;
  const path=v?v.file:file(o), comment=v?.note||'';
  const info=`<div class="details"><div>Заказчик<strong>${esc(o.client)}</strong></div><div>Художник<strong>${esc(o.artist)}</strong></div><div>Срок сдачи<strong class="${late(o)?'late':''}">${pretty(o.due,true)}</strong></div></div>`;
  let action=old?btn('latest','К последней версии','secondary'):o.state==='review'?`<label>Комментарий<textarea id="note" maxlength="2000" placeholder="Что нужно исправить или уточнить?" rows="3"></textarea></label><div class="buttons">${btn('fix','На доработку','secondary')}${btn('approved',icon('Check')+'Согласовать','primary')}</div>`:o.state==='approved'?`<a class="primary" href="${esc(path)}" download>${icon('Download')}Скачать рисунок</a>`:`<label class="drop" id="drop">${icon('UploadCloud')}<b>${v?'Загрузить новую версию':'Загрузить эскиз'}</b><span>PNG, JPG или WebP до 8 МБ</span><input id="upload" type="file" accept="image/png,image/jpeg,image/webp"></label>`;
  if (preview && !old && o.state !== 'approved') action = '';
  show(`<div class="dialoghead"><span>Заказ № ${o.id}</span>${badge(o.state)}<div class="spacer"></div>${preview?'':btn('edit',icon('Pencil'),'square','Изменить заказ')}${modalX}</div><div class="detail">
  <section class="stage"><div class="preview">${path?`<button data-do="zoom" title="Увеличить"><img src="${esc(path)}" alt="${esc(o.title)}"><span>${icon('Maximize2')}</span></button>`:cover(o)}</div>
  <div class="strip">${o.versions.length?o.versions.map(r=>btn('version',`<img src="${esc(r.file)}" alt="">Версия ${r.seq}`,v.seq===r.seq?'chosen':'',`Версия ${r.seq} · ${states[r.decision]}`,`data-seq="${r.seq}"`)).join(''):`<span>${path?'Обложка заказа · ':''}Эскиз ещё не отправлен</span>`}</div>
  ${o.versions.length>1?btn('compare',icon('Columns2')+'Сравнить версии','secondary compare'):''}</section>
  <section class="panel"><h2>${esc(o.title)}</h2>${info}${o.brief?`<h4>Задание</h4><p>${esc(o.brief)}</p>`:''}
  ${v?`<div class="result"><div class="row"><b>Версия ${v.seq}</b>${old?badge(v.decision):''}</div>${comment?`<p>${esc(comment)}</p>`:''}</div>`:''}
  <div class="action">${action}</div></section></div>`,'wide');
  if($('#drop')){
    let zone=$('#drop');$('#upload').onchange=e=>pick(e.target.files[0]);
    zone.ondragover=e=>{e.preventDefault();zone.classList.add('over')};
    zone.ondragleave=()=>zone.classList.remove('over');
    zone.ondrop=e=>{e.preventDefault();zone.classList.remove('over');pick(e.dataTransfer.files[0])};
  }
}
async function pick(f){
  if(!f)return;
  if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>8388608)return toast('Нужен PNG, JPG или WebP до 8 МБ');
  const id=current.id,seq=current.seq, reader=new FileReader();
  reader.onload=async()=>{
    const pic=new Image();pic.src=reader.result;
    try{await pic.decode()}catch{return toast('Не удалось прочитать изображение')}
    if(current.id!==id||!dialog.open||!$('.stage'))return;
    $('.preview').innerHTML='<img alt="Новый эскиз">';
    $('.preview img').src=reader.result;
    $('.action').innerHTML=`<p>${esc(f.name)}</p><div class="buttons">${btn('latest','Отмена','secondary')}<button class="primary" id="send">На проверку</button></div>`;
    $('#send').onclick=()=>post('upload',{id,seq,image:reader.result.split(',')[1]},'Эскиз отправлен на проверку');
  };
  reader.readAsDataURL(f);
}
function compare(){
  const vs=current.versions;
  const side=v=>`<section><select class="pick" aria-label="Версия рисунка">${vs.map(r=>`<option value="${r.seq}" ${r.seq===v.seq?'selected':''}>Версия ${r.seq} · ${states[r.decision]}</option>`).join('')}</select><img src="${esc(v.file)}" alt="Эскиз"><p>${esc(v.note)}</p></section>`;
  show(`<div class="dialoghead">${btn('latest',icon('ArrowLeft'),'square','К заказу')}<h3>${esc(current.title)}</h3><div class="spacer"></div>${modalX}</div><div class="pair">${side(vs[1])}${side(vs[0])}</div>`,'wide');
  for(const el of dialog.querySelectorAll('.pick'))el.onchange=()=>{
    let v=vs.find(v=>v.seq===Number(el.value));el.nextElementSibling.src=v.file;el.parentNode.querySelector('p').textContent=v.note;
  };
}
function pop(name,content){
  show(`<div class="dialoghead"><h2>${name}</h2>${modalX}</div><div class="form">${content}</div>`);
}
function orderForm(o={},date){
  function name(key,title,src=[]){
    return `<label>${title}<input name="${key}" value="${esc(o[key])}" maxlength="${src.length?60:90}" required placeholder="${src.length?'Выберите или введите имя':'Название работы'}" list="opts-${key}"><datalist id="opts-${key}">${src.map(n=>`<option value="${esc(n)}"></option>`).join('')}</datalist></label>`;
  }
  pop(o.id?'Редактировать заказ':'Новый заказ',`<form id="create">${name('title','Название')}${name('client','Заказчик',db.clients)}${name('artist','Художник',db.artists)}<label>Срок сдачи<input type="date" name="due" value="${o.due||date||day}" min="0001-01-01" max="9999-12-31" required></label><label>Задание<textarea name="brief" maxlength="2000" rows="3" placeholder="Опишите пожелания заказчика">${esc(o.brief)}</textarea></label><div class="buttons">${btn(o.id?'latest':'close','Отмена','secondary')}<button class="primary">${o.id?'Сохранить':'Создать заказ'}</button></div></form>`);
  $('#create').onsubmit=e=>{e.preventDefault();post('order',{...Object.fromEntries(new FormData(e.target)),id:o.id},o.id?'Заказ обновлён':'Заказ создан')};$('#create input').focus()
}
async function post(url,payload,msg){
  if(busy)return;busy=true;
  const submitter=dialog.querySelector('.buttons .primary, #send');
  const prev=submitter?.innerHTML;
  if(submitter){submitter.disabled=true;submitter.textContent='Сохранение…'}
  dialog.setAttribute('aria-busy','true');
  try{
    let res=await fetch('/api/'+url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const result=await res.json();if(!res.ok)return toast(result.error||'Не удалось сохранить');
    db=result;if(url==='order'&&!payload.id){filter='all';person=search=''}
    home();openOrder(result.id);toast(msg)
  }catch{toast('Нет связи с приложением. Запустите студию снова.')}finally{busy=false;dialog.removeAttribute('aria-busy');if(submitter?.isConnected){submitter.disabled=false;submitter.innerHTML=prev}}
}
function exportTable(){
  let rows=[['Заказ','Название','Заказчик','Художник','Срок','Статус','Версии','Комментарий'],...db.orders.map(o=>[o.id,o.title,o.client,o.artist,o.due,states[o.state],o.seq,o.note])];
  const text=rows.map(r=>r.map(x=>'"'+String(x).replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"').join(';')).join('\r\n');
  let a=document.createElement('a');a.download='Заказы студии.csv';a.href=URL.createObjectURL(new Blob(['\ufeff',text],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
function setDay(s){if(!s)return;day=settings.studioDay=s;month=asDate(day);month.setDate(1);home()}
document.addEventListener('click',e=>{
  if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}
  let t=e.target.closest('[data-do]');if(!t||busy)return;
  let {do:k,id,key,seq,i,date}=t.dataset;
  switch(k){
    case 'open':openOrder(id);break;
    case 'close':dialog.close();break;
    case 'new':orderForm({},date);break;
    case 'edit':orderForm(current);break;
    case 'filter':filter=key;cards();$('[data-key="'+filter+'"]').focus({preventScroll:true});break;
    case 'grid':case 'list':view=settings.view=k;home();$('[data-do="'+k+'"]').focus({preventScroll:true});break;
    case 'reset':filter='all';person=search='';home();break;
    case 'person':person=db.artists[i];search='';filter='all';location.hash='orders';break;
    case 'latest':case 'version':openOrder(current.id,Number(seq));break;
    case 'compare':compare();break;
    case 'zoom':show(`<div class="dialoghead">${btn('version',icon('ArrowLeft'),'square','К заказу',`data-seq="${selected?.seq||0}"`)}<h3>${esc(current.title)}</h3><div class="spacer"></div>${modalX}</div><img class="zoom" src="${esc(selected?.file||file(current))}" alt="Рисунок">`,'wide');break;
    case 'approved':case 'fix':{
      const note=$('#note').value.trim();
      if(k==='fix'&&!note){
        const field=$('#note');field.focus();field.setAttribute('aria-invalid','true');
        if(!$('#noteError'))field.insertAdjacentHTML('afterend','<span id="noteError" role="alert">Укажите, что нужно исправить</span>');
        field.oninput=()=>{field.removeAttribute('aria-invalid');$('#noteError')?.remove()};return;
      }
      post('reply',{id:current.id,seq:current.seq,decision:k,note},k==='approved'?'Рисунок согласован':'Замечания сохранены');break}
    case 'prev':case 'next':month.setMonth(month.getMonth()+(k==='next'?1:-1));calendar();break;
    case 'today':month=asDate(day);month.setDate(1);calendar();break;
    case 'day':
      pop('Рабочая дата',`<p>От этой даты зависят отметки о просрочке. Для примера из отчёта выберите 10 декабря 2026 года.</p><label>Дата<input type="date" id="working" min="0001-01-01" max="9999-12-31" value="${day}"></label><div class="buttons">${btn('demo','Как в отчёте','secondary')}${btn('now','Сегодня','secondary')}${btn('setday','Применить','primary')}</div>`);break;
    case 'setday':if($('#working').value&&$('#working').checkValidity())setDay($('#working').value);else toast('Проверьте дату');break;
    case 'demo':case 'now':setDay(k==='demo'?'2026-12-10':db.today);break;
    case 'profile':pop('Эскиз',`<p>Студия концепт-арта и иллюстрации</p><p>${preview?'Демонстрация на пяти учебных заказах. Для редактирования запустите приложение на Python.':'Заказы хранятся на этом компьютере в базе studio.db. Версии рисунков находятся в папках с номерами заказов.'}</p>${btn('export',icon('FileSpreadsheet')+'Выгрузить заказы в CSV','secondary')}`);break;
    case 'export':exportTable();break;
  }
});
$('nav').addEventListener('click',e=>{if(e.target.getAttribute('href')==='#orders'){person=search='';filter='all';if(page==='orders')home()}});
$('.skip').addEventListener('click',e=>{e.preventDefault();app.focus()});
window.addEventListener('hashchange',()=>db&&home());
window.addEventListener('keydown',()=>document.documentElement.classList.add('keyboard'),true);
window.addEventListener('pointerdown',()=>document.documentElement.classList.remove('keyboard'),true);
if (preview) {
  db = JSON.parse(sample.textContent);
  db.today = iso(new Date());
  home();
} else {
  fetch('/api/orders')
    .then(response => response.json())
    .then(result => { db = result; home(); })
    .catch(() => {
      app.innerHTML = '<p>Не удаётся открыть журнал. Запустите приложение на Python или откройте index.html в корне проекта.</p>';
    });
}
