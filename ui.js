'use strict';

const $ = selector => document.querySelector(selector);
const app = $('#app'), modal = $('#modal'), form = $('#form'), S = Stage;
const storageKey = 'stagebrief-demo:1';
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const paths = {
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M8 3v4m8-4v4',
  pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  down:'M6 9l6 6 6-6', right:'M4 12h16m-6-6 6 6-6 6',
  upload:'M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M12 16V3m-6 6 6-6 6 6',
  edit:'M13 6 18 11M4 15 16 3a1.8 1.8 0 0 1 2.5 0L21 5.5a1.8 1.8 0 0 1 0 2.5L9 20l-6 1z',
  check:'M4 12l5 5L20 6', close:'M6 6l12 12M6 18 18 6',
  docs:'M7 3h8l5 5v11q0 2-2 2H7q-2 0-2-2V5q0-2 2-2ZM14 3v6h6M9 13h7m-7 4h5',
  team:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M16 3a4 4 0 0 1 0 8m2 3a5 5 0 0 1 4 5v2',
  copy:'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM4 16V5q0-2 2-2h10'
};
const icon = (k,size=17)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
const date = d=>new Date(d+'T12:00:00Z').toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).replace(' г.','');
const moment = t=>new Date(t).toLocaleString('ru-RU',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Moscow'})+' МСК';
const btn = (a,title,style='primary wide',extra='')=>`<button type="button" class="${style}" data-action="${a}" ${extra}>${title}</button>`;
const unique = values=>[...new Set(values)];
const fresh = ()=>({demo:true,rows:S.parse(sampleCSV),base:S.parse(sampleCSV),version:1,log:[]});
function restore(){
  try{
    const x=JSON.parse(localStorage.getItem(storageKey));
    if(x && x.version && Array.isArray(x.log)) return {...x,rows:S.validate(x.rows),base:S.validate(x.base)};
  }catch{}
  return fresh();
}
function save(){
  try{localStorage.setItem(storageKey,JSON.stringify(state))}
  catch{$('#privacy').textContent='Хранилище недоступно. Скачайте CSV до закрытия страницы.'}
}
let state=restore(), tab='plan', eventId=state.rows[0].event_id, person='', timer;
function notice(message){
  $('#toast').textContent=message;
  $('#toast').hidden=false;
  clearTimeout(timer);
  timer=setTimeout(()=>$('#toast').hidden=true,3600);
}
function artwork(){
  const lines=Array.from({length:44},(_,k)=>{
    const y=k*2.9;
    return `<path opacity="${.36+k*.012}" d="M0 ${84+y*.55} C130 ${78+y*.64} 163 ${224-y*1.6} 284 ${96-y*.39} S455 ${180+y*.7} 545 ${71+y*.68} S660 ${-51+y} 780 ${42+y*.47}"/>`;
  }).join('');
  return `<svg class="art" viewBox="0 0 720 163" preserveAspectRatio="none" fill="none" aria-hidden="true"><defs><linearGradient id="wave"><stop stop-color="#7161ff" stop-opacity="0"/><stop offset=".34" stop-color="#887fff"/><stop offset=".63" stop-color="#f6a0e8"/><stop offset=".92" stop-color="#87eaff"/></linearGradient></defs><g stroke="url(#wave)" stroke-width="1.12">${lines}</g></svg>`;
}
function hero(all,rows){
  const events=unique(all.map(r=>r.event_id)), first=rows[0];
  const places=unique(rows.map(r=>r.venue+' · '+r.stage));
  const dates=unique(rows.map(r=>r.date));
  return `<section class="hero">${artwork()}<div class="text">
    <div class="overline">${state.demo?'Демо · ':''}Концерт ${events.indexOf(eventId)+1} из ${events.length}</div>
    <h1>${esc(first.concert)}</h1>
    <div class="meta"><span>${icon('calendar')}${date(first.date)}${dates.length>1?' – '+date(dates.at(-1)):''}</span>
    <span>${icon('pin')}${places.length===1?esc(places[0]):'Локаций · '+places.length}</span>
    <span>${icon('clock')}${dates.length===1?first.start+'–'+rows.map(r=>r.end).sort().at(-1)+' · ':''}МСК</span></div></div>
    ${events.length>1?`<label class="switch">Сменить концерт ${icon('down',15)}<select id="concert" aria-label="Сменить концерт">${events.map(e=>`<option value="${esc(e)}" ${e===eventId?'selected':''}>${esc(all.find(r=>r.event_id===e).concert)} · ${esc(e)}</option>`).join('')}</select></label>`:''}</section>`;
}
function rowsHTML(rows,clashes=[],changes=[]){
  const multiple = unique(rows.map(r=>r.venue+' · '+r.stage+r.date)).length>1;
  return `<div class="row label"><span>Время, МСК</span><span>Задача</span><span>Ответственный</span></div>`+rows.map(r=>{
    const collision=clashes.some(c=>c.a.id===r.id||c.b.id===r.id);
    const changed=changes.some(c=>c.after?.id===r.id);
    const color=[...r.owner].reduce((v,c)=>v+c.codePointAt(0),0)%4;
    return `<div class="row ${collision?'bad':changed?'changed':''}">
    <div class="rowtime"><i class="dot"></i>${S.when(r)}</div>
    <div class="description"><b>${esc(r.activity)}</b>
    ${multiple?`<p class="muted">${date(r.date)} · ${esc(r.venue+' · '+r.stage)}</p>`:''}
    ${r.notes?`<p class="muted">${esc(r.notes)}</p>`:''}</div>
    <div class="name"><span class="avatar c${color}">${esc(r.owner.split(/\s+/).slice(0,2).map(s=>s[0]).join(''))}</span>${esc(r.owner)}</div>
    ${tab==='plan'?btn('edit',icon('edit',16),'icon',`data-id="${esc(r.id)}" aria-label="Изменить · ${esc(r.activity)}"`):''}</div>`;
  }).join('');
}
function updateText(entry){
  return `Расписание · версия ${entry.version}\n`+entry.diffs.map(d=>{
    const r=d.after||d.before;
    return '• '+S.report(d)+(d.before&&d.after?' · '+date(r.date)+' · '+r.owner:'');
  }).join('\n')+'\nКому передать: '+S.owners(entry.diffs).join(', ')+'. Время московское.';
}
function distribution(entry){
  return `<h3>Сообщение для Telegram</h3><div class="textbox" id="message">${esc(updateText(entry))}</div>
  ${btn('copy',icon('copy')+'Скопировать сообщение','outline wide')}<p class="subtle" style="margin-top:10px">Отправку в чат подтверждает координатор вручную.</p>`;
}
function panel(clashes,diffs,rows){
  const demoMove=state.demo && state.version===1 && eventId==='N01' && !diffs.length;
  let content='';
  if (diffs.length){
    content=`<div class="line"><h2>Проверка правок</h2><span class="version">Все концерты</span></div>`;
    if(clashes.length){
      content+=clashes.slice(0,3).map(c=>`<div class="inset alert"><div class="overline">Пересечение · ${S.minutes(c.to)-S.minutes(c.from)} мин</div>
      <h3>${c.from}–${c.to} · ${esc(c.reason)}</h3><p>${esc(c.a.activity)} и ${esc(c.b.activity)} · ${date(c.a.date)}</p>
      ${state.demo && c.a.id==='J3'&&c.b.id==='J4'&&S.when(c.a)==='18:00–18:45'&&c.b.start==='18:30'?btn('resolve','Перенести на 17:40','outline wide'):btn('edit','Исправить «'+esc(c.a.activity)+'»','outline wide','data-id="'+esc(c.a.id)+'"')}</div>`).join('');
      if(clashes.length>3) content+='<p>Всего пересечений — '+clashes.length+'</p>';
    }
    content+='<div><strong>Изменений · '+diffs.length+'</strong>'+diffs.slice(0,5).map(d=>{
      const r=d.after||d.before;
      return `<div class="eventnote">${d.fields.length>0&&d.fields.every(k=>['start','end'].includes(k))?
        `${esc(r.concert)} · ${esc(r.activity)}<div class="timechange"><s>${S.when(d.before)}</s>${icon('right')} ${S.when(r)}</div>`:esc(S.report(d))}</div>`;
    }).join('')+(diffs.length>5?btn('details','Посмотреть все изменения','link'):'')+'</div>';
    content+='<p>Уведомить · <strong>'+esc(S.owners(diffs).join(', '))+'</strong></p>';
    if(!clashes.length && state.demo && diffs.some(d=>d.after?.id==='J3')){
      const sound=state.rows.find(r=>r.id==='J3'), doors=state.rows.find(r=>r.id==='J4');
      const gap=S.minutes(doors.start)-S.minutes(sound.end);
      if(gap>=0)content+='<div class="tag">'+icon('check')+'До открытия дверей · '+gap+' мин</div>';
    }
    if(!clashes.length) content+='<p class="subtle">После утверждения обновятся брифы и текст для команды.</p>';
    content+=btn('approve','Утвердить версию '+(state.version+1),'primary wide',clashes.length?'disabled':'')+btn('undo','Отменить правки','wide quiet');
  }else if(state.log.length){
    content=`<div class="line"><h2>Бриф обновлён</h2><span class="version">Версия ${state.version}</span></div>${btn('brief','Открыть бриф '+icon('right'))}<hr>${distribution(state.log[0])}`;
  }else{
    content=`<div class="line"><h2>Координация</h2><span class="version">Версия ${state.version}</span></div>
    <div class="step">${icon('team')}<div><strong>В команде · ${unique(rows.map(r=>r.owner)).length}</strong><p>Ответственные назначены</p></div></div>
    <div class="step">${icon('docs')}<div><strong>Бриф утверждён</strong><p>${rows.length} задач в расписании</p></div></div>
    ${btn('brief','Открыть бриф '+icon('right'),'outline wide')}<hr>
    ${demoMove?`<div class="inset"><div class="overline">Попробуйте на примере</div><h3>Саундчек в 18:00</h3><p>Артисты просят начать позже. Проверьте, успеет ли команда открыть двери в 18:30.</p>${btn('move','Перенести саундчек '+icon('right'))}</div>`:'<p>Измените время любой задачи в расписании, чтобы проверить пересечения.</p>'}`;
  }
  return '<aside class="card panel">'+content+'</aside>';
}
function brief(rows,unsaved){
  const team=unique(rows.map(r=>r.owner));
  if(!team.includes(person))person='';
  const pick=rows.filter(r=>!person||r.owner===person);
  return `<div class="layout brief"><section class="card">
  <div class="printOnly"><h1>${esc(rows[0].concert)}</h1><p>${date(pick[0].date)} · ${esc(pick[0].venue+' · '+pick[0].stage)} · МСК</p><p>Бриф · ${esc(person||'Вся команда')} · Версия ${state.version}</p></div>
  <div class="heading"><h2>Бриф команды</h2><span class="tag">${icon('check',14)} Версия ${state.version}</span></div>
  <div class="selectrow"><label>Кому подготовить бриф<select class="field" id="person"><option value="">Вся команда</option>${team.map(name=>`<option ${name===person?'selected':''}>${esc(name)}</option>`).join('')}</select></label></div>
  ${rowsHTML(pick)}</section><aside class="panel card"><h2>Готово к печати</h2>
  <p>${esc(person||'Вся команда')} · задач в брифе — ${pick.length}</p>
  ${unsaved?'<div class="inset alert">В расписании есть черновик. Здесь показана последняя утверждённая версия.</div>':''}
  ${btn('print',icon('docs')+'Печать / Сохранить PDF')}${btn('copybrief',icon('copy')+'Скопировать бриф','outline wide')}
  ${state.log.length?'<hr>'+distribution(state.log[0]):''}</aside></div>`;
}
function render(){
  document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-current',tab===b.dataset.tab?'page':'false'));
  const all=tab==='brief'?state.base:state.rows;
  if(!all.some(r=>r.event_id===eventId))eventId=all[0].event_id;
  const rows=all.filter(r=>r.event_id===eventId);
  const diffs=S.changes(state.base,state.rows);
  const clashes=S.collisions(state.rows);
  if(tab==='history'){
    app.innerHTML=`<section class="card history"><div class="heading"><h2>История версий</h2><span class="version">Все концерты · до 20 версий</span></div>
    ${state.log.map(entry=>`<div class="sep"><h3>Версия ${entry.version} · ${moment(entry.time)}</h3>
    ${entry.diffs.map(d=>'<p>'+esc(S.report(d))+'</p>').join('')}<span class="muted">Уведомить · ${esc(S.owners(entry.diffs).join(', '))}</span></div>`).join('')||'<div class="sep">Утверждена исходная версия 1. Здесь появятся принятые изменения.</div>'}</section>`;
    return;
  }
  app.innerHTML=hero(all,rows)+(tab==='brief'?brief(rows,diffs.length):`
    <div class="layout"><section class="card"><div class="heading"><h2>Расписание дня</h2>
    ${clashes.length?`<span class="tag red">Пересечений · ${clashes.length}</span>`:`<span class="tag">${icon('check',15)} Без пересечений</span>`}</div>
    ${rowsHTML(rows,clashes,diffs)}</section>${panel(clashes,diffs,rows)}</div>`);
}
function show(title,html,action,onSubmit){
  form.innerHTML=`<div class="line"><h2 id="modalName">${esc(title)}</h2>${btn('close',icon('close'),'icon','aria-label="Закрыть"')}</div>${html}<div class="error" role="alert"></div><div class="actions">${btn('close','Закрыть','outline')}${action?'<button class="primary">'+esc(action)+'</button>':''}</div>`;
  form.onsubmit=async e=>{
    e.preventDefault();
    try{if(onSubmit)await onSubmit(new FormData(form));modal.close()}
    catch(err){form.querySelector('.error').textContent=err.message}
  };
  modal.showModal();
}
function update(rows){
  state.rows=S.validate(rows);tab='plan';save();render();
}
function patch(id,values){
  update(state.rows.map(r=>r.id===id?{...r,...values}:r));
}
function edit(id){
  const r=state.rows.find(o=>o.id===id);
  show('Изменить задачу',`<p>${esc(r.concert)} · ${date(r.date)} · ${esc(r.stage)}</p>
  <label>Задача<input maxlength="140" name="activity" required value="${esc(r.activity)}"></label>
  <div class="grid"><label>Начало<input required type="time" name="start" value="${r.start}"></label>
  <label>Конец<input required type="time" name="end" value="${r.end}"></label></div>
  <label>Ответственный<input maxlength="140" required name="owner" value="${esc(r.owner)}"></label>
  <label>Заметки<textarea maxlength="1000" name="notes" rows="3">${esc(r.notes)}</textarea></label>`,'Проверить правку',
  data=>patch(id,Object.fromEntries([...data].map(([k,v])=>[k,v.trim()]))));
}
async function copy(message){
  try{await navigator.clipboard.writeText(message);notice('Скопировано')}
  catch{show('Скопируйте текст','<textarea rows="9" readonly>'+esc(message)+'</textarea>');form.querySelector('textarea').select()}
}
const actions={
  move:()=>patch('J3',{start:'18:00',end:'18:45'}),
  resolve:()=>patch('J3',{start:'17:40',end:'18:25'}),
  undo:()=>{state.demo=state.approvedDemo??true;update(structuredClone(state.base))},
  details:()=>show('Все правки',S.changes(state.base,state.rows).map(d=>'<p>'+esc(S.report(d))+'</p>').join('')),
  approve:()=>{
    state=S.approve(state);state.approvedDemo=state.demo;save();render();notice('Утверждена версия '+state.version+' · Брифы обновлены');
  },
  brief:()=>{tab='brief';person='';render()},
  print:()=>window.print(),
  copy:()=>copy($('#message').textContent),
  copybrief:()=>{
    const pick=state.base.filter(r=>r.event_id===eventId&&(!person||r.owner===person));
    copy(pick[0].concert+' · Версия '+state.version+' · МСК\n'+pick.map(r=>[date(r.date),S.when(r),r.activity,r.owner,r.venue,r.stage,r.notes].filter(Boolean).join(' · ')).join('\n'));
  },
  import:()=>show('Загрузить расписание',`<p>Загрузите все концерты одним CSV в UTF-8. Файл заменит текущий черновик. Удаления будут видны до утверждения.</p><a href="examples/schedule.csv" download>Скачать образец CSV ↓</a><label>Файл до 2 МБ<input name="file" required type="file" accept=".csv,.tsv,text/csv"></label>`,'Сравнить',async data=>{
    const file=data.get('file');
    if(file.size>2000000)throw Error('Размер файла превышает 2 МБ.');
    const rows=S.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
    const diff=S.changes(state.base,rows);
    state.demo=diff.length?false:(state.approvedDemo??true);update(rows);
    notice(diff.length?'Проверьте изменения перед утверждением':'Совпадает с утверждённой версией');
  }),
  export:()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([S.csv(state.rows)],{type:'text/csv;charset=utf-8'}));
    a.download='stagebrief-v'+state.version+(S.changes(state.base,state.rows).length?'-draft':'')+'.csv';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  },
  reset:()=>show('Вернуть демо?','<p>Расписание и история этого примера будут заменены двумя вымышленными концертами. При необходимости сначала выгрузите CSV.</p>','Восстановить',()=>{
    $('#toast').hidden=true;state=fresh();tab='plan';eventId='N01';person='';save();render()
  }),
  close:()=>modal.close()
};
document.addEventListener('click',e=>{
  const b=e.target.closest('button');
  if(!b||b.disabled)return;
  if(b.dataset.tab){tab=b.dataset.tab;person='';render();return}
  const a=b.dataset.action;
  if(a==='edit')return edit(b.dataset.id);
  if(a && actions[a])actions[a]();
});
app.addEventListener('change',e=>{
  if(e.target.id==='concert'){eventId=e.target.value;person='';render()}
  if(e.target.id==='person'){person=e.target.value;render()}
});
$('#import').insertAdjacentHTML('afterbegin',icon('upload'));
render();
