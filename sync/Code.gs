/**
 * KRG Sync, version 2: keeps one private copy of each app's data in this Google Sheet, and photos in the folder "Morrow" of
 * your Drive. It can open this one sheet and the files that it made itself, nothing else in the Drive.
 * Needs appsscript.json from the same folder: it names these permissions and switches on the Drive service.
 * @OnlyCurrentDoc
 */
var CHUNK = 45000; // a cell holds at most 50,000 characters
var APPS = /^[a-z][a-z0-9-]{1,30}$/;

var FOLDERS = ['Table/Recipes', 'Table/Products', 'Table/Meal History', 'Table/Receipts', 'Backups'];

/** Run once by hand (choose "setup" at the top, press Run): asks for permission, writes the key into the tab "Key" and makes the folders. */
function setup() {
  var sheet = tab_('Key');
  if (!sheet.getRange('B1').getValue()) {
    sheet.getRange('A1:B1').setValues([['Key', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '')]]);
  }
  FOLDERS.forEach(function (p) { folder_(p.split('/')); });
}

function doGet() { return reply_({ ok: true, service: 'KRG Sync', version: 2 }); }

/** Body: {key, app, op:'get', rev?} or {key, app, op:'put', base, at, data}. `data` is text, `base` the rev it was built on. */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var q = JSON.parse(e.postData.contents);
    var key = String(tab_('Key').getRange('B1').getValue());
    if (key.length < 32 || q.key !== key) return reply_({ ok: false, code: 'key' });
    if (!APPS.test(q.app) || q.app === 'key') return reply_({ ok: false, code: 'app' });
    if (q.op === 'file.get') return reply_(getFile_(q));
    if (!lock.tryLock(10000)) return reply_({ ok: false, code: 'busy' });
    if (q.op === 'file.put') return reply_(putFile_(q));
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

/* ---------- photos ----------
   {op:'file.put', id, path:['Table','Recipes'], name, type, b64} -> {ok, file}   the same id again gives the same file
   {op:'file.get', file} -> {ok, type, b64}
   Every file and folder carries a private note (appProperties) with its id, so nothing is made twice, even after a lost answer. */
var TYPES = /^(image\/(webp|jpeg)|application\/pdf)$/;
function putFile_(q) {
  if (typeof q.id !== 'string' || !q.id || !TYPES.test(q.type) || typeof q.b64 !== 'string' || q.b64.length > 14e6 || !Array.isArray(q.path)) return { ok: false, code: 'file' };
  var mark = mark_('file:' + q.id), old = find_(mark);
  if (old) return { ok: true, file: old };
  var name = String(q.name || 'Photo').replace(/[\\/\n]/g, ' ').slice(0, 150);
  var blob = Utilities.newBlob(Utilities.base64Decode(q.b64), q.type, name);
  var f = Drive.Files.create({ name: name, mimeType: q.type, parents: [folder_(q.path)], appProperties: { morrow: mark } }, blob, { fields: 'id' });
  return { ok: true, file: f.id };
}
function getFile_(q) {
  if (!/^[\w-]{10,100}$/.test(q.file || '')) return { ok: false, code: 'file' };
  var r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + q.file + '?alt=media', { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (r.getResponseCode() === 404) return { ok: false, code: 'gone' };
  if (r.getResponseCode() !== 200) return { ok: false, code: 'error', message: 'Drive answered ' + r.getResponseCode() };
  return { ok: true, type: r.getBlob().getContentType(), b64: Utilities.base64Encode(r.getBlob().getBytes()) };
}
function mark_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
function find_(mark) {
  var l = Drive.Files.list({ q: "appProperties has { key='morrow' and value='" + mark + "' } and trashed = false", fields: 'files(id)', pageSize: 1 }).files;
  return l && l.length ? l[0].id : null;
}
/** The folder Morrow/<path>. Its id is kept; a folder that was moved or renamed stays the right one, a deleted one is made again. */
function folder_(path) {
  if (path.length > 4 || path.some(function (p) { return !/^[A-Za-z0-9 -]{1,40}$/.test(p); })) throw new Error('unknown folder');
  var props = PropertiesService.getScriptProperties(), parent = null, at = 'Morrow';
  ['Morrow'].concat(path).forEach(function (name, i) {
    if (i) at += '/' + name;
    var id = props.getProperty('folder:' + at);
    if (id) { try { if (Drive.Files.get(id, { fields: 'id,trashed' }).trashed) id = null; } catch (e) { id = null; } }
    if (!id) {
      id = find_(mark_('folder:' + at)) || Drive.Files.create({ name: name, mimeType: 'application/vnd.google-apps.folder', parents: parent ? [parent] : undefined, appProperties: { morrow: mark_('folder:' + at) } }, null, { fields: 'id' }).id;
      props.setProperty('folder:' + at, id);
    }
    parent = id;
  });
  return parent;
}
