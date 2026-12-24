/**
 * KRG Sync: keeps one private copy of each app's data in this Google Sheet.
 * It can only open this one sheet, nothing else in the Drive.
 * @OnlyCurrentDoc
 */
var CHUNK = 45000; // a cell holds at most 50,000 characters
var APPS = /^[a-z][a-z0-9-]{1,30}$/;

/** Run once by hand (choose "setup" at the top, press Run): asks for permission and writes the key into the tab "Key". */
function setup() {
  var sheet = tab_('Key');
  if (!sheet.getRange('B1').getValue()) {
    sheet.getRange('A1:B1').setValues([['Key', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '')]]);
  }
}

function doGet() { return reply_({ ok: true, service: 'KRG Sync' }); }

/** Body: {key, app, op:'get', rev?} or {key, app, op:'put', base, at, data}. `data` is text, `base` the rev it was built on. */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var q = JSON.parse(e.postData.contents);
    var key = String(tab_('Key').getRange('B1').getValue());
    if (key.length < 32 || q.key !== key) return reply_({ ok: false, code: 'key' });
    if (!APPS.test(q.app) || q.app === 'key') return reply_({ ok: false, code: 'app' });
    if (!lock.tryLock(10000)) return reply_({ ok: false, code: 'busy' });
    var sheet = tab_(q.app), now = read_(sheet);
    if (q.op === 'get') return reply_(q.rev === now.rev ? { ok: true, rev: now.rev, same: true } : { ok: true, rev: now.rev, data: now.data });
    if (q.op !== 'put' || typeof q.data !== 'string') return reply_({ ok: false, code: 'op' });
    if (q.base !== now.rev) return reply_({ ok: false, code: 'conflict', rev: now.rev, data: now.data });
    write_(sheet, now, q.data, q.at);
    return reply_({ ok: true, rev: now.rev + 1 });
  } catch (err) {
    return reply_({ ok: false, code: 'error', message: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

/* A1 = {rev, at, len, parts}; A2, A3 … = the data, each piece with "~" in front so that it is never read as a formula. */
function read_(sheet) {
  var rows = sheet.getLastRow();
  if (!rows) return { rev: 0, data: null, rows: 0 };
  var v = sheet.getRange(1, 1, rows, 1).getValues().map(function (r) { return String(r[0]); });
  var meta = JSON.parse(v[0]);
  var data = v.slice(1, 1 + meta.parts).map(function (s) { return s.slice(1); }).join('');
  if (data.length !== meta.len) throw new Error('stored data is incomplete');
  return { rev: meta.rev, data: data, rows: rows };
}
function write_(sheet, old, data, at) {
  var parts = [];
  for (var i = 0; i < data.length; i += CHUNK) parts.push(['~' + data.slice(i, i + CHUNK)]);
  var out = [[JSON.stringify({ rev: old.rev + 1, at: at, len: data.length, parts: parts.length })]].concat(parts);
  while (out.length < old.rows) out.push(['']);
  if (sheet.getMaxRows() < out.length) sheet.insertRowsAfter(sheet.getMaxRows(), out.length - sheet.getMaxRows());
  sheet.getRange(1, 1, out.length, 1).setValues(out); // one call, so a reader never sees half of it
  SpreadsheetApp.flush();
}
function tab_(name) {
  var file = SpreadsheetApp.getActiveSpreadsheet();
  return file.getSheetByName(name) || file.insertSheet(name);
}
function reply_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
