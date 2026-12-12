'use strict';

const Stage = (() => {
  const columns = ['id','event_id','concert','date','venue','stage','start','end','activity','owner','notes'];
  const labels = ['Блок','Код концерта','Концерт','Дата','Площадка','Сцена','Начало','Конец','Задача','Ответственный','Заметки'];
  const norm = s => s.trim().replace(/\s+/gu,' ').toLocaleLowerCase('ru');
  const key = r => r.date+' '+r.start+' '+r.end;
  const sort = rows => [...rows].sort((a,b) => key(a).localeCompare(key(b)) || a.id.localeCompare(b.id));
  const when = r => r.start+'–'+r.end;
  const minutes = t => Number(t.slice(0,2))*60 + Number(t.slice(3));
  const clock = n => String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');

  function validate(rows) {
    if (!Array.isArray(rows) || !rows.length || rows.length>500)
      throw Error('Нужно от 1 до 500 блоков в расписании.');
    const ids = new Set(), names = new Map();
    for (const [i,r] of rows.entries()) {
      const bad = msg => {throw Error('Строка '+(i+2)+'. '+msg)};
      for (const [j,k] of columns.entries()) {
        if (typeof r[k] !== 'string' || (k!=='notes' && !r[k].trim()))
          bad('Заполните поле «'+labels[j]+'».');
        if (r[k].length > (k==='notes'?1000:140)) bad('Слишком длинное поле «'+labels[j]+'».');
      }
      if (!/^[\p{L}\d_.-]+$/u.test(r.id) || !/^[\p{L}\d_.-]+$/u.test(r.event_id))
        bad('В id и event_id разрешены буквы, цифры, точка, дефис и подчёркивание.');
      if (ids.has(r.id)) bad('Повторяется id '+r.id+'.');
      ids.add(r.id);
      if (names.has(r.event_id) && names.get(r.event_id)!==r.concert)
        bad('У одного event_id разные названия концерта.');
      names.set(r.event_id,r.concert);
      const date = new Date(r.date+'T00:00:00Z');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || isNaN(+date) || date.toISOString().slice(0,10)!==r.date)
        bad('Укажите существующую дату в формате ГГГГ-ММ-ДД.');
      if (![r.start,r.end].every(v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) || r.end<=r.start)
        bad('Проверьте время в формате ЧЧ:ММ. Конец должен быть позже начала в тот же день.');
    }
    return sort(rows);
  }

  function parse(text) {
    text = text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    const header = text.split('\n')[0];
    const delim = header.includes('\t') ? '\t' : header.includes(';') ? ';' : ',';
    const rows = [];
    let line=[], field='', quoted=false, closed=false;
    for (let i=0;i<=text.length;i++) {
      const c = i===text.length?'\n':text[i];
      if (quoted) {
        if (c!=='"') field+=c;
        else if (text[i+1]==='"') { field+='"'; i++; }
        else { quoted=false; closed=true; }
      } else if (c===delim || c==='\n') {
        line.push(field.trim().replace(/^'(?='*[=+@-])/,''));
        field='';closed=false;
        if (c==='\n') {
          if (line.some(Boolean)) rows.push(line);
          line=[];
        }
      } else if (c==='"' && !field && !closed) quoted=true;
      else if (closed && /\s/.test(c)) continue;
      else if (closed || c==='"') throw Error('Лишняя кавычка или символ в CSV.');
      else field+=c;
    }
    if (quoted) throw Error('В CSV осталась незакрытая кавычка.');
    const keys=rows.shift()||[];
    if (keys.length!==columns.length || columns.some(k=>!keys.includes(k)))
      throw Error('Заголовки не совпадают с шаблоном. Скачайте пример CSV и сохраните названия столбцов.');
    return validate(rows.map((values,i)=>{
      if (values.length!==keys.length) throw Error('Строка '+(i+2)+'. Проверьте количество полей.');
      return Object.fromEntries(keys.map((k,j)=>[k,values[j]]));
    }));
  }

  function csv(rows) {
    const field = value => {
      const s=/^'*[=+@\-\t\r]/.test(value) ? "'"+value : value;
      return '"'+s.replaceAll('"','""')+'"';
    };
    return '\uFEFF'+[columns.join(','),...sort(rows).map(r=>columns.map(k=>field(r[k])).join(','))].join('\r\n')+'\r\n';
  }

  function collisions(rows) {
    const list=sort(rows), out=[];
    for (let i=0;i<list.length;i++) {
      const a=list[i];
      for (let j=i+1;j<list.length;j++) {
        const b=list[j];
        if (a.date!==b.date || b.start>=a.end) break;
        const place=norm(a.venue)===norm(b.venue) && norm(a.stage)===norm(b.stage);
        const person=norm(a.owner)===norm(b.owner);
        if (!place && !person) continue;
        const reason=[place && a.venue+' · '+a.stage,person && a.owner].filter(Boolean).join(', ');
        out.push({a,b,reason,from:b.start,to:[a.end,b.end].sort()[0]});
      }
    }
    return out;
  }

  function changes(base, next) {
    const old=new Map(base.map(r=>[r.id,r]));
    const out=[];
    for (const r of sort(next)) {
      const before=old.get(r.id);
      old.delete(r.id);
      const fields=before ? columns.filter(k=>r[k]!==before[k]) : [];
      if (before && !fields.length) continue;
      out.push({before,after:r,fields,kind:before?'Изменено':'Добавлено'});
    }
    for (const before of old.values()) out.push({before,kind:'Удалено',fields:[]});
    return out;
  }
  function report(d) {
    const a=d.before,b=d.after;
    const label=r=>[r.concert,r.activity].join(' · ');
    if (!a || !b) {
      const r=a||b;
      return d.kind+' · '+label(r)+' · '+r.date+' '+when(r)+' · '+r.venue+', '+r.stage+' · '+r.owner;
    }
    const parts=[];
    if (d.fields.some(k=>k==='start'||k==='end')) parts.push(when(a)+' → '+when(b));
    for (const k of d.fields.filter(k=>!['start','end'].includes(k)))
      parts.push(labels[columns.indexOf(k)]+' '+(a[k]||'—')+' → '+(b[k]||'—'));
    return label(b)+' · '+parts.join(' · ');
  }
  function owners(diffs) {
    return [...new Set(diffs.flatMap(d=>[d.before?.owner,d.after?.owner]).filter(Boolean))];
  }
  function approve(state) {
    const rows=validate(state.rows);
    if (collisions(rows).length) throw Error('Сначала устраните пересечения в расписании.');
    const diffs=changes(state.base,rows);
    if (!diffs.length) return state;
    const time=new Date().toISOString();
    const entry={version:state.version+1,time,diffs};
    return {...state,version:entry.version,base:structuredClone(rows),rows:structuredClone(rows),log:[structuredClone(entry),...state.log].slice(0,20)};
  }
  return {columns,labels,minutes,clock,when,sort,parse,csv,validate,collisions,changes,report,owners,approve};
})();
if (typeof module!=='undefined') module.exports=Stage;
