/** @OnlyCurrentDoc */
const HEADER = 'id,event_id,concert,date,venue,stage,start,end,activity,owner,notes'.split(',');
const LABEL = ['Код блока', 'Код концерта', 'Концерт', 'Дата', 'Площадка', 'Сцена',
               'Начало', 'Конец', 'Блок', 'Ответственный', 'Примечание'];
const SUMMARY = 'Сценплан · принято';
const MARK = 'stagebrief/v1 — сводка и последняя принятая версия. Не редактировать.';

function parseSchedule(grid) {
  if (!grid.length || HEADER.some((key, i) => grid[0][i] !== key))
    throw Error('Ожидается заголовок ' + HEADER.join(','));
  const ids = new Set(), titles = new Map(), rows = [];
  const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
  grid.slice(1).forEach((raw, i) => {
    const row = HEADER.map((_, j) => String(raw[j] == null ? '' : raw[j]).trim());
    if (!row.some(Boolean)) return;
    const fail = msg => { throw Error('Строка ' + (i + 2) + ' — ' + msg); };
    const [id, event, title, date, , , start, end] = row;
    const missing = row.slice(0, -1).indexOf('');
    if (missing !== -1) fail('заполните ' + HEADER[missing]);
    if (row.some(v => v.startsWith('='))) fail('текст не должен начинаться со знака =');
    row.forEach((v, j) => {
      if (v.length > (j === 10 ? 1000 : 140)) fail('слишком длинное поле ' + HEADER[j]);
    });
    if (![id, event].every(v => /^[\p{L}\d_.-]+$/u.test(v)))
      fail('в id и event_id допустимы только буквы, цифры, точка, дефис и подчёркивание');
    if (ids.has(id)) fail('повторяется id ' + id);
    if (titles.has(event) && titles.get(event) !== title) fail('разные названия для ' + event);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date) fail('нужна дата YYYY-MM-DD');
    if (!clock.test(start) || !clock.test(end) || start >= end)
      fail('нужен интервал HH:MM в пределах дня, начало раньше конца');
    ids.add(id);
    titles.set(event, title);
    rows.push(row);
  });
  if (!rows.length || rows.length > 500) throw Error('Нужно от 1 до 500 блоков.');
  rows.sort((a, b) => a[3].localeCompare(b[3]) || a[6].localeCompare(b[6]) ||
    a[7].localeCompare(b[7]) || a[0].localeCompare(b[0]));
  const busy = new Map();
  for (const row of rows) {
    const [id, , , date, venue, stage, start, end, , owner] = row;
    for (const resource of [[date, venue, stage], [date, owner]]) {
      const key = JSON.stringify(resource.map(s => s.replace(/\s+/gu, ' ').toLocaleLowerCase('ru')));
      const last = busy.get(key);
      if (last && last.end > start)
        throw Error('Пересечение ' + last.id + ' и ' + id + ' — ' + resource.join(' / '));
      busy.set(key, {id, end});
    }
  }
  return rows;
}

function diffSchedule(before, after) {
  const prior = new Map(before.map(r => [r[0], r]));
  const changes = [];
  const describe = r => r[2] + ' [' + r[1] + '] · ' + r[3] + ' ' + r[6] + '–' + r[7] +
    ' МСК · ' + r[4] + ', ' + r[5] + ' · ' + r[8] + ' (' + r[0] + ') · ' + r[9] +
    (r[10] ? ' · ' + r[10] : '');
  for (const row of after) {
    const old = prior.get(row[0]);
    prior.delete(row[0]);
    if (!old) changes.push('Добавлено · ' + describe(row));
    else {
      const fields = [];
      row.forEach((v, i) => {
        if (v !== old[i]) fields.push(LABEL[i] + ' ' + (old[i] || '∅') + ' → ' + (v || '∅'));
      });
      if (fields.length) changes.push('Изменено · ' + describe(row) + '\n' + fields.join(' · '));
    }
  }
  for (const row of prior.values()) changes.push('Снято · ' + describe(row));
  return changes;
}

function toCsv(rows) {
  const cell = v => /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  return [HEADER, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Сценплан')
    .addItem('Проверить изменения', 'previewSchedule')
    .addItem('Скачать CSV', 'downloadSchedule').addToUi();
}

function readRows_(sheet) {
  if (!sheet) throw Error('Создайте лист «Расписание».');
  return parseSchedule(sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 1), HEADER.length).getDisplayValues());
}

function state_() {
  const book = SpreadsheetApp.getActive();
  const sheet = book.getSheetByName(SUMMARY);
  if (sheet && sheet.getRange('A1').getNote() !== MARK)
    throw Error('Лист «' + SUMMARY + '» уже занят. Переименуйте его перед запуском.');
  const before = sheet ? readRows_(sheet) : [];
  const rows = readRows_(book.getSheetByName('Расписание'));
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify([before, rows]),
                                         Utilities.Charset.UTF_8);
  return {book, sheet, rows, token: Utilities.base64EncodeWebSafe(digest), changes: diffSchedule(before, rows)};
}

function previewSchedule() {
  const {token, changes} = state_();
  if (!changes.length) return SpreadsheetApp.getUi().alert('Изменений нет.');
  const html = HtmlService.createHtmlOutput('<p>Текст для команды. Скопируйте вручную.</p>' +
    '<textarea readonly style="width:98%;height:280px" onclick="this.select()">')
    .appendUntrusted(changes.join('\n\n')).append(`</textarea>
      <button onclick="this.disabled=true;google.script.run
        .withFailureHandler(e=>document.getElementById('msg').textContent=e.message)
        .withSuccessHandler(()=>document.getElementById('msg').textContent='Сводка обновлена.')
        .acceptSchedule('${token}')">Принять изменения</button><p id="msg"></p>`);
  SpreadsheetApp.getUi().showModalDialog(html.setWidth(640).setHeight(420), 'Изменений — ' + changes.length);
}

function acceptSchedule(token) {
  const lock = LockService.getDocumentLock();
  lock.waitLock(5000);
  try {
    const state = state_();
    if (state.token !== token) throw Error('Данные изменились. Откройте проверку заново.');
    const sheet = state.sheet || state.book.insertSheet(SUMMARY);
    if (!state.sheet) {
      sheet.getRange('A1').setNote(MARK);
      sheet.setFrozenRows(1);
      sheet.getRange(1, 1, 1, HEADER.length).setFontWeight('bold');
    }
    const grid = [HEADER, ...state.rows];
    const oldLength = sheet.getLastRow();
    while (grid.length < oldLength) grid.push(HEADER.map(() => ''));
    if (grid.length > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), grid.length - sheet.getMaxRows());
    sheet.getRange(1, 1, grid.length, HEADER.length).setNumberFormat('@').setValues(grid);
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
}

function downloadSchedule() {
  const rows = readRows_(SpreadsheetApp.getActive().getSheetByName('Расписание'));
  const csv = Utilities.base64Encode(toCsv(rows), Utilities.Charset.UTF_8);
  const html = HtmlService.createHtmlOutput('<a download="schedule.csv" href="data:text/csv;charset=utf-8;base64,' +
    csv + '">Скачать schedule.csv</a>');
  SpreadsheetApp.getUi().showModalDialog(html.setHeight(80), 'Расписание · UTF-8');
}
