'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const S=require('../engine');
const read=name=>S.parse(fs.readFileSync(path.join(__dirname,'..','examples',name+'.csv'),'utf8'));
const base=read('schedule'), revised=read('revised'), clash=read('clash');
const state=rows=>({base,rows,version:1,log:[]});

test('Two concerts fit without conflicts, touching intervals allowed',()=>{
  assert.equal(base.length,10);
  assert.equal(new Set(base.map(r=>r.event_id)).size,2);
  assert.deepEqual(S.collisions(base),[]);
});
test('Doors conflict for exactly 15 minutes and prevent approval',()=>{
  const [c]=S.collisions(clash);
  assert.deepEqual([c.a.id,c.b.id,c.from,c.to],['J3','J4','18:30','18:45']);
  assert.throws(()=>S.approve(state(clash)),/пересечения/);
});
test('A person cannot work on both stages at the same time',()=>{
  const r={...base[0],venue:'Другое место',owner:'  илья  ВОЛКОВ ',id:'x',event_id:'B'};
  assert.equal(S.collisions([r,base[0]]).length,1);
  assert.equal(S.collisions([{...r,owner:'Юля'},base[0]]).length,0);
});
test('Single change, 5 minutes before doors, stable second concert, no repeated version',()=>{
  const v=S.approve(state(revised)),d=v.log[0].diffs;
  assert.equal(d.length,1);
  assert.equal(d[0].after.id,'J3');
  assert.equal(S.minutes(revised.find(r=>r.id==='J4').start)-S.minutes(d[0].after.end),5);
  assert.equal(v.version,2);
  assert.deepEqual(S.owners(d),['Лев Орлов']);
  assert.equal(S.approve(v),v);
  assert.equal(S.changes(base,[...base].reverse()).length,0);
});
test('Editing the draft cannot change a historic entry',()=>{
  const v=S.approve(state(read('revised')));
  v.rows.find(r=>r.id==='J3').start='17:05';
  assert.equal(v.base.find(r=>r.id==='J3').start,'17:40');
  assert.equal(v.log[0].diffs[0].after.start,'17:40');
});
test('Both people are notified on reassignment, additions and removals are separate',()=>{
  const next=[{...base[0],owner:'Ирина'},...base.slice(1)];
  assert.deepEqual(S.owners(S.changes(base,next)),['Илья Волков','Ирина']);
  assert.equal(S.changes(base,base.slice(1))[0].kind,'Удалено');
  assert.equal(S.changes(base.slice(1),base)[0].kind,'Добавлено');
});
test('Round trip quotes, newlines and formula-like fields',()=>{
  for(const notes of ['да, "конечно"\nсцена','+7 номер','- песня',"'+123",'=A1','@name']){
    const rows=[{...base[0],id:'-001',notes}];
    assert.deepEqual(S.parse(S.csv(rows)),rows);
  }
  assert.ok(S.csv([{...base[0],notes:'=A1'}]).includes("'=A1"));
});
test('Prevent broken imports',()=>{
  for(const value of [{date:'2026-02-29'},{start:'28:18'},{end:base[0].start},{owner:''}]){
    assert.throws(()=>S.validate([{...base[0],...value}]));
  }
  assert.throws(()=>S.validate([...base,base[0]]));
  assert.throws(()=>S.parse('id,invalid'));
});
