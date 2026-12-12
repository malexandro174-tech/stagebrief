const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const api = {};
vm.runInNewContext(fs.readFileSync(__dirname + '/Code.gs', 'utf8'), api);
const {parseSchedule, diffSchedule, toCsv} = api;
const header = 'id,event_id,concert,date,venue,stage,start,end,activity,owner,notes'.split(',');
const first = ['001','A','Вечер','2028-02-29','Зал','I','10:00','11:00','Звук','Ира','Привет, "мир"\nСтрока'];
const next = ['002','A','Вечер','2028-02-29','Зал','I','11:00','12:00','Свет','Ира',''];
const parse = (...rows) => parseSchedule([header, ...rows]);
const edit = (index, value) => next.with(index, value);
const rows = parse(next, first);
assert.equal(rows[0][0], '001');
assert.equal(diffSchedule(rows, parse(first, next)).length, 0);
assert.match(diffSchedule(rows, parse(first, edit(6, '11:30')))[0], /11:00 → 11:30/);
assert.match(diffSchedule(rows, parse(first))[0], /Снято/);
assert.match(diffSchedule([], rows)[1], /Добавлено/);
assert.ok(toCsv(rows).startsWith(header.join(',') + '\r\n001,'));
assert.ok(toCsv(rows).includes('"Привет, ""мир""\nСтрока"'));
for (const invalid of [edit(0,'001'),edit(2,'Другое'),edit(3,'2027-02-29'),edit(6,'9:00'),
                       edit(7,'11:00'),edit(9,''),edit(10,'=1+1')])
  assert.throws(() => parse(first, invalid), /Строка/);
const clash = edit(6,'10:59');
assert.throws(() => parse(first, clash.with(9,'Лев')), /Пересечение/);
assert.throws(() => parse(first, clash.with(5,'II')), /Пересечение/);
assert.equal(parse(first, clash.with(5,'II').with(9,'Лев')).length, 2);
assert.throws(() => parseSchedule([header.slice(1)]), /заголовок/);
assert.throws(() => parse(), /500/);
assert.throws(() => parse(first.with(9, 'Денис К'), clash.with(5,'II').with(9,'денис   К')), /Пересечение/);
for (const invalid of [edit(0,'А 1'), edit(1,'#'), edit(9,'я'.repeat(141)), edit(10,'а'.repeat(1001))])
  assert.throws(() => parse(invalid), /Строка/);
const bulk = Array.from({length:501}, (_, i) => edit(0, 'К'+i).with(5,'С'+i).with(9,'Р'+i));
assert.throws(() => parse(...bulk), /500/);
assert.equal(parse(...bulk.slice(1)).length, 500);
console.log('OK — проверка расписания, сравнение версий, CSV');
