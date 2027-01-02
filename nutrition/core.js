// KogsNutrition pure logic (see ARCHITECTURE.md). No DOM, no storage, no clock of its own.
(function (root) {
'use strict';
const ROWS = typeof module !== 'undefined' && module.exports ? require('./generic-foods.js') : root.GENERIC_ROWS;

const NKEYS = ['kcal', 'fat', 'sat', 'carb', 'sugar', 'fibre', 'protein', 'salt'];
const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
const LOCS = ['pantry', 'fridge', 'freezer'];
const LOT_UNITS = ['g', 'ml', 'pc', 'portion'];
const WHY = ['add', 'eat', 'cook', 'waste', 'correct', 'split', 'undo'];
const TABLES = ['foods', 'diary', 'lots', 'recipes', 'shop', 'buys', 'hints', 'marks', 'water', 'plan', 'media'];
// tables that documents saved by an older version do not have
const LATER = ['marks', 'water', 'plan', 'media'];
const MASS = { g: 1, kg: 1000, dag: 10 };
const VOLUME = { ml: 1, cl: 10, dl: 100, l: 1000, tbsp: 15, tsp: 5 };
const ALIASES = { el: 'tbsp', tl: 'tsp', stk: 'pc', 'stück': 'pc', pcs: 'pc', pkg: 'pack', pck: 'pack', liter: 'l' };

class KNError extends Error {
  constructor(code, message) { super(message || code); this.name = 'KNError'; this.code = code; }
}
const fail = (code, message) => { throw new KNError(code, message); };

const has = (o, k) => o != null && Object.prototype.hasOwnProperty.call(o, k);
const get = (o, k) => (has(o, k) ? o[k] : null);
const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const isNum = x => typeof x === 'number' && Number.isFinite(x);
const round = (x, digits) => { const f = 10 ** digits; return Math.round((x + Number.EPSILON) * f) / f; };
const r3 = x => round(x, 3);
const text = x => (typeof x === 'string' ? x.trim() : '');

/* ---------- numbers, units, quantities ---------- */

// Only non-negative amounts exist in this app, so a minus sign is not a number here.
function parseNum(str) {
  if (isNum(str)) return str >= 0 ? str : null;
  const s = String(str ?? '').trim().replace(',', '.');
  const frac = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) return Number(frac[2]) ? Number(frac[1]) / Number(frac[2]) : null;
  return /^(\d+(\.\d*)?|\.\d+)$/.test(s) ? Number(s) : null;
}

// Unknown numbers format as '' so the caller decides what to show instead.
function fmt(num, maxDigits = 2) {
  return isNum(num) ? String(round(num, maxDigits)) : '';
}

function unit(u) {
  const s = String(u ?? '').trim().toLowerCase().replace(/\.$/, '');
  const c = get(ALIASES, s) || s;
  return has(MASS, c) || has(VOLUME, c) || ['pc', 'pack', 'portion'].includes(c) ? c : null;
}

// Units that are only counted ("2 cups"), and any other word someone wrote: the shopping list and recipes keep them as
// they are. They add up with the same word only, and are never turned into an amount of stock.
const COUNTED = { cup: 'cup', cups: 'cup', tasse: 'cup', tassen: 'cup', clove: 'clove', cloves: 'clove', zehe: 'clove', zehen: 'clove', can: 'can', cans: 'can', tin: 'can', tins: 'can', dose: 'can', dosen: 'can',
  pinch: 'pinch', pinches: 'pinch', prise: 'pinch', prisen: 'pinch', bunch: 'bunch', bunches: 'bunch', bund: 'bunch', slice: 'slice', slices: 'slice', scheibe: 'slice', scheiben: 'slice' };
function anyUnit(u) {
  const s = String(u ?? '').trim().toLowerCase().replace(/\.$/, '');
  return unit(s) || get(COUNTED, s) || s.slice(0, 20) || null;
}

// Result is always in g, ml or pc; "6 x 1,5 l" is the total.
function parseQty(str) {
  const m = String(str ?? '').trim().toLowerCase()
    .match(/^(?:(\d+)\s*[x×*]\s*)?(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+)\s*([a-zü]+)\.?(?:\s*[℮e])?$/);
  if (!m) return null;
  const u = unit(m[3]);
  const q = parseNum(m[2]) * (m[1] ? Number(m[1]) : 1);
  if (!(q > 0)) return null;
  if (has(MASS, u)) return { q: r3(q * MASS[u]), u: 'g' };
  if (has(VOLUME, u)) return { q: r3(q * VOLUME[u]), u: 'ml' };
  return u === 'pc' ? { q, u } : null;
}

function toBase(food, q, u) {
  const c = unit(u);
  if (!c || !isNum(q) || q < 0) return null;
  if (has(MASS, c)) return { q: q * MASS[c], u: 'g' };
  if (has(VOLUME, c)) return { q: q * VOLUME[c], u: 'ml' };
  const size = food && (c === 'pc' ? food.piece : c === 'pack' ? food.pack : food.serving);
  if (!size || !(size.q > 0)) return null;
  // a size may itself be counted ("pack of 6 pc"), but never refer back to a pack or portion
  const su = unit(size.u);
  if (su === 'pack' || su === 'portion' || (su === 'pc' && c === 'pc')) return null;
  return toBase(food, q * size.q, su);
}

// Amount q of unit `from` expressed in unit `to`, or null when the food cannot tell.
function convert(food, q, from, to) {
  const f = unit(from), t = unit(to);
  if (!isNum(q)) return null;
  if (anyUnit(from) && anyUnit(from) === anyUnit(to)) return q;
  if (!f || !t) return null;
  // a counted pack ("6 pc"), or one of unknown size, converts to pieces without any weight
  if (f === 'pack' && t === 'pc') {
    const p = food && food.pack;
    if (!p || unit(p.u) === 'pc') return q * (p ? p.q : 1);
  }
  const a = toBase(food, q, f), one = toBase(food, 1, t);
  return a && one && a.u === one.u && one.q > 0 ? a.q / one.q : null;
}

/* ---------- nutrients ---------- */

const blankN = () => Object.fromEntries(NKEYS.map(k => [k, null]));
const mapN = fn => Object.fromEntries(NKEYS.map(k => [k, fn(k)]));
const cleanN = n => mapN(k => (n && isNum(n[k]) && n[k] >= 0 ? n[k] : null));
const timesN = (n, factor) => mapN(k => (n && isNum(n[k]) ? round(n[k] * factor, 6) : null));

function nutrients(food, q, u) {
  const b = toBase(food, q, u);
  if (!b || !food || b.u !== food.per) return blankN();
  return timesN(food.n, b.q / 100);
}

function sumN(list) {
  return mapN(k => {
    let v = 0, known = 0;
    for (const n of list) if (n && isNum(n[k])) { v += n[k]; known++; }
    return { v: known ? round(v, 6) : null, known, total: list.length };
  });
}
const divideSum = (sum, by) => mapN(k => ({ ...sum[k], v: sum[k].v === null ? null : round(sum[k].v / by, 6) }));

// A value counts only when every part of the sum has it; otherwise it stays unknown.
const complete = partial => mapN(k => (partial[k].total && partial[k].known === partial[k].total ? partial[k].v : null));

/* ---------- barcodes ---------- */

const KINDS = { 8: 'EAN8', 12: 'UPCA', 13: 'EAN13', 14: 'GTIN14' };

function checkDigit(body) {
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += Number(body[body.length - 1 - i]) * (i % 2 ? 1 : 3);
  return (10 - (sum % 10)) % 10;
}

function checkCode(str) {
  const code = String(str ?? '').replace(/[\s-]/g, '');
  const kind = get(KINDS, code.length);
  const bad = reason => ({ ok: false, code, kind: kind || null, internal: false, reason });
  if (!/^\d+$/.test(code)) return bad('A barcode has digits only.');
  if (!kind) return bad('A barcode has 8, 12, 13 or 14 digits.');
  if (checkDigit(code.slice(0, -1)) !== Number(code.slice(-1))) return bad('The check digit does not match. Please check the number.');
  const ean13 = code.length === 12 ? '0' + code : code;
  const internal = ean13.length === 13 && /^(2|02|04)/.test(ean13);
  return { ok: true, code, kind, internal, reason: null };
}

function gtin14(code) {
  const s = String(code ?? '').replace(/[\s-]/g, '');
  return /^\d{1,14}$/.test(s) ? s.padStart(14, '0') : null;
}
const sameCode = (a, b) => gtin14(a) !== null && gtin14(a) === gtin14(b);

/* ---------- foods ---------- */

const OFF_FIELDS = {
  kcal: 'energy-kcal_100g', fat: 'fat_100g', sat: 'saturated-fat_100g', carb: 'carbohydrates_100g',
  sugar: 'sugars_100g', fibre: 'fiber_100g', protein: 'proteins_100g', salt: 'salt_100g'
};

function offNumbers(nm, warnings) {
  const read = (field, max, label) => {
    const x = nm[field];
    if (x === undefined || x === null || x === '') return null;
    if (isNum(x) && x >= 0 && x <= max) return x;
    warnings.push(`Implausible value for ${label} ignored.`);
    return null;
  };
  const n = mapN(k => read(OFF_FIELDS[k], k === 'kcal' ? 950 : 100, k));
  if (nm[OFF_FIELDS.kcal] === undefined) {
    const kj = read('energy-kj_100g', 950 * 4.184, 'energy (kJ)');
    if (kj !== null) { n.kcal = round(kj / 4.184, 1); warnings.push('Energy calculated from kJ.'); }
  }
  if (nm[OFF_FIELDS.salt] === undefined) {
    const sodium = read('sodium_100g', 40, 'sodium');
    if (sodium !== null) n.salt = round(sodium * 2.5, 4);
  }
  if ((n.fat || 0) + (n.carb || 0) + (n.protein || 0) > 105) warnings.push('Fat, carbohydrate and protein add up to more than 100 g. Please check the label.');
  return n;
}

function offBrand(brands) {
  const list = Array.isArray(brands) ? [...brands] : [brands];
  // search answers give lower-case tags such as "xx:clever"; tags after the first are often product lines
  if (Array.isArray(brands)) list.length = Math.min(list.length, 1);
  return list.map(b => text(b).replace(/^[a-z]{2}:(.)(.*)$/, (_, a, z) => a.toUpperCase() + z.replaceAll('-', ' '))).filter(Boolean).join(', ');
}

// Reads "30 g" as well as "1 bar (30 g)".
function offSize(str) {
  const inner = String(str ?? '').match(/\(([^)]*)\)/);
  return parseQty(str) || (inner ? parseQty(inner[1]) : null);
}

function fromOff(product, now) {
  const p = product || {};
  const warnings = [];
  const code = String(p.code ?? '').replace(/\D/g, '');
  let pack = parseQty(p.quantity);
  const pqUnit = unit(p.product_quantity_unit);
  const pq = parseNum(p.product_quantity);
  if (!pack && pq > 0 && pqUnit) pack = parseQty(`${pq} ${pqUnit}`);
  const per = has(VOLUME, pqUnit) || (pack && pack.u === 'ml') ? 'ml' : 'g';
  const name = text(p.product_name_de) || text(p.product_name) || text(p.product_name_en);
  if (!name) warnings.push('No product name. Please add one.');
  // an empty list usually means nobody entered allergens, so it stays "unknown"
  const tags = Array.isArray(p.allergens_tags) ? p.allergens_tags.map(a => text(a).replace(/^[a-z]{2}:/, '')).filter(Boolean) : [];
  const food = {
    id: 'off:' + gtin14(code), kind: 'product', name: name || code, brand: offBrand(p.brands), code: code || null,
    src: { p: 'off', id: code, at: now, url: 'https://world.openfoodfacts.org/product/' + code },
    per, n: offNumbers(isObj(p.nutriments) ? p.nutriments : {}, warnings),
    pack, serving: offSize(p.serving_size), piece: null, allergens: tags.length ? tags : null,
    edited: false, fav: false, aisle: '', at: now, up: now
  };
  return { food, warnings };
}

// `de` (German names) is an extra field so that search finds both languages.
function genericFood([ndb, name, de, , v, piece]) {
  return {
    id: 'usda:' + ndb, kind: 'generic', name, de, brand: '', code: null,
    src: { p: 'usda', id: ndb, at: 0, url: 'https://fdc.nal.usda.gov/' },
    per: 'g', n: Object.fromEntries(NKEYS.map((k, i) => [k, v[i]])),
    pack: null, serving: null, piece: piece ? { q: piece, u: 'g' } : null, allergens: null, edited: false, fav: false, aisle: '', at: 0, up: 0
  };
}
const genericFoods = () => ROWS.map(genericFood);

let genericById = null;
function findFood(state, id) {
  if (!id) return null;
  if (has(state.foods, id)) return state.foods[id];
  genericById ||= new Map(genericFoods().map(f => [f.id, f]));
  return genericById.get(id) || null;
}

// Folds umlauts and their "ae/oe/ue" spellings onto the plain vowel, on both sides of a comparison.
function norm(s) {
  return String(s ?? '').toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/([aou])e/g, '$1').replace(/\s+/g, ' ').trim();
}

// One search for every list. test: all words are in the texts, in any order. ranges: where they stand in the text as it is
// shown, as [from, to] without overlaps, so that a list can mark them.
function matcher(query) {
  const words = [...new Set(norm(query).split(' ').filter(Boolean))];
  const test = (...texts) => { const hay = texts.map(norm).join(' '); return words.every(w => hay.includes(w)); };
  function ranges(shown) {
    const from = [], to = [];
    let plain = '', at = 0, vowel = false;
    for (const ch of String(shown ?? '')) {
      const end = at + ch.length;
      for (const c of /\s/.test(ch) ? ' ' : ch.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '')) {
        // "ae" counts as "a", like in norm
        if (c === 'e' && vowel) { to[to.length - 1] = end; vowel = false; continue; }
        plain += c; from.push(at); to.push(end);
        vowel = 'aou'.includes(c);
      }
      at = end;
    }
    const hits = [];
    for (const w of words) for (let i = plain.indexOf(w); i >= 0; i = plain.indexOf(w, i + w.length)) hits.push([from[i], to[i + w.length - 1]]);
    const out = [];
    for (const [a, b] of hits.sort((x, y) => x[0] - y[0])) {
      const last = out[out.length - 1];
      if (last && a <= last[1]) last[1] = Math.max(last[1], b); else out.push([a, b]);
    }
    return out;
  }
  return { words, test, ranges };
}

function searchLocal(state, query, limit = 20) {
  const q = norm(query);
  const find = matcher(query);
  const lastUse = new Map();
  for (const e of Object.values(state.diary)) if (e.foodId) lastUse.set(e.foodId, Math.max(e.at, lastUse.get(e.foodId) || 0));
  const isCode = /^\d{8,14}$/.test(q);
  const rank = (food, saved) => {
    const names = [food.name, ...String(food.de || '').split(',')].map(norm);
    if (!(isCode ? sameCode(food.code, q) : find.test(food.name, food.de, food.brand))) return null;
    // the whole name, its beginning, the beginning of a word, anywhere
    const starts = !q ? 3 : names.includes(q) ? 0 : names.some(n => n.startsWith(q)) ? 1 : names.some(n => n.includes(' ' + q)) ? 2 : 3;
    return { food, key: [saved ? 0 : 1, starts, food.fav ? 0 : 1, -(lastUse.get(food.id) || 0)] };
  };
  const found = [
    ...Object.values(state.foods).map(f => rank(f, true)),
    ...genericFoods().filter(f => !has(state.foods, f.id)).map(f => rank(f, false))
  ].filter(Boolean);
  found.sort((a, b) => {
    const i = a.key.findIndex((v, j) => v !== b.key[j]);
    return i < 0 ? a.food.name.localeCompare(b.food.name) : a.key[i] - b.key[i];
  });
  return found.slice(0, limit).map(x => x.food);
}

/* ---------- dates (local calendar days, never UTC) ---------- */

const pad = n => String(n).padStart(2, '0');
function ymd(date) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const parts = s => s.split('-').map(Number);
function addDays(s, n) {
  const [y, m, d] = parts(s);
  return ymd(new Date(y, m - 1, d + n));
}
const isYmd = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && addDays(s, 0) === s;
function monday(s) {
  const [y, m, d] = parts(s);
  return addDays(s, -((new Date(y, m - 1, d).getDay() + 6) % 7));
}
const needDate = d => (isYmd(d) ? d : fail('bad_input', 'A date (YYYY-MM-DD) is needed.'));

/* ---------- stock reads ---------- */

function quantities(state) {
  const sums = new Map();
  for (const m of Object.values(state.moves)) sums.set(m.lotId, (sums.get(m.lotId) || 0) + m.q);
  for (const [k, v] of sums) sums.set(k, r3(v));
  return sums;
}

function lotQty(state, lotId) {
  let sum = 0;
  for (const m of Object.values(state.moves)) if (m.lotId === lotId) sum += m.q;
  return r3(sum);
}

const usedUp = (lot, day) => lot.date.kind === 'use_by' && lot.date.d < day;

function lotState(lot, today) {
  const { kind, d } = lot.date;
  if (kind === 'unknown' || !d) return 'nodate';
  if (d < today) return kind === 'use_by' ? 'blocked' : 'check';
  return d <= addDays(today, 3) ? 'soon' : 'ok';
}

const firstOut = (a, b) =>
  (a.date.d || '9999').localeCompare(b.date.d || '9999') ||
  (a.cooked || a.bought || '').localeCompare(b.cooked || b.bought || '') || a.at - b.at;

function stock(state, today) {
  needDate(today);
  const sums = quantities(state);
  return Object.values(state.lots)
    .filter(lot => sums.get(lot.id) > 0)
    .sort(firstOut)
    .map(lot => ({ lot, q: sums.get(lot.id), food: findFood(state, lot.foodId), state: lotState(lot, today) }));
}

// Ids decide when both sides have one; otherwise the names do.
const sameThing = (a, b) => (a.foodId && b.foodId ? a.foodId === b.foodId : !!norm(a.name) && norm(a.name) === norm(b.name));

// inStock: stock(state, today), handed in by a caller that asks for many things at once
const matching = (state, wanted, today, inStock = stock(state, today)) => {
  const name = wanted.name || findFood(state, wanted.foodId)?.name;
  return inStock.filter(s => s.state !== 'blocked' && sameThing({ foodId: wanted.foodId, name }, s.lot));
};

// Sum of the lots in unit `to`; lots that cannot be converted are left out (count says how many fit).
function total(entries, fallbackFood, to) {
  let q = 0, count = 0;
  for (const s of entries) {
    const x = convert(s.food || fallbackFood, s.q, s.lot.unit, to);
    if (x !== null) { q += x; count++; }
  }
  return { q: r3(q), count };
}

function available(state, wanted, today) {
  const lots = matching(state, wanted, today);
  const food = findFood(state, wanted.foodId);
  const u = [food?.per, ...lots.map(s => s.lot.unit)].find(x => x && total(lots, food, x).count) || null;
  return { q: u ? total(lots, food, u).q : 0, u, lots };
}

// Returns [{lotId, q, u}] in each lot's unit; covers less than asked when stock is short.
function pickLots(state, foodId, q, u, today) {
  const picks = [];
  let left = q;
  for (const s of matching(state, { foodId }, today)) {
    if (!(left > 0.0005)) break;
    const food = s.food || findFood(state, foodId);
    const want = convert(food, left, u, s.lot.unit);
    if (want === null) continue;
    const take = r3(Math.min(want, s.q));
    if (!(take > 0)) continue;
    picks.push({ lotId: s.lot.id, q: take, u: s.lot.unit });
    left = take >= r3(want) ? 0 : left - convert(food, take, s.lot.unit, u);
  }
  return picks;
}

/* ---------- the shopping list on several devices ----------
   Two devices may change the same line at once: one ticks it, the other wants more of it. So each field of a changed line
   remembers when it changed (`f`), and its amount is kept as one typed amount plus what was added to it:
     a = {q, u, t: when it was typed, p: {id: [q, u, t]}: additions, s: ids of the additions and purchases already in q}
     g = {id of the purchase: [q, u, t]}: how much of the line was bought
   `q` and `u` of the line show what is still open (once all is bought: what it was). So something added on one device while
   the line was bought on another stays open. A line without `f` and `a` has not been changed since it was made. */
const SHOP_FIELDS = ['name', 'foodId', 'aisle', 'need', 'src', 'checked', 'bought', 'plan'];
const newest = r => Math.max(r.a ? r.a.t : 0, ...Object.values(r.f || {}), ...[...Object.values(r.a?.p || {}), ...Object.values(r.g || {})].map(x => x[2]));
const counted = r => [...Object.keys(r.a?.p || {}), ...Object.keys(r.g || {})].sort();
function withStamps(r) {
  // an older version of the app changes a line without keeping these stamps: then all of it counts as changed at that time
  if (r.f && r.a && newest(r) === r.up) return r;
  return { ...r, f: Object.fromEntries(SHOP_FIELDS.map(k => [k, r.up])), a: { q: r.q, u: r.u, t: r.up, p: r.a?.p || {}, s: counted(r) } };
}
function sumOf(r) {
  const { q, u, p, s } = r.a;
  const more = Object.entries(p).filter(([id]) => !s.includes(id)).sort(([x], [y]) => (x < y ? -1 : 1));
  let sum = q, un = u;
  for (const [, [n, v]] of more) {
    if (n === 0) continue; // taken back
    if (sum === null) { sum = n; un = v; continue; }
    const c = n === null ? null : convert(null, n, v, un);
    if (c !== null) sum += c;
  }
  const out = { ...r, q: sum === null ? null : r3(sum), u: sum === null ? null : un };
  const bought = Object.entries(r.g || {}).filter(([id, x]) => !s.includes(id) && x[0] !== 0);
  if (!bought.length || sum === null) return out;
  const open = r3(sum - bought.reduce((n, [, [x, v]]) => n + (x === null ? 0 : convert(null, x, v, un) ?? 0), 0));
  if (open <= 0) return { ...out, bought: true, checked: true };
  // a tick from before the purchase belonged to what was bought
  return { ...out, q: open, bought: false, checked: r.bought && r.f.checked <= r.f.bought ? false : r.checked };
}
function stamped(record, { plus, take, ...patch }, up) {
  const old = withStamps(record), f = { ...old.f };
  for (const k of SHOP_FIELDS) if (k in patch) f[k] = up;
  let a = old.a;
  if (plus) a = { ...a, p: { ...a.p, [plus.id]: [plus.q, plus.u, up] } };
  if ('q' in patch) {
    a = { q: patch.q, u: 'u' in patch ? patch.u : old.u, t: up, p: a.p, s: counted({ ...old, a }) };
    if (old.g) f.bought = f.checked = up; // typed anew after a purchase: what stands there now counts
  }
  const next = { ...old, ...patch, f, a, up };
  if (take) next.g = { ...old.g, [take.id]: [take.q, take.u, up] };
  if (newest(next) < up) f.name = up; // nothing of the above changed: the line itself was touched
  return sumOf(next);
}
// the same text for the same content, whatever the order of the keys
const plain = x => JSON.stringify(x, (k, v) => (isObj(v) ? Object.fromEntries(Object.keys(v).sort().map(i => [i, v[i]])) : v));
const later = (x, tx, y, ty) => (tx !== ty ? tx > ty : (plain(x) ?? '') >= (plain(y) ?? ''));
function mergeLine(one, two) {
  const x = withStamps(one), y = withStamps(two);
  const out = { ...(later(x, x.up, y, y.up) ? { ...y, ...x } : { ...x, ...y }), f: {} };
  for (const k of SHOP_FIELDS) {
    const mine = later(x[k], x.f[k], y[k], y.f[k]);
    out[k] = mine ? x[k] : y[k];
    if (out[k] === undefined) delete out[k];
    out.f[k] = Math.max(x.f[k], y.f[k]);
  }
  const typed = later([x.a.q, x.a.u, x.a.s], x.a.t, [y.a.q, y.a.u, y.a.s], y.a.t) ? x.a : y.a;
  const both = (m, n) => { const all = { ...m }; for (const [id, v] of Object.entries(n)) if (!all[id] || later(v, v[2], all[id], all[id][2])) all[id] = v; return all; };
  out.a = { ...typed, p: both(x.a.p, y.a.p) };
  if (x.g || y.g) out.g = both(x.g || {}, y.g || {});
  out.at = Math.min(x.at, y.at);
  out.up = newest(out);
  return sumOf(out);
}
// The same thing written on the list on two devices that did not know of each other becomes one line, as it would on one device.
function foldLines(merged) {
  // a line that was joined here lives on elsewhere, ticked for example: then it counts there and no longer in the other line
  for (const k of Object.values(merged.shop)) for (const [id, [q, u, t]] of Object.entries(k.a?.p || {})) {
    const own = q !== 0 && !k.a.s.includes(id) && merged.shop[id];
    if (!own || own.up <= t) continue;
    const line = merged.shop[k.id], a = { ...line.a, p: { ...line.a.p, [id]: [0, u, own.up] } }, up = Math.max(line.up, own.up);
    merged.shop[k.id] = sumOf({ ...line, a, up });
  }
  const open = Object.values(merged.shop).filter(i => !i.checked && !i.bought && !i.plan).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const kept = [];
  for (const i of open) {
    const n = kept.findIndex(k => sameThing(k, i) && (k.q === null) === (i.q === null) && (i.q === null || convert(null, i.q, i.u, k.u) !== null));
    if (n < 0) { kept.push(i); continue; }
    const k = withStamps(kept[n]), up = Math.max(k.up, i.up);
    const f = { ...k.f, need: up, foodId: k.foodId ? k.f.foodId : up };
    const line = sumOf({ ...k, f, need: [...new Set([...k.need, ...i.need])].sort(), foodId: k.foodId || i.foodId, a: { ...k.a, p: { ...k.a.p, [i.id]: [i.q, i.u, i.up] } }, up });
    kept[n] = merged.shop[line.id] = line;
    delete merged.shop[i.id];
    merged.tomb[i.id] = Math.max(i.up, merged.tomb[i.id] || 0);
  }
}

/* ---------- the other records ----------
   Two devices may change different things of the same recipe, stock or entry. `f` remembers when each field changed ('*': all
   that are not named; without `f` everything counts from `up`), and a merge takes the later one of each. Fields that only
   make sense together share one time, under the name on the right. */
const GROUP = {
  foods: { per: 'n' }, buys: { u: 'q' }, recipes: { serves: 'ing', est: 'ing' },
  lots: { frozen: 'loc', partial: 'n', converted: 'unit', pack: 'unit', unitFrom: 'unit', foodId: 'unit' },
  diary: { u: 'q', n: 'q', moveIds: 'q', lotId: 'q', meal: 'd', slot: 'd' },
  marks: { unitFrom: 'pack', sizeFrom: 'one' }
};
const timesOf = r => (r.f && Math.max(...Object.values(r.f)) === r.up ? r.f : { '*': r.up }); // an older version leaves `f` behind
const groupsOf = (name, ...records) => {
  const all = new Map();
  for (const r of records) for (const k of Object.keys(r)) {
    if (['id', 'at', 'up', 'f'].includes(k)) continue;
    const g = GROUP[name][k] || k;
    all.set(g, (all.get(g) || new Set()).add(k));
  }
  return all;
};
const partOf = (r, keys) => plain([...keys].sort().map(k => r[k] ?? null));
// the same text for the same content
function tidy(r) {
  const { f, ...out } = r, t = timesOf(r), named = Object.fromEntries(Object.entries(t).filter(([k, v]) => k === '*' || v !== t['*']));
  return Object.keys(named).length > 1 ? { ...out, f: named } : out;
}
function mergeRecord(name, x, y) {
  const fx = timesOf(x), fy = timesOf(y), when = (f, g) => f[g] ?? f['*'], f = {}, out = { id: x.id };
  const groups = groupsOf(name, x, y);
  for (const g of [...Object.keys(fx), ...Object.keys(fy)]) if (g !== '*' && !groups.has(g)) groups.set(g, new Set());
  for (const [g, keys] of groups) {
    const a = when(fx, g), b = when(fy, g), px = partOf(x, keys), py = partOf(y, keys), from = a !== b ? (a > b ? x : y) : px >= py ? x : y;
    // an empty field and a missing one say the same, so neither has a time: written as empty then, or the two devices would
    // each keep their own text and send it to each other for ever
    for (const k of keys) { const v = from[k] === undefined && px === py ? (from === x ? y : x)[k] : from[k]; if (v !== undefined) out[k] = v; }
    f[g] = Math.max(a, b);
  }
  return tidy({ ...out, at: Math.min(x.at, y.at), up: Math.max(x.up, y.up), f: { '*': Math.min(...Object.values(f)), ...f } });
}
// a changed record with the times of what changed; the old one when nothing did
function timed(name, old, next, up) {
  const f = { ...timesOf(old) };
  let n = 0;
  for (const [g, keys] of groupsOf(name, old, next)) if (partOf(old, keys) !== partOf(next, keys)) { f[g] = up; n++; }
  return n ? tidy({ ...next, up, f }) : old;
}

/* ---------- operations ---------- */

// A draft of the state: a table is copied the first time it is written, records are replaced, never edited.
function draft(state, op, now) {
  const next = { ...state };
  for (const name of LATER) next[name] ||= {};
  const copied = new Set();
  let serial = 0;
  const table = name => {
    if (!copied.has(name)) { next[name] = { ...next[name] }; copied.add(name); }
    return next[name];
  };
  const tx = {
    state: next, now, today: ymd(now),
    base: op.id, // what new ids begin with
    newId: () => `${tx.base}-${serial++}`,
    start(base) { tx.base = base; serial = 0; },
    put(name, record) {
      if (has(next.tomb, record.id) && next.tomb[record.id] >= record.up) record = { ...record, up: next.tomb[record.id] + 1 };
      const old = get(next[name], record.id);
      // a change is always newer than what it changes, also when the clock of the other device was ahead
      if (old && record.up <= old.up) record = { ...record, up: old.up + 1 };
      if (GROUP[name]) {
        const { f, ...bare } = record;
        record = old ? timed(name, old, bare, record.up) : bare;
      }
      table(name)[record.id] = record;
      if (has(next.tomb, record.id)) delete table('tomb')[record.id];
      return record;
    },
    create(name, fields) { return tx.put(name, { id: tx.newId(), ...fields, at: now, up: now }); },
    update(name, record, patch) {
      const up = Math.max(now, (record.up || 0) + 1);
      return tx.put(name, name === 'shop' ? stamped(record, patch, up) : { ...record, ...patch, up });
    },
    remove(name, id) { const r = table(name)[id]; delete table(name)[id]; table('tomb')[id] = Math.max(now, r?.up || 0); }
  };
  return tx;
}

const need = (tx, name, id) => get(tx.state[name], id) || fail('missing', `Not found: ${id}`);
const positive = q => (isNum(q) && r3(q) > 0 ? q : fail('bad_quantity', 'The amount must be more than 0.'));
const knownUnit = u => unit(u) || fail('bad_unit', `Unknown unit: ${u}`);
const meal = m => (MEALS.includes(m) ? m : fail('bad_input', 'Unknown meal.'));
const place = l => (LOCS.includes(l) ? l : fail('bad_input', 'Unknown place.'));

// Generic foods are copied into the state the first time they are used.
function useFood(tx, id) {
  if (has(tx.state.foods, id)) return tx.state.foods[id];
  const food = findFood(tx.state, id) || fail('missing', `Food not found: ${id}`);
  return tx.put('foods', { ...food, at: tx.now, up: tx.now });
}

// For a food that a saved record only refers to: it may have been deleted since, here or on another device. Its values are unknown then.
const knownFood = (tx, id) => (id && findFood(tx.state, id) ? useFood(tx, id) : null);

// The only way stock changes; returns the move id, or null when nothing changes.
function move(tx, lotId, q, why, ref, id) {
  const amount = r3(q);
  if (!amount) return null;
  if (r3(lotQty(tx.state, lotId) + amount) < 0) fail('not_enough', 'There is not that much left.');
  return tx.put('moves', { id: id || tx.newId(), lotId, q: amount, why, ref, at: tx.now, up: tx.now }).id;
}

function lotAmount(food, lot, q, u) {
  const x = convert(food, q, u, lot.unit);
  if (x === null) fail('bad_unit', `This amount cannot be taken from stock counted in ${lot.unit}.`);
  return r3(x) > 0 ? x : fail('bad_quantity', 'The amount is too small.');
}

function lotDate(date) {
  if (!date || date.kind === 'unknown') return { kind: 'unknown', d: null };
  if (!['best_before', 'use_by'].includes(date.kind)) fail('bad_input', 'Unknown kind of date.');
  return { kind: date.kind, d: needDate(date.d) };
}

function newLot(tx, fields, q, why, ref) {
  const lot = tx.create('lots', {
    kind: 'food', foodId: null, recipeId: null, loc: 'pantry', date: lotDate(null),
    bought: null, opened: null, cooked: null, frozen: null, n: null, ...fields
  });
  move(tx, lot.id, q, why, ref || lot.id);
  return lot;
}

// Packs, portions and kg become g/ml when the food allows it; a pack of unknown weight counts as pieces.
function stockAmount(food, q, u) {
  const c = knownUnit(u);
  if (c === 'pc') return { q, unit: 'pc' };
  if (c === 'pack' && (!food?.pack || unit(food.pack.u) === 'pc')) return { q: convert(food, q, c, 'pc'), unit: 'pc' };
  const b = toBase(food, q, c);
  return b ? { q: b.q, unit: b.u } : fail('bad_unit', 'This food has no weight for that unit.');
}

function addStock(tx, food, name, op, extra) {
  const amount = stockAmount(food, positive(op.q), op.u);
  const loc = place(extra.loc || 'pantry');
  return newLot(tx, {
    foodId: food ? food.id : null, name, unit: amount.unit, loc,
    // counted in packs whose weight is not known; for everything that adds up, one pack is one piece
    ...(amount.unit === 'pc' && { pack: knownUnit(op.u) === 'pack' && !food?.pack, unitFrom: extra.unitFrom || 'me' }), date: lotDate(extra.date),
    bought: extra.bought || null, opened: extra.opened || null, frozen: loc === 'freezer' ? tx.today : null
  }, positive(amount.q), 'add');
}

function addEntry(tx, op) {
  const d = needDate(op.d), m = meal(op.meal), note = text(op.note);
  // slot: the meal of a meal plan this was, "<day>.<meal>"; the plan shows it as eaten while the entry is there
  const base = { ...(text(op.slot) && { slot: text(op.slot) }), d, meal: m, note, foodId: null, lotId: null, q: null, u: null, moveIds: [] };
  if (op.recipeId && !op.lotId) {
    // a portion that is not in stock as cooked food: the diary only, no stock changes
    const recipe = need(tx, 'recipes', op.recipeId), q = positive(op.q);
    if (knownUnit(op.u) !== 'portion') fail('bad_unit', 'A recipe is counted in portions.');
    return tx.create('diary', { ...base, name: recipe.name, recipeId: recipe.id, q, u: 'portion', n: timesN(recipePortion(tx.state, recipe).n, q) });
  }
  if (!op.foodId && !op.lotId) {
    if (!text(op.name)) fail('bad_input', 'A name is needed.');
    return tx.create('diary', { ...base, name: text(op.name), n: cleanN(op.n) });
  }
  const q = positive(op.q), u = knownUnit(op.u);
  const lot = op.lotId ? need(tx, 'lots', op.lotId) : null;
  if (lot && op.foodId && lot.foodId && lot.foodId !== op.foodId) fail('bad_input', 'That stock is a different food.');
  if (lot && usedUp(lot, d)) fail('expired', 'The use-by date of this stock has passed.');
  const food = op.foodId && !lot ? useFood(tx, op.foodId) : knownFood(tx, op.foodId || lot.foodId);
  let n, name;
  if (lot?.kind === 'batch') {
    if (u !== 'portion') fail('bad_unit', 'Cooked food is counted in portions.');
    [n, name] = [timesN(lot.n, q), lot.name];
  } else {
    [n, name] = [nutrients(food, q, u), food ? food.name : lot.name];
  }
  const id = tx.newId();
  const moveIds = lot ? [move(tx, lot.id, -lotAmount(food, lot, q, u), 'eat', id)] : [];
  return tx.put('diary', { id, ...base, name, foodId: food ? food.id : null, lotId: lot ? lot.id : null, q, u, n, moveIds, at: tx.now, up: tx.now });
}

// A move made before its lot changed from pieces to g/ml still counts in pieces.
const inLotUnit = (lot, m) => (lot?.converted && m.at <= lot.converted.at ? m.q * lot.converted.factor : m.q);
const takenBy = (tx, entry) => r3(-entry.moveIds.reduce((s, id) => {
  const m = get(tx.state.moves, id);
  return m ? s + inLotUnit(get(tx.state.lots, m.lotId), m) : s;
}, 0));

// How much bigger the new amount is than the old one, judged by the entry's own units.
function ratio(tx, entry, q, u) {
  if (entry.q === null) fail('bad_input', 'This entry has no amount to change.');
  if (u === entry.u) return q / entry.q;
  const x = convert(findFood(tx.state, entry.foodId), q, u, entry.u);
  return x === null ? fail('bad_unit', 'These units cannot be converted for this food.') : x / entry.q;
}

// New records get ids made from what they are about, so that two devices that do the same thing make the same records and a
// merge joins them. Once they were undone or deleted here, their ids are spent and the ids of the operation are used.
function startOnce(tx, base) {
  const s = tx.state;
  for (const t of [s.buys, s.diary, s.tomb, s.moves]) for (const id in t) if (id.startsWith(base + '-')) return;
  tx.start(base);
}

const itemUnit = (q, u) => (q === null ? null : anyUnit(u || 'pc'));
const shopQty = q => (q === null || q === undefined ? null : positive(q));

// Same food or name and amounts that can be added: both unknown, or units of one kind.
function mergeTarget(tx, item) {
  for (const old of Object.values(tx.state.shop)) {
    if (old.checked || old.bought || !sameThing(old, item)) continue;
    if (old.q === null && item.q === null) return { old, add: null };
    if (old.q === null || item.q === null) continue;
    // a pack becomes pieces only when the food says how many it holds
    const food = findFood(tx.state, item.foodId || old.foodId);
    if (anyUnit(item.u) !== anyUnit(old.u) && [item.u, old.u].map(unit).includes('pack') && !food?.pack) continue;
    const add = convert(food, item.q, item.u, old.u);
    if (add !== null) return { old, add: r3(add) };
  }
  return null;
}

function addItem(tx, raw) {
  const name = text(raw.name);
  if (!name) fail('bad_input', 'A name is needed.');
  const q = shopQty(raw.q);
  const item = { name, foodId: raw.foodId || null, q, u: itemUnit(q, raw.u), aisle: text(raw.aisle), need: [...(raw.need || [])], src: raw.src === 'recipe' ? 'recipe' : 'me' };
  const merge = mergeTarget(tx, item);
  if (!merge) return tx.create('shop', { ...item, checked: false, bought: false }).id;
  const { old } = merge;
  return tx.update('shop', old, { ...(merge.add !== null && { plus: { id: tx.newId(), q: merge.add, u: old.u } }), foodId: old.foodId || item.foodId, need: [...new Set([...old.need, ...item.need])] }).id;
}

function restOf(item, food, q, u) {
  const got = item.q === null ? null : convert(food, q, u, item.u);
  return got === null ? 0 : r3(item.q - got);
}
// A smaller purchase leaves the rest on the list; anything else closes the item.
function settleItem(tx, item, food, q, u, id) {
  const got = item.q === null ? null : convert(food, q, u, item.u);
  if (restOf(item, food, q, u) > 0) tx.update('shop', item, { take: { id, q: got, u: item.u }, checked: false, ...lessPlanned(item, got) });
  else tx.update('shop', item, { take: { id, q: item.q, u: item.u }, checked: true, bought: true });
}

// A purchase that is taken back: what it covered is open again. What the person had added to the plan stays theirs.
function reopen(tx, item, buy) {
  const id = buy.id;
  const takes = Object.entries(item.g).filter(([, x]) => x[0] !== 0), last = takes.reduce((a, b) => (b[1][2] > a[1][2] ? b : a), takes[0]);
  const extra = last && extraOf(item.bought ? { ...item, q: last[1][0], u: last[1][1] } : item);
  // one purchase covered it all: nothing is left that says it was bought
  const line = tx.update('shop', item, { take: { id, q: 0, u: item.u }, ...(takes.every(([x]) => x === id) && { bought: false, checked: false }) });
  const open = extra === null || extra === undefined || line.bought ? null : convert(null, line.q, line.u, line.plan.u);
  // a purchase of an older version does not say how much of the plan it took
  const asked = open === null ? null : r3(isNum(buy.plan?.less) ? line.plan.q + buy.plan.less : Math.max(0, open - extra));
  if (asked !== null && asked !== line.plan.q) tx.update('shop', line, { plan: { ...line.plan, q: asked } });
}

/* ---------- what a meal plan needs ----------
   A line with `plan` belongs to the meal plan of a week: {k: week, key: what it is there, q, u: what the plan asked for}.
   The person may change its amount; the difference to plan.q is theirs and stays when the plan changes. Lines without
   `plan` are the person's own and are never touched. */
function lessPlanned(item, got) {
  if (!item.plan || item.plan.q === null) return {};
  const less = convert(null, got, item.u, item.plan.u);
  return less === null ? {} : { plan: { ...item.plan, q: r3(Math.max(0, item.plan.q - less)) } };
}
// How much of its plan a purchase covers. `kept`: it is in the pantry in a unit the plan can count, so the need gets smaller by itself.
function planPart(item, food, q, u, lot) {
  if (!item?.plan) return null;
  const { k, key } = item.plan;
  const got = item.q === null ? null : convert(food, q, u, item.u) ?? item.q;
  // less: how much smaller the plan of the line got by it, see lessPlanned
  const rest = lessPlanned(item, got).plan, less = restOf(item, food, q, u) > 0 && rest ? r3(item.plan.q - rest.q) : 0;
  return { k, key, q: got, u: item.u, less, kept: !!lot && item.q !== null && convert(null, 1, lot.unit, item.u) !== null };
}
const extraOf = i => (i.q === null || !i.plan || i.plan.q === null ? null : (x => (x === null ? null : r3(x - i.plan.q)))(convert(null, i.q, i.u, i.plan.u)));

function planLine(tx, k, raw, count) {
  const name = text(raw.name) || fail('bad_input', 'A name is needed.');
  const key = text(raw.key) || norm(name), q = shopQty(raw.q), u = itemUnit(q, raw.u), need = (raw.need || []).map(String);
  const own = Object.values(tx.state.shop).filter(i => i.plan?.k === k && i.plan.key === key && !i.bought);
  const line = own.find(i => !i.checked), bought = Object.values(tx.state.buys).filter(b => b.plan?.k === k && b.plan.key === key && !b.plan.kept && !b.reversed);
  const add = list => list.reduce((s, x) => s + (convert(null, x.q ?? 0, x.u, u) ?? 0), 0);
  let want = null;
  if (q !== null) {
    // bought without going into the pantry, less what cooked meals have used since
    const got = Math.max(0, add(bought.map(b => b.plan)) - (isNum(raw.used) ? raw.used : 0));
    want = r3(Math.max(0, q - got - add(own.filter(i => i.checked))));
  } else if (!line && (own.length || bought.length)) return key;
  if (!line) {
    if (want === 0) return key;
    let n = 0;
    while (has(tx.state.shop, `plan:${k}:${key}:${n}`)) n++;
    // the same id on every device: a merge joins the two instead of listing it twice
    tx.put('shop', { id: `plan:${k}:${key}:${n}`, name, foodId: null, q: want, u, aisle: text(raw.aisle), need, src: 'recipe', checked: false, bought: false, plan: { k, key, q: want, u }, at: tx.now, up: tx.now });
    count.added++;
    return key;
  }
  const extra = q === null ? null : extraOf(line);
  const next = extra === null || convert(null, 1, u, line.u) === null ? line.q : r3(convert(null, Math.max(0, want + extra), u, line.u));
  if (next === 0) {
    tx.remove('shop', line.id);
    count.removed++;
    return key;
  }
  if (next !== line.q) count.changed++;
  if (next !== line.q || line.plan.q !== want || JSON.stringify(line.need) !== JSON.stringify(need)) tx.update('shop', line, { q: next, need, plan: { k, key, q: want, u } });
  return key;
}

// The values of one portion as the recipe states them. They stand in while the ingredients have no complete values of their own.
const estOf = r => {
  const e = isObj(r?.est) ? Object.fromEntries(NKEYS.filter(k => isNum(r.est[k]) && r.est[k] >= 0).map(k => [k, r.est[k]])) : {};
  return Object.keys(e).length ? e : null;
};
const estSum = e => Object.fromEntries(NKEYS.map(k => [k, { v: e[k] ?? null, known: e[k] === undefined ? 0 : 1, total: 1 }]));
const estNeeded = (recipe, sum) => estOf(recipe) && (sum.kcal.v === null || sum.kcal.known < sum.kcal.total);

function recipeRecord(r) {
  const name = text(r?.name);
  if (!name) fail('bad_input', 'A recipe needs a name.');
  const optional = x => (isNum(x) && x >= 0 ? x : null);
  return {
    name, serves: r.serves === undefined || r.serves === null ? 1 : positive(r.serves),
    active: optional(r.active), total: optional(r.total), keeps: optional(r.keeps),
    tags: (r.tags || []).map(String),
    ing: (r.ing || []).map(i => ({ n: text(i.n), q: isNum(i.q) && i.q > 0 ? i.q : null, u: unit(i.u) || i.u || null, aisle: text(i.aisle), foodId: i.foodId || null })),
    steps: (r.steps || []).map(String), fav: !!r.fav, note: text(r.note),
    ...(estOf(r) && { est: estOf(r) })
  };
}

// Takes one ingredient out of stock (only when a lot is named) and returns what it contributed.
function useIngredient(tx, use, batchId) {
  const lot = use.lotId ? need(tx, 'lots', use.lotId) : null;
  const food = knownFood(tx, use.foodId || lot?.foodId);
  const q = use.q === null || use.q === undefined ? null : positive(use.q);
  if (lot) {
    if (usedUp(lot, tx.today)) fail('expired', 'The use-by date of this stock has passed.');
    move(tx, lot.id, -lotAmount(food, lot, positive(q), knownUnit(use.u)), 'cook', batchId);
    if (lot.kind === 'batch') return timesN(lot.n, q);
  }
  return nutrients(food, q, use.u);
}

/* ---------- receipts: remembered names and linking ---------- */

// The id under which a receipt name is remembered; '' for a name without content.
const markId = name => (norm(name) ? 'm:' + norm(name) : '');
const markOf = (state, name) => get(state.marks, markId(name));
const hasReceipt = (state, rid) => !!rid && Object.values(state.buys).some(b => b.rid === rid);
const count = c => (c === undefined || c === null ? 1 : Number.isInteger(c) && c > 0 ? c : fail('bad_quantity', 'The count must be a whole number.'));
// negative is allowed: returned deposit or a correction entered by hand
const price = c => (c === undefined || c === null ? null : Number.isSafeInteger(c) ? c : fail('bad_input', 'A price is a whole number of cents.'));

function putMark(tx, name, fields) {
  const id = markId(name);
  if (!id) return;
  const old = get(tx.state.marks, id);
  tx.put('marks', { one: null, loc: 'pantry', stock: true, foodId: null, ...old, ...fields, id, name: text(name), at: old ? old.at : tx.now, up: tx.now });
}

// What one bought item holds, or what was known before; a plain count of pieces says nothing.
function oneOf(food, q, u, n, old) {
  if (q === null) return old;
  const c = unit(u);
  if (c === 'pc') return q === n ? old : { q: r3(q / n), u: 'pc' };
  const b = toBase(food, q, c);
  return b ? { q: r3(b.q / n), u: b.u } : old;
}

// Gives a lot without food its food. Pieces become g/ml when one piece is one pack of the food.
function linkLot(tx, lot, food) {
  const patch = { foodId: food.id };
  const pack = food.pack;
  if (lot.unit === 'pc' && pack && pack.q > 0) {
    let size = null;
    if (unit(pack.u) !== 'pc') size = toBase(food, 1, 'pack');
    // a name that already counted pieces ("10ER") is not multiplied a second time
    else if (markOf(tx.state, lot.name)?.one?.u !== 'pc') size = { q: pack.q, u: 'pc' };
    if (size && size.q > 0) {
      const have = lotQty(tx.state, lot.id);
      move(tx, lot.id, have * size.q - have, 'correct', lot.id);
      Object.assign(patch, { unit: size.u, converted: { at: tx.now, factor: size.q } });
    }
  }
  tx.update('lots', lot, patch);
}

// Stock of one receipt row; q null means "so many pieces".
function rowAmount(row) {
  const n = count(row.count);
  if (row.q === undefined || row.q === null) return { n, q: n, u: 'pc', given: null };
  const q = positive(row.q);
  return { n, q, u: knownUnit(row.u), given: q };
}

// Where a unit or a size comes from. A correction ('me') wins over a scan, a scan over a guess.
const SOURCES = ['guess', 'receipt', 'scan', 'me'];

function addRow(tx, row, head) {
  if (!isObj(row)) fail('bad_input', 'A row is needed.');
  const name = text(row.name);
  if (!name) fail('bad_input', 'A name is needed.');
  const { n, q, u, given } = rowAmount(row);
  const from = SOURCES.includes(row.unitFrom) ? row.unitFrom : 'me';
  const cents = price(row.cents);
  const loc = place(row.loc || 'pantry');
  const food = row.foodId ? useFood(tx, row.foodId) : null;
  const foodId = food ? food.id : null;
  if (row.buyId) {
    // bought by hand before the receipt came: it only learns its price and shop. Pantry and list are done already
    const buy = need(tx, 'buys', row.buyId);
    tx.update('buys', buy, {
      cents, store: head.store, d: head.d, rid: head.rid, receiptId: head.receiptId,
      source: head.source, receiptTotal: head.total, receiptTime: head.time, attachment: head.attachment,
      printed: text(row.printed) || buy.printed || name, unitWarning: text(row.unitWarning) || null
    });
    if (row.mark !== false && row.printed && markId(row.printed) !== markId(name)) putMark(tx, text(row.printed), { foodId: buy.foodId, loc, stock: !!row.stock, as: buy.name });
    return { buyId: buy.id, lotId: null };
  }
  const item = row.itemId ? need(tx, 'shop', row.itemId) : null;
  let buyId = null;
  if (head.kind === 'receipt') {
    buyId = tx.create('buys', {
      name, foodId, q, u, cents, store: head.store, d: head.d, itemId: item ? item.id : null, rid: head.rid,
      receiptId: head.receiptId, source: head.source, receiptTotal: head.total, receiptTime: head.time, attachment: head.attachment,
      printed: text(row.printed) || name, unitWarning: text(row.unitWarning) || null
    }).id;
  }
  // what was ticked in the shop is done, whatever size the pack had; else a smaller purchase leaves the rest
  const took = buyId || `${tx.base}:${item?.id}`;
  if (item?.checked) tx.update('shop', item, { take: { id: took, q: item.q, u: item.u }, bought: true });
  else if (item) settleItem(tx, item, food, q, u, took);
  const lot = row.stock ? addStock(tx, food, food ? food.name : name, { q, u }, { loc, date: row.date, bought: head.d, unitFrom: from }) : null, lotId = lot ? lot.id : null;
  const plan = planPart(item, food, q, u, lot);
  if (buyId && (lotId || plan)) tx.update('buys', need(tx, 'buys', buyId), { ...(lotId && { lotId }), ...(plan && { plan: item.checked ? { ...plan, less: 0 } : plan }) });
  if (row.mark !== false) {
    const old = markOf(tx.state, name);
    // a size that came from the linked food stays with the food, so a corrected pack counts next time
    const learned = row.sizeFrom === 'scan' ? null : oneOf(food, given, u, n, null);
    const known = {
      foodId, one: learned || old?.one || null, sizeFrom: learned ? (SOURCES.includes(row.sizeFrom) ? row.sizeFrom : 'receipt') : old?.sizeFrom || null,
      loc, stock: !!row.stock, ...(['pc', 'pack'].includes(u) && { pack: u === 'pack', unitFrom: from })
    };
    // when a shop last printed this name; the record of a name grows with every purchase
    const seen = m => (head.kind === 'receipt' && head.store ? { shops: { ...m?.shops, [head.store]: head.d } } : {});
    putMark(tx, name, { ...known, ...seen(old) });
    // the shop prints the same name next time, also when it was corrected here
    if (row.printed && markId(row.printed) !== markId(name)) putMark(tx, text(row.printed), { ...known, ...seen(markOf(tx.state, text(row.printed))), as: name });
  }
  return { buyId, lotId };
}

const PLAN_KINDS = ['cook', 'left', 'quick', 'takeaway', 'out', 'none', 'empty'];
const MEDIA_KINDS = ['cover', 'meal', 'product', 'receipt'];
// is what Morrow has what was wanted? It decides itself whether a dish is cooked for this meal or left from another one
const cooked = k => (k === 'left' ? 'cook' : k);
const sameMeal = (want, has) => cooked(want.kind) === cooked(has.kind) && (want.recipeId || null) === (has.recipeId || null) && (want.kind !== 'cook' || !want.portions || !has.portions || want.portions === has.portions);
// A dish that is no longer planned: list lines only it needed go, as far as the plan put them there.
function releaseNeeds(tx, old) {
  if (!old.recipeId || Object.values(tx.state.plan).some(r => r.recipeId === old.recipeId && r.d >= tx.today && r.kind !== 'empty')) return;
  for (const i of Object.values(tx.state.shop)) {
    if (i.src !== 'recipe' || i.checked || i.bought || !i.need.includes(old.name)) continue;
    const rest = i.need.filter(n => n !== old.name);
    if (rest.length) { tx.update('shop', i, { need: rest }); continue; }
    const extra = extraOf(i);
    if (extra > 0) tx.update('shop', i, { plan: undefined, q: r3(convert(null, extra, i.plan.u, i.u)), need: [], src: 'me' });
    else tx.remove('shop', i.id);
  }
}

const OPS = {
  'receipt.add'(tx, op) {
    if (!['receipt', 'haul'].includes(op.kind)) fail('bad_input', 'Unknown kind of receipt.');
    if (!Array.isArray(op.rows) || !op.rows.length || op.rows.length > 500) fail('bad_input', 'Rows are needed.');
    const haul = op.kind === 'haul';
    const rid = haul ? null : text(op.rid) || null;
    if (!op.again && hasReceipt(tx.state, rid)) fail('repeat', 'This receipt was added before.');
    const d = haul && !op.d ? tx.today : needDate(op.d);
    const receiptId = haul ? null : text(op.receiptId) || (rid && !op.again ? rid : `${rid || 'receipt'}:${op.id}`);
    const head = {
      kind: op.kind, rid, receiptId, d, store: text(op.store) || null,
      source: ['pdf', 'photo', 'text'].includes(op.source) ? op.source : 'text',
      total: price(op.total), time: text(op.time) || null,
      attachment: ['pending', 'failed', 'saved', 'none'].includes(op.attachment) ? op.attachment : 'none'
    };
    // The same receipt, entered on two devices before they met, gets the same ids there, so that a merge joins it instead of
    // counting it twice. A receipt that was undone or deleted here before gets new ids: the old ones carry their tombstones.
    const twin = row => `${rid}:${markId(row?.printed || row?.name)}`, times = new Map();
    const fresh = rid && !op.again && ![...Object.keys(tx.state.buys), ...Object.keys(tx.state.tomb), ...Object.keys(tx.state.moves)].some(id => id.startsWith(rid + ':'));
    const done = op.rows.map(row => {
      if (fresh) {
        const n = times.get(twin(row)) || 0;
        times.set(twin(row), n + 1);
        tx.start(`${twin(row)}:${n}`);
      }
      return addRow(tx, row, head);
    });
    return { receiptId, buys: done.map(x => x.buyId).filter(Boolean), lots: done.map(x => x.lotId).filter(Boolean) };
  },
  'buy.del'(tx, { buyId }) {
    const buy = need(tx, 'buys', buyId);
    tx.update('buys', buy, { excluded: true });
    return { id: buyId, excluded: true };
  },
  'buy.restore'(tx, { buyId }) {
    const buy = need(tx, 'buys', buyId);
    if (buy.reversed) fail('bad_input', 'A reversed receipt cannot be restored to spending.');
    tx.update('buys', buy, { excluded: false });
    return { id: buyId, excluded: false };
  },
  'buy.edit'(tx, op) {
    const buy = need(tx, 'buys', op.buyId);
    const patch = {};
    if (op.cents !== undefined) patch.cents = price(op.cents);
    if (op.d !== undefined) patch.d = needDate(op.d);
    if (op.store !== undefined) patch.store = text(op.store) || null;
    if (op.name !== undefined) patch.name = text(op.name) || fail('bad_input', 'A name is needed.');
    tx.update('buys', buy, patch);
    return { id: buy.id };
  },
  'buy.correct'(tx, op) {
    const buy = need(tx, 'buys', op.buyId);
    if (!(buy.receiptId || buy.rid)) fail('bad_input', 'Only a receipt line can be corrected here.');
    const q = positive(op.q), u = knownUnit(op.u), cents = op.cents === undefined ? buy.cents : price(op.cents);
    const food = knownFood(tx, buy.foodId);
    let lot = buy.lotId ? need(tx, 'lots', buy.lotId) : null;
    if (lot) {
      const before = convert(food, buy.q, buy.u, lot.unit), after = convert(food, q, u, lot.unit);
      if (before === null || after === null) fail('bad_unit', 'The corrected amount does not fit this pantry lot.');
      move(tx, lot.id, after - before, 'correct', buy.id);
    }
    const item = buy.itemId && get(tx.state.shop, buy.itemId);
    if (item && has(item.g || {}, buy.id)) {
      const got = convert(food, q, u, item.u);
      if (got === null) fail('bad_unit', 'The corrected amount does not fit the shopping-list item.');
      tx.update('shop', item, { take: { id: buy.id, q: got, u: item.u } });
    }
    tx.update('buys', buy, { q, u, cents });
    return { id: buy.id, lotId: lot?.id || null };
  },
  'receipt.attachment'(tx, op) {
    const rows = Object.values(tx.state.buys).filter(b => (b.receiptId || b.rid) === op.receiptId);
    if (!rows.length) fail('missing', 'This receipt no longer exists.');
    if (!['failed', 'saved', 'none'].includes(op.status)) fail('bad_input', 'Unknown attachment status.');
    for (const buy of rows) tx.update('buys', buy, { attachment: op.status });
    return { receiptId: op.receiptId, status: op.status };
  },
  'receipt.reverse'(tx, op) {
    const rows = Object.values(tx.state.buys).filter(b => (b.receiptId || b.rid) === op.receiptId);
    if (!rows.length) fail('missing', 'This receipt no longer exists.');
    let reversed = 0, stock = 0;
    for (const buy of rows) {
      if (buy.reversed) continue;
      if (buy.lotId && get(tx.state.lots, buy.lotId)) {
        const remaining = lotQty(tx.state, buy.lotId);
        if (remaining > 0) {
          move(tx, buy.lotId, -remaining, 'undo', buy.id);
          stock += remaining;
        }
      }
      const item = buy.itemId && get(tx.state.shop, buy.itemId);
      if (item && has(item.g || {}, buy.id)) reopen(tx, item, buy);
      tx.update('buys', buy, { reversed: true, reversedAt: tx.now });
      reversed++;
    }
    return { receiptId: op.receiptId, reversed, stock };
  },
  'lot.link'(tx, { lotId, foodId }) {
    const lot = need(tx, 'lots', lotId);
    if (lot.kind !== 'food' || (lot.foodId && lot.foodId !== foodId)) fail('bad_input', 'This stock already has its food.');
    if (lot.foodId) return { id: lot.id };
    const food = useFood(tx, foodId);
    if ((lot.unit === 'g' || lot.unit === 'ml') && lot.unit !== food.per) fail('bad_unit', `This food is measured in ${food.per}.`);
    linkLot(tx, lot, food);
    return { id: lot.id };
  },
  // Corrects how stock is counted: a pack or a piece, and what one holds. Reaches all stock of this name and is remembered.
  'unit.set'(tx, { lotId, pack, one }) {
    const lot = need(tx, 'lots', lotId);
    if (lot.kind !== 'food' || lot.unit !== 'pc') fail('bad_unit', 'This stock already has a weight.');
    const id = markId(lot.name), food = findFood(tx.state, lot.foodId);
    const size = one ? toBase(null, positive(one.q), knownUnit(one.u)) || fail('bad_unit', 'Enter the size in g, ml or pieces.') : null;
    if (size && size.u !== 'pc' && food && size.u !== food.per) fail('bad_unit', `This food is measured in ${food.per}.`);
    const same = l => l.kind === 'food' && l.unit === 'pc' && (lot.foodId ? l.foodId === lot.foodId : !l.foodId && markId(l.name) === id);
    for (const l of Object.values(tx.state.lots).filter(same)) {
      const patch = { unitFrom: 'me' };
      if (size) {
        const have = lotQty(tx.state, l.id);
        move(tx, l.id, have * size.q - have, 'correct', l.id);
        Object.assign(patch, { unit: size.u, pack: false, converted: { at: tx.now, factor: size.q } });
      } else patch.pack = !!pack;
      tx.update('lots', l, patch);
    }
    const known = { pack: !!pack, unitFrom: 'me', ...(size && { one: { q: r3(size.q), u: size.u }, sizeFrom: 'me' }) };
    const marks = Object.values(tx.state.marks).filter(m => m.id === id || (m.as && markId(m.as) === id) || (lot.foodId && m.foodId === lot.foodId));
    for (const m of marks) tx.update('marks', m, known);
    if (!marks.length) putMark(tx, lot.name, { ...known, foodId: lot.foodId, loc: lot.loc });
    return { id: lot.id };
  },
  'mark.link'(tx, { name, foodId }) {
    const id = markId(name);
    if (!id) fail('bad_input', 'A name is needed.');
    const food = useFood(tx, foodId);
    const lots = Object.values(tx.state.lots).filter(l => l.kind === 'food' && !l.foodId && markId(l.name) === id);
    const buys = Object.values(tx.state.buys).filter(b => !b.foodId && markId(b.name) === id);
    for (const lot of lots) linkLot(tx, lot, food);
    for (const buy of buys) tx.update('buys', buy, { foodId: food.id });
    const old = markOf(tx.state, name);
    putMark(tx, name, { foodId: food.id, ...(old || !lots.length ? {} : { loc: lots[lots.length - 1].loc }) });
    // names the shop prints for the same thing
    for (const m of Object.values(tx.state.marks)) if (m.as && markId(m.as) === id) tx.update('marks', m, { foodId: food.id });
    return { lots: lots.map(l => l.id), buys: buys.map(b => b.id) };
  },
  'mark.unlink'(tx, { name }) {
    const mark = markOf(tx.state, name);
    if (mark) tx.update('marks', mark, { foodId: null });
    return { id: mark ? mark.id : null };
  },
  'food.save'(tx, { food }) {
    if (!text(food?.name)) fail('bad_input', 'A food needs a name.');
    const id = food.id || tx.newId();
    const old = get(tx.state.foods, id);
    tx.put('foods', {
      kind: 'own', brand: '', code: null, src: { p: 'me', id, at: tx.now, url: null },
      pack: null, serving: null, piece: null, allergens: null, edited: false, fav: false, aisle: '',
      ...food, id, name: text(food.name), per: food.per === 'ml' ? 'ml' : 'g', n: cleanN(food.n),
      at: old ? old.at : tx.now, up: tx.now
    });
    return { id };
  },
  'food.fav'(tx, { foodId, fav }) {
    tx.update('foods', useFood(tx, foodId), { fav: !!fav });
    return { id: foodId };
  },
  'food.del'(tx, { foodId }) {
    need(tx, 'foods', foodId);
    const sums = quantities(tx.state);
    if (Object.values(tx.state.lots).some(l => l.foodId === foodId && sums.get(l.id) > 0)) fail('in_use', 'There is still stock of this food.');
    tx.remove('foods', foodId);
    return { id: foodId };
  },
  'diary.add'(tx, op) {
    // a planned meal is logged once, however often it is asked for
    const same = text(op.slot) && Object.values(tx.state.diary).find(e => e.slot === op.slot);
    if (same) return { id: same.id };
    // logged on two devices before they met: the same id joins it to one entry
    if (text(op.slot)) startOnce(tx, 'slot:' + text(op.slot));
    return { id: addEntry(tx, op).id };
  },
  'diary.edit'(tx, op) {
    const entry = need(tx, 'diary', op.entryId);
    const patch = {};
    if (op.d !== undefined) patch.d = needDate(op.d);
    if (op.meal !== undefined) patch.meal = meal(op.meal);
    if (op.note !== undefined) patch.note = text(op.note);
    if (op.q !== undefined || op.u !== undefined) {
      const q = positive(op.q ?? entry.q), u = op.u === undefined ? entry.u : knownUnit(op.u);
      const factor = ratio(tx, entry, q, u);
      Object.assign(patch, { q, u, n: timesN(entry.n, factor) });
      if (entry.lotId) {
        const taken = takenBy(tx, entry);
        const back = r3(taken - taken * factor);
        const id = move(tx, entry.lotId, back, back > 0 ? 'undo' : 'eat', entry.id);
        if (id) patch.moveIds = [...entry.moveIds, id];
      }
    }
    // moved to another meal it is no longer the planned one
    if (entry.slot && ((patch.d ?? entry.d) !== entry.d || (patch.meal ?? entry.meal) !== entry.meal)) patch.slot = null;
    tx.update('diary', entry, patch);
    return { id: entry.id };
  },
  'diary.del'(tx, { entryId }) {
    const entry = need(tx, 'diary', entryId);
    if (entry.lotId) move(tx, entry.lotId, takenBy(tx, entry), 'undo', entry.id);
    tx.remove('diary', entryId);
    return { id: entryId };
  },
  'diary.copy'(tx, op) {
    const d = needDate(op.d);
    const ids = (op.entryIds || []).map(entryId => {
      const { id, at, up, ...rest } = need(tx, 'diary', entryId);
      return tx.create('diary', { ...rest, slot: null, d, meal: op.meal ? meal(op.meal) : rest.meal, lotId: null, moveIds: [] }).id;
    });
    return { ids };
  },
  'lot.add'(tx, op) {
    const food = useFood(tx, op.foodId);
    return { id: addStock(tx, food, food.name, op, op).id };
  },
  'lot.edit'(tx, op) {
    const lot = need(tx, 'lots', op.lotId);
    const patch = {};
    if (op.loc !== undefined) {
      patch.loc = place(op.loc);
      patch.frozen = patch.loc === 'freezer' ? lot.frozen || tx.today : null;
    }
    if (op.date !== undefined) patch.date = lotDate(op.date);
    if (op.opened !== undefined) patch.opened = op.opened;
    tx.update('lots', lot, patch);
    return { id: lot.id };
  },
  'lot.set'(tx, { lotId, q, why = 'correct' }) {
    need(tx, 'lots', lotId);
    if (!['correct', 'waste'].includes(why)) fail('bad_input', 'Unknown reason.');
    if (!isNum(q) || q < 0) fail('bad_quantity', 'The amount cannot be negative.');
    const delta = r3(q - lotQty(tx.state, lotId));
    if (why === 'waste' && delta > 0) fail('bad_quantity', 'Throwing away cannot add stock.');
    // counted on two devices that did not know of each other: one correction, the later one
    const base = `set:${lotId}:`;
    move(tx, lotId, delta, why, lotId, base + Object.keys(tx.state.moves).filter(id => id.startsWith(base)).length);
    return { id: lotId };
  },
  'lot.split'(tx, op) {
    const lot = need(tx, 'lots', op.lotId);
    const q = positive(op.q), loc = place(op.loc);
    const { id, at, up, ...rest } = lot;
    move(tx, lot.id, -q, 'split', lot.id);
    const part = newLot(tx, {
      ...rest, loc, date: op.date ? lotDate(op.date) : lot.date,
      frozen: loc === 'freezer' ? lot.frozen || tx.today : null
    }, q, 'split', lot.id);
    return { id: part.id };
  },
  'recipe.save'(tx, { recipe }) {
    const fields = recipeRecord(recipe);
    const id = recipe.id || tx.newId();
    const old = get(tx.state.recipes, id);
    tx.put('recipes', { id, ...fields, at: old ? old.at : tx.now, up: tx.now });
    return { id };
  },
  'recipe.del'(tx, { recipeId }) {
    need(tx, 'recipes', recipeId);
    tx.remove('recipes', recipeId);
    if (has(tx.state.media, 'cover:' + recipeId)) tx.remove('media', 'cover:' + recipeId); // the file in Drive stays
    return { id: recipeId };
  },
  'recipe.cook'(tx, op) {
    const recipe = need(tx, 'recipes', op.recipeId);
    const portions = positive(op.portions);
    const loc = place(op.loc || 'fridge');
    // a planned meal that is cooked and eaten on two devices before they met is one meal
    if (text(op.eat?.slot)) startOnce(tx, 'cook:' + text(op.eat.slot));
    const batchId = tx.newId();
    const sum = sumN((op.uses || []).filter(u => u.q !== 0).map(u => useIngredient(tx, u, batchId)));
    const partial = estNeeded(recipe, sum) ? estSum(estOf(recipe)) : divideSum(sum, portions);
    const n = complete(partial);
    tx.put('lots', {
      id: batchId, kind: 'batch', foodId: null, recipeId: recipe.id, name: recipe.name, unit: 'portion', loc,
      date: lotDate(op.date), bought: null, opened: null, cooked: tx.today,
      frozen: loc === 'freezer' ? tx.today : null, n, partial, at: tx.now, up: tx.now
    });
    move(tx, batchId, portions, 'cook', batchId);
    const entry = op.eat && op.eat.portions
      ? addEntry(tx, { ...(op.eat.slot && { slot: op.eat.slot }), d: op.eat.d, meal: op.eat.meal, lotId: batchId, q: op.eat.portions, u: 'portion' })
      : null;
    return { id: batchId, entryId: entry ? entry.id : null };
  },
  'shop.add'(tx, { items }) {
    return { ids: (items || []).map(item => addItem(tx, item)) };
  },
  // Everything a week still needs, not only what is new: sending the same again changes nothing.
  'shop.plan'(tx, { plan, items }) {
    const k = text(plan) || fail('bad_input', 'The week is needed.');
    const count = { added: 0, changed: 0, removed: 0 };
    const now = new Set((items || []).map(raw => planLine(tx, k, raw, count)));
    for (const i of Object.values(tx.state.shop)) {
      if (i.plan?.k !== k || i.bought || i.checked || now.has(i.plan.key)) continue;
      const extra = extraOf(i);
      if (extra > 0) {
        tx.update('shop', i, { plan: undefined, q: r3(convert(null, extra, i.plan.u, i.u)), need: [], src: 'me' });
        count.changed++;
      } else {
        tx.remove('shop', i.id);
        count.removed++;
      }
    }
    return count;
  },
  'shop.edit'(tx, op) {
    const item = need(tx, 'shop', op.itemId);
    const patch = {};
    for (const key of ['name', 'aisle']) if (op[key] !== undefined) patch[key] = text(op[key]);
    if (patch.name === '') fail('bad_input', 'A name is needed.');
    if (op.foodId !== undefined) patch.foodId = op.foodId;
    if (op.q !== undefined || op.u !== undefined) {
      patch.q = shopQty(op.q === undefined ? item.q : op.q);
      patch.u = itemUnit(patch.q, op.u === undefined ? item.u : op.u);
    }
    tx.update('shop', item, patch);
    return { id: item.id };
  },
  'shop.check'(tx, { itemId, checked }) {
    tx.update('shop', need(tx, 'shop', itemId), { checked: !!checked });
    return { id: itemId };
  },
  'shop.buy'(tx, op) {
    const item = op.itemId ? need(tx, 'shop', op.itemId) : null;
    const food = op.foodId ? useFood(tx, op.foodId) : knownFood(tx, item?.foodId);
    const foodId = food ? food.id : null;
    const name = text(op.name) || item?.name || food?.name || fail('bad_input', 'A name is needed.');
    const q = positive(op.q), u = knownUnit(op.u);
    const cents = op.cents ?? null;
    if (cents !== null && !(Number.isInteger(cents) && cents >= 0)) fail('bad_input', 'A price is a whole number of cents.');
    const d = needDate(op.d);
    // the round: a line can be bought in several goes. Different parts of it, bought on two devices, are two purchases
    if (item) startOnce(tx, `buy:${item.id}:${Object.values(tx.state.buys).filter(b => b.itemId === item.id).length}${restOf(item, food, q, u) > 0 ? ':' + r3(q) + u : ''}`);
    let buy = tx.create('buys', { name, foodId, q, u, cents, store: text(op.store) || null, d, itemId: item ? item.id : null });
    if (item) settleItem(tx, item, food, q, u, buy.id);
    const lot = op.stock ? addStock(tx, food, name, op, { ...op.stock, bought: d }) : null;
    if (lot) buy = tx.update('buys', buy, { lotId: lot.id });
    const plan = planPart(item, food, q, u, lot);
    if (plan) buy = tx.update('buys', buy, { plan });
    return { id: buy.id, lotId: lot ? lot.id : null };
  },
  // bought, but never put in the pantry: the same purchase gets its stock, so nothing is counted or paid twice
  'buy.stock'(tx, op) {
    const item = op.itemId ? get(tx.state.shop, op.itemId) : null;
    let buy = op.buyId ? need(tx, 'buys', op.buyId) : null;
    if (buy && (buy.lotId || buy.reversed)) fail('repeat', 'This purchase is in the pantry already.');
    // a line marked bought with no purchase behind it gets one, without a price
    if (!buy && (!item?.bought || Object.values(tx.state.buys).some(b => b.itemId === item.id && !b.reversed))) fail('repeat', 'Nothing is waiting here any more.');
    startOnce(tx, `stock:${buy ? buy.id : item.id}`);
    const food = knownFood(tx, buy ? buy.foodId : item.foodId), name = buy ? buy.name : item.name;
    const q = positive(op.q), u = knownUnit(op.u);
    if (!buy) buy = tx.create('buys', { name, foodId: food ? food.id : null, q, u, cents: null, store: null, d: tx.today, itemId: item.id });
    const lot = addStock(tx, food, name, { q, u }, { loc: op.loc, date: { kind: 'unknown', d: null }, bought: buy.d });
    const plan = buy.plan && !buy.plan.kept && buy.plan.u && convert(null, 1, lot.unit, buy.plan.u) !== null ? { ...buy.plan, kept: true } : buy.plan;
    tx.update('buys', buy, { lotId: lot.id, ...(plan && { plan }) });
    return { id: buy.id, lotId: lot.id };
  },
  'shop.del'(tx, { itemId }) {
    need(tx, 'shop', itemId);
    tx.remove('shop', itemId);
    return { id: itemId };
  },
  'shop.clear'(tx) {
    const ids = Object.values(tx.state.shop).filter(i => i.bought).map(i => i.id);
    for (const id of ids) tx.remove('shop', id);
    return { ids };
  },
  'shop.clearAll'(tx) {
    const ids = Object.keys(tx.state.shop);
    for (const id of ids) tx.remove('shop', id);
    return { ids };
  },
  'profile.save'(tx, { profile }) {
    if (!isObj(profile)) fail('bad_input', 'A profile is needed.');
    const old = tx.state.profile;
    // the time of a backup is no answer: it must not make old answers look newer than those of another device
    const answers = Object.keys(profile).some(k => k !== 'backupAt');
    const up = Math.max(tx.now, (old.up || 0) + 1);
    const times = Object.fromEntries(Object.keys(old).filter(k => !['up', 'f', 'backupAt'].includes(k)).map(k => [k, get(old.f, k) || old.up || 0]));
    for (const k of Object.keys(profile)) if (k !== 'backupAt') times[k] = up;
    const next = { ...old, ...profile, ...(answers && { up, f: times }) };
    if (profile.targets) {
      // only typed targets exist: null removes one
      next.targets = { ...old.targets, ...profile.targets };
      for (const [k, v] of Object.entries(next.targets)) if (v === null) delete next.targets[k];
    }
    tx.state.profile = next;
    return {};
  },
  /* ---------- water: one record per glass ---------- */
  'water.add'(tx, { d, ml, glass, at }) {
    if (!isNum(ml) || ml <= 0 || ml > 5000) fail('bad_quantity', 'Enter an amount from 1 to 5000 ml.');
    const id = glass ? String(glass) : tx.newId(); // glass: the id it already has in Morrow
    if (has(tx.state.water, id)) return { id };
    tx.put('water', { id, d: needDate(d), ml: Math.round(ml), ...(glass && { m: true }), at: at ?? tx.now, up: tx.now });
    return { id };
  },
  // m: Morrow's own list has this glass too, so a glass that is missing there was taken back there
  'water.known'(tx, { ids }) {
    for (const id of ids) if (has(tx.state.water, id) && !tx.state.water[id].m) tx.update('water', tx.state.water[id], { m: true });
    return {};
  },
  'water.del'(tx, { waterId }) {
    need(tx, 'water', waterId);
    tx.remove('water', waterId);
    return { id: waterId };
  },
  /* ---------- the meal plan ----------
     Morrow's Meal planning owns it. Every device has a copy here: one record per meal (`slot~<day>.<meal>`), per day
     (`day~<day>`: how each meal is covered, what the calendar says) and per cooking session (`prep~…`). A change made in
     this app carries `want` until Morrow has taken it over; Morrow never overwrites it before. */
  'plan.sync'(tx, { rows, from, to }) {
    const now = new Set();
    let n = 0;
    for (const row of rows) {
      const old = get(tx.state.plan, row.id);
      now.add(row.id);
      if (old) {
        const { at, up, want, ...was } = old;
        if (plain(was) === plain(row) ? !want : want && !sameMeal(was, row)) continue;
        n++;
        tx.put('plan', { ...row, at, up: Math.max(tx.now, up + 1) });
      } else { n++; tx.put('plan', { ...row, at: tx.now, up: tx.now }); }
    }
    for (const r of Object.values(tx.state.plan)) {
      if (now.has(r.id) || r.d < from || r.d > to || (r.want && r.kind !== 'empty')) continue;
      tx.remove('plan', r.id);
      n++;
    }
    return { changed: n };
  },
  'plan.drop'(tx, { planId }) {
    if (has(tx.state.plan, planId)) tx.update('plan', tx.state.plan[planId], { want: undefined });
    return {};
  },
  // kind: cook, left (a portion of `batch`), quick, takeaway, out, none (skipped) or empty
  'plan.set'(tx, op) {
    const d = needDate(op.d), m = meal(op.meal), id = `slot~${d}.${m}`;
    if (!PLAN_KINDS.includes(op.kind)) fail('bad_input', 'Unknown kind of meal.');
    const recipe = op.recipeId ? need(tx, 'recipes', op.recipeId) : null;
    if (op.kind === 'cook' && !recipe) fail('bad_input', 'A recipe is needed.');
    const old = get(tx.state.plan, id);
    const row = {
      id, d, meal: m, slot: `${d}.${m}`, kind: op.kind, name: recipe ? recipe.name : text(op.name), recipeId: recipe ? recipe.id : null,
      portions: op.portions ? positive(op.portions) : null, batch: op.batch || (op.kind === 'cook' ? `kn-${d}-${m}-${op.id}`.replace(/[^\w-]/g, '-') : null),
      cook: op.kind === 'cook' ? d : op.cook || null, ...(text(op.time) && { t: text(op.time) }), want: true
    };
    tx.put('plan', { ...row, at: old ? old.at : tx.now, up: Math.max(tx.now, (old?.up || 0) + 1) });
    if (old && old.recipeId !== row.recipeId) releaseNeeds(tx, old);
    return { id };
  },
  'plan.move'(tx, { from, to }) {
    const a = need(tx, 'plan', 'slot~' + from), [d, m] = String(to).split('.');
    const b = get(tx.state.plan, 'slot~' + to), t = { d: needDate(d), meal: meal(m) };
    const put = (r, id, where, slot) => tx.put('plan', { ...r, id, ...where, slot, want: true, ...(r.kind === 'cook' && { cook: where.d }), up: Math.max(tx.now, r.up + 1, (get(tx.state.plan, id)?.up || 0) + 1) });
    put(a, 'slot~' + to, t, to);
    put(b || { kind: 'empty', name: '', recipeId: null, portions: null, batch: null, cook: null, at: tx.now, up: tx.now }, 'slot~' + from, { d: a.d, meal: a.meal }, from);
    return { id: 'slot~' + to };
  },
  /* ---------- photographs ----------
     Only what a picture is and where it lies. The picture itself is in the storage of the device and in the user's Drive.
     A cover has the id `cover:<recipe>`, so a recipe has one; `v` names the content, `file` the file in Drive. */
  'media.set'(tx, { media }) {
    if (!MEDIA_KINDS.includes(media?.kind) || !text(media.v)) fail('bad_input', 'Unknown kind of picture.');
    const id = ['cover', 'product'].includes(media.kind) ? `${media.kind}:${media.ref}` : media.id || tx.newId();
    const old = get(tx.state.media, id);
    const row = { id, kind: media.kind, ref: media.ref || null, v: media.v, name: text(media.name), type: media.type || 'image/webp', w: media.w || null, h: media.h || null, d: media.d || tx.today, ...(media.meal && { meal: media.meal }), ...(media.slot && { slot: media.slot }), ...(media.crop && { crop: media.crop }), file: old?.v === media.v ? old.file : null };
    tx.put('media', { ...row, at: old ? old.at : tx.now, up: Math.max(tx.now, (old?.up || 0) + 1) });
    return { id };
  },
  'media.sent'(tx, { mediaId, v, file }) {
    const m = get(tx.state.media, mediaId);
    // replaced or removed while it was on its way
    if (!m || m.v !== v || m.file === file) return {};
    tx.update('media', m, { file });
    return { id: m.id };
  },
  'media.del'(tx, { mediaId }) {
    need(tx, 'media', mediaId);
    tx.remove('media', mediaId);
    return { id: mediaId };
  },
  'hint.dismiss'(tx, { key, until }) {
    if (!text(key)) fail('bad_input', 'A hint key is needed.');
    const old = get(tx.state.hints, key);
    tx.put('hints', { id: key, until: until ?? null, at: old ? old.at : tx.now, up: tx.now });
    return { id: key };
  }
};

function apply(state, op, now) {
  if (!isObj(op) || typeof op.id !== 'string' || !op.id || !has(OPS, op.t)) fail('bad_input', 'Unknown operation.');
  if (!isNum(now)) fail('bad_input', 'now (ms) is needed.');
  if (state.done.includes(op.id)) return { state, result: { repeat: true } };
  const tx = draft(state, op, now);
  const result = OPS[op.t](tx, op);
  tx.state.done = [...state.done, op.id].slice(-300);
  tx.state.rev = state.rev + 1;
  return { state: tx.state, result };
}

/* ---------- diary reads ---------- */

function day(state, d) {
  const entries = Object.values(state.diary).filter(e => e.d === d).sort((a, b) => a.at - b.at);
  const meals = Object.fromEntries(MEALS.map(m => [m, entries.filter(e => e.meal === m)]));
  return { d, logged: entries.length > 0, meals, sum: sumN(entries.map(e => e.n)) };
}

function days(state, from, to) {
  const list = [];
  for (let d = needDate(from); d <= needDate(to); d = addDays(d, 1)) list.push(day(state, d));
  return list;
}

// avg is per logged day, over the known values only (known < total means "at least").
function week(state, mondayYmd) {
  const end = addDays(needDate(mondayYmd), 6);
  const inWeek = d => d >= mondayYmd && d <= end;
  const entries = Object.values(state.diary).filter(e => inWeek(e.d));
  const loggedDays = new Set(entries.map(e => e.d)).size;
  const buys = Object.values(state.buys).filter(b => inWeek(b.d) && !b.reversed && !b.excluded);
  // Undo keeps the move and adds an opposite one ("undo:<move>:<time>"), so what was undone is left out here
  const undone = new Set(Object.values(state.moves).filter(m => m.why === 'undo' && m.id.startsWith('undo:')).map(m => m.id.slice(5, m.id.lastIndexOf(':'))));
  const moves = Object.values(state.moves).filter(m => !undone.has(m.id));
  const cooked = moves.filter(m => m.why === 'cook' && m.q > 0 && inWeek(state.lots[m.lotId]?.cooked)).length;
  const wasted = moves.filter(m => m.why === 'waste' && inWeek(ymd(m.at))).map(m => {
    const lot = state.lots[m.lotId];
    return { lotId: m.lotId, name: lot.name, q: -r3(inLotUnit(lot, m)), u: lot.unit, d: ymd(m.at) };
  });
  return {
    loggedDays, avg: divideSum(sumN(entries.map(e => e.n)), loggedDays || 1), cooked,
    spentCents: buys.reduce((s, b) => s + (b.cents || 0), 0),
    buysWithoutPrice: buys.filter(b => b.cents == null).length, wasted
  };
}

/* ---------- recipes ---------- */

function scale(recipe, portions) {
  const factor = positive(portions) / (recipe.serves || 1);
  return { ...recipe, serves: portions, ing: recipe.ing.map(i => ({ ...i, q: i.q === null ? null : r3(i.q * factor) })) };
}

function recipeN(state, recipe) {
  const sum = sumN(recipe.ing.map(i => nutrients(findFood(state, i.foodId), i.q, i.u)));
  if (estNeeded(recipe, sum)) return { perPortion: estSum(estOf(recipe)), est: true };
  return { perPortion: divideSum(sum, recipe.serves || 1), est: false };
}

// One portion as the diary counts it: like a cooked batch, without ingredients that have no amount.
function recipePortion(state, recipe) {
  const sum = sumN(recipe.ing.filter(i => i.q !== null).map(i => nutrients(findFood(state, i.foodId), i.q, i.u)));
  const partial = estNeeded(recipe, sum) ? estSum(estOf(recipe)) : divideSum(sum, recipe.serves || 1);
  return { n: complete(partial), partial };
}

function missingOne(state, ing, today, inStock) {
  const lots = matching(state, { foodId: ing.foodId, name: ing.n }, today, inStock);
  const u = ing.q === null ? null : anyUnit(ing.u || 'pc');
  if (!u) return { ing, need: null, have: null, short: null, status: 'unknown' };
  const needed = { q: ing.q, u };
  const have = total(lots, findFood(state, ing.foodId), u);
  if (lots.length && !have.count) return { ing, need: needed, have: null, short: null, status: 'unknown' };
  const short = r3(ing.q - have.q);
  return {
    ing, need: needed, have: { q: have.q, u }, short: short > 0 ? { q: short, u } : null,
    status: short <= 0 ? 'have' : have.q > 0 ? 'part' : 'none'
  };
}

const missing = (state, recipe, portions, today, inStock = stock(state, today)) => scale(recipe, portions).ing.map(i => missingOne(state, i, today, inStock));

// German words for the allergen tags Open Food Facts uses, so that "Milch" also excludes "milk".
const ALLERGEN_DE = {
  milch: 'milk', laktose: 'milk', ei: 'eggs', eier: 'eggs', weizen: 'gluten', 'nüsse': 'nuts', 'erdnüsse': 'peanuts',
  erdnuss: 'peanuts', soja: 'soybeans', fisch: 'fish', sellerie: 'celery', senf: 'mustard', sesam: 'sesame',
  krebstiere: 'crustaceans', weichtiere: 'molluscs', lupine: 'lupin', sulfite: 'sulphites'
};

// Short words must match a whole word ("ei" is not in "Reis"); longer ones may sit inside a compound.
function mentions(hay, word) {
  const h = norm(hay);
  return word.length > 3 ? h.includes(word) : h.split(/[^a-z0-9]+/).some(w => w === word || w === word + 's');
}

function avoidance(state, recipe) {
  const words = (state.profile.avoid || []).filter(w => norm(w));
  if (!words.length) return { excluded: false, note: null };
  const terms = words.flatMap(w => [norm(w), get(ALLERGEN_DE, w.trim().toLowerCase())].filter(Boolean).map(norm));
  const unknown = [];
  const hays = [recipe.name];
  for (const ing of recipe.ing) {
    const food = findFood(state, ing.foodId);
    hays.push(ing.n, food?.name || '', food?.de || '', ...(food?.allergens || []));
    if (!food || !food.allergens) unknown.push(ing.n);
  }
  return {
    excluded: terms.some(t => hays.some(h => mentions(h, t))),
    note: unknown.length ? `Allergens unknown for: ${unknown.join(', ')}` : null
  };
}

// Returns [{recipe, missing, all, soon, note}], best first.
function suggest(state, today, { maxMin } = {}) {
  const inStock = stock(state, today);
  const soonLots = inStock.filter(s => s.state === 'soon' || s.state === 'check');
  return Object.values(state.recipes)
    .filter(r => !(maxMin && r.total > maxMin))
    .map(recipe => {
      const { excluded, note } = avoidance(state, recipe);
      if (excluded) return null;
      const rows = missing(state, recipe, recipe.serves, today, inStock);
      const soon = recipe.ing.filter(i => soonLots.some(s => sameThing({ foodId: i.foodId, name: i.n }, s.lot))).length;
      return { recipe, missing: rows, all: rows.length > 0 && rows.every(m => m.status === 'have'), soon, note };
    })
    .filter(Boolean)
    .sort((a, b) => b.all - a.all || b.soon - a.soon ||
      (a.recipe.total ?? 1e9) - (b.recipe.total ?? 1e9) || a.recipe.name.localeCompare(b.recipe.name));
}

/* ---------- standard items ---------- */

// Everything known about one product under any of its names: the food (barcode, values), what the shops print, unit and size with their source.
function product(state, name, foodId = null) {
  const own = markOf(state, name), root = own?.as || text(name), id = markId(root), top = markOf(state, root) || own;
  const food = findFood(state, foodId || top?.foodId);
  const marks = Object.values(state.marks || {}).filter(m => m.id === id || (m.as && markId(m.as) === id) || (food && m.foodId === food.id));
  const pack = food?.pack ? toBase(food, 1, 'pack') : null;
  const mine = marks.find(m => m.one && m.sizeFrom === 'me'), told = marks.find(m => m.one);
  const size = mine ? { ...mine.one, from: 'me' } : pack ? { q: pack.q, u: pack.u, from: food.src?.p === 'me' ? 'me' : 'scan' } : told ? { ...told.one, from: told.sizeFrom || 'receipt' } : null;
  const unitMark = marks.find(m => m.unitFrom === 'me') || marks.find(m => typeof m.pack === 'boolean');
  return {
    name: root, foodId: food ? food.id : null, code: food?.code || null, size,
    unit: unitMark ? { pack: unitMark.pack, from: unitMark.unitFrom || 'guess' } : null,
    names: marks.map(m => ({ name: m.name, shops: Object.keys(m.shops || {}).sort() }))
  };
}

// Bought in two different purchases (receipts, else days). Derived every time, never stored.
function standards(state, least = 2) {
  const groups = new Map();
  for (const buy of Object.values(state.buys)) {
    if (buy.reversed || buy.excluded) continue;
    const mark = markOf(state, buy.name);
    const found = findFood(state, buy.foodId) || findFood(state, mark?.foodId);
    const key = found ? 'f:' + found.id : 'n:' + norm(buy.name);
    const g = groups.get(key) || { key, food: found, buys: [], purchases: new Set() };
    g.buys.push(buy);
    g.purchases.add(buy.receiptId || buy.rid || 'd:' + buy.d);
    groups.set(key, g);
  }
  const lots = Object.values(state.lots).sort((a, b) => a.at - b.at);
  const shop = Object.values(state.shop);
  const out = [];
  for (const { key, food, buys, purchases } of groups.values()) {
    if (purchases.size < least) continue;
    const newest = buys.sort((a, b) => a.d.localeCompare(b.d) || a.at - b.at)[buys.length - 1];
    const ids = new Set(buys.map(b => markId(b.name)));
    const mark = [...buys].reverse().map(b => markOf(state, b.name)).find(Boolean) || null;
    const lot = lots.filter(l => (food && l.foodId === food.id) || ids.has(markId(l.name))).pop();
    // household goods are not standard food items
    if (mark ? !mark.stock : !food && !lot) continue;
    out.push({
      key, name: newest.name, foodId: food ? food.id : null, food, times: purchases.size, last: newest.d,
      one: mark?.one || null, loc: mark?.loc || lot?.loc || 'pantry',
      aisle: food?.aisle || shop.find(i => i.aisle && ids.has(markId(i.name)))?.aisle || ''
    });
  }
  return out.sort((a, b) => b.times - a.times || b.last.localeCompare(a.last) || a.name.localeCompare(b.name));
}

const SIZE_WORD = /\b(?:\d+\s*x\s*)?\d+(?:[.,]\d+)?\s*(?:kg|dag|g|ml|cl|l|er|stk)\b/g;
const words = s => norm(s).replace(SIZE_WORD, ' ').split(/[^a-z0-9]+/).filter(w => w.length > 1 && !/^\d+$/.test(w));
const sizeOf = s => parseQty(norm(s).match(/(?:\d+\s*x\s*)?\d+(?:[.,]\d+)?\s*(?:kg|dag|g|ml|cl|l)\b/)?.[0]);

// How well one word of a receipt name fits a word of the product: whole, shortened, or part of a compound.
function wordFit(short, full) {
  if (short === full) return 1;
  if (short.length >= 3 && full.startsWith(short)) return 0.8;
  if (full.length >= 4 && short.includes(full)) return 0.6;
  return short.length >= 4 && full.includes(short) ? 0.6 : 0;
}

function standardFor(state, food) {
  const own = words(`${food?.name || ''} ${food?.de || ''}`);
  const brand = words(food?.brand || '');
  const pack = food?.pack ? toBase(food, 1, 'pack') : null;
  const out = [];
  // one purchase is enough to ask whether a scanned pack is what a receipt named
  for (const s of standards(state, 1)) {
    if (s.foodId) continue;
    const parts = words(s.name);
    const fit = (w, list) => Math.max(0, ...list.map(x => wordFit(w, x)));
    const inName = parts.map(w => fit(w, own));
    if (!inName.some(Boolean)) continue;
    let score = parts.reduce((sum, w, i) => sum + Math.max(inName[i], fit(w, brand)), 0) / parts.length;
    const size = s.one || sizeOf(s.name);
    if (pack && size && size.u === pack.u) score += Math.abs(size.q - pack.q) < 0.5 ? 0.5 : -0.2;
    if (score >= 0.4) out.push({ ...s, score: round(score, 3) });
  }
  return out.sort((a, b) => b.score - a.score || b.times - a.times).slice(0, 5);
}

/* ---------- shopping text and hints ---------- */

// deptOf(item) names the department and order sorts the names; without them the stored name counts.
function shopText(state, deptOf = i => i.aisle, order = (a, b) => a.localeCompare(b)) {
  const aisles = new Map();
  for (const i of Object.values(state.shop).filter(i => !i.checked && !i.bought)) {
    const aisle = deptOf(i) || 'Other';
    const amount = i.q === null ? '' : ` ${fmt(i.q)} ${i.u}`;
    aisles.set(aisle, [...(aisles.get(aisle) || []), `- ${i.name}${amount}`]);
  }
  return [...aisles].sort((a, b) => order(a[0], b[0])).map(([a, lines]) => `${a}\n${lines.join('\n')}`).join('\n\n');
}

const dayNumber = s => { const [y, m, d] = parts(s); return Date.UTC(y, m - 1, d) / 864e5; };
const daysSince = (ms, today) => dayNumber(today) - dayNumber(ymd(ms));
// three names at most: a long list hides what the hint is about
const names = list => {
  const all = [...new Set(list.map(s => s.lot.name))];
  return all.slice(0, 3).join(', ') + (all.length > 3 ? ` and ${all.length - 3} more` : '');
};

// Uses profile.cookPerWeek (the user's own number) and profile.backupAt (ms of the last export).
function hints(state, today) {
  const inStock = stock(state, today);
  const out = [];
  const add = (key, text, action) => out.push({ key, kind: key, text, action });
  const blocked = inStock.filter(s => s.state === 'blocked');
  if (blocked.length) add('blocked', `Use-by date passed: ${names(blocked)}`, 'review');
  const soon = inStock.filter(s => s.state === 'soon' || s.state === 'check');
  if (soon.length) add('soon', `Check the date: ${names(soon)}`, 'review');
  const portions = inStock.filter(s => s.lot.kind === 'batch' && s.state !== 'blocked');
  if (portions.length) add('portions', `Cooked portions in stock: ${names(portions)}`, 'portions');
  const records = [...TABLES.filter(t => t !== 'hints').flatMap(t => Object.values(state[t] || {}))];
  const since = state.profile.backupAt || Math.min(...records.map(r => r.at).filter(Boolean));
  if (records.length && Number.isFinite(since) && daysSince(since, today) >= 14) add('backup', 'No backup for two weeks or more.', 'backup');
  const lastMove = Math.max(...Object.values(state.moves).map(m => m.at));
  if (inStock.length && daysSince(lastMove, today) >= 21) add('pantry', 'The pantry has not been updated for three weeks.', 'pantry');
  const goal = state.profile.cookPerWeek;
  const done = week(state, monday(today)).cooked;
  if (goal > 0 && Object.keys(state.recipes).length && done < goal) add('rhythm', `Cooked ${done} of your ${goal} times this week.`, 'recipes');
  // a dismissed hint stays away until the day given
  const hidden = key => {
    const until = state.hints[key]?.until;
    return !!until && today < (isNum(until) ? ymd(until) : until);
  };
  return out.filter(h => !hidden(h.key)).slice(0, 4);
}

/* ---------- what is typed into the shopping list ---------- */

// German and English words for an amount, as they stand beside a number. Values are what the list keeps.
const SAID = {
  kg: 'kg', kilo: 'kg', kilos: 'kg', kilogramm: 'kg', kilogram: 'kg', g: 'g', gr: 'g', gramm: 'g', gram: 'g', grams: 'g', dag: 'dag', deka: 'dag',
  l: 'l', ltr: 'l', liter: 'l', liters: 'l', litre: 'l', litres: 'l', ml: 'ml', cl: 'cl', dl: 'dl',
  stk: 'pc', 'stück': 'pc', stueck: 'pc', pc: 'pc', pcs: 'pc', piece: 'pc', pieces: 'pc', flasche: 'pc', flaschen: 'pc', bottle: 'pc', bottles: 'pc',
  pack: 'pack', packs: 'pack', packet: 'pack', packets: 'pack', packung: 'pack', packungen: 'pack', pkg: 'pack', pck: 'pack', 'päckchen': 'pack', paket: 'pack', pakete: 'pack',
  beutel: 'pack', sackerl: 'pack', netz: 'pack', bag: 'pack', bags: 'pack', becher: 'pack', glas: 'pack', 'gläser': 'pack', jar: 'pack', jars: 'pack', box: 'pack', boxes: 'pack',
  el: 'tbsp', tbsp: 'tbsp', tl: 'tsp', tsp: 'tsp', ...Object.fromEntries(Object.keys(COUNTED).map(k => [k, COUNTED[k]]))
};
const NUM = '(\\d+\\s*/\\s*\\d+|\\d+(?:[.,]\\d+)?|½)';
const UNITS = '(' + Object.keys(SAID).sort((a, b) => b.length - a.length).join('|') + ')\\.?(?=\\s|$)';
const AMOUNT_FIRST = new RegExp(`^${NUM}\\s*${UNITS}\\s*(?:of\\s+)?(.*)$`, 'i');
const TIMES_FIRST = new RegExp(`^${NUM}\\s*(?:×|x(?=\\s))\\s*(.+)$`, 'i');
const COUNT_FIRST = new RegExp(`^${NUM}\\s+(.+)$`);
const AMOUNT_LAST = new RegExp(`^(.+?)[\\s:]+${NUM}\\s*${UNITS}$`, 'i');
const TIMES_LAST = new RegExp(`^(.+?)\\s+(?:[x×]\\s*${NUM}|${NUM}\\s*[x×])$`, 'i');
const said = s => (s === '½' ? 0.5 : parseNum(s));

function parseItem(line) {
  let t = String(line ?? '').replace(/\s+/g, ' ').trim().replace(/^[-*•]\s*/, '');
  // "2 x 500 g Mehl" is 1000 g of it
  const pack = t.match(/^(\d+)\s*[x×*]\s*(?=\d)/i);
  if (pack) t = t.slice(pack[0].length);
  const times = pack ? Number(pack[1]) : 1;
  const done = (name, q, u) => (q > 0 ? { name: name.trim(), q: r3(q * times), u: anyUnit(u) } : null);
  let m, x = null;
  if ((m = t.match(AMOUNT_FIRST))) x = done(m[3], said(m[1]), SAID[m[2].toLowerCase()]);
  else if ((m = t.match(TIMES_FIRST) || t.match(COUNT_FIRST))) x = done(m[2], said(m[1]), 'pc');
  else if ((m = t.match(AMOUNT_LAST))) x = done(m[1], said(m[2]), SAID[m[3].toLowerCase()]);
  else if ((m = t.match(TIMES_LAST))) x = done(m[1], said(m[2] || m[3]), 'pc');
  x ||= { name: t, q: null, u: null };
  // a word typed all in small letters begins with a capital on the list
  if (/^\p{Ll}+(?=[\s-]|$)/u.test(x.name)) x.name = x.name[0].toUpperCase() + x.name.slice(1);
  return x;
}
// Several things at once, one a line or with commas between them; the comma of "1,5 l" is not such a comma.
function parseItems(input) {
  const out = [];
  for (const piece of String(input ?? '').split(/[\n;]+|(?<!\d),|,(?!\d)/)) {
    if (!piece.trim()) continue;
    const x = parseItem(piece), last = out[out.length - 1];
    if (x.name) out.push(x);
    else if (last && last.q === null) Object.assign(last, { q: x.q, u: x.u }); // "Milch, 2 l"
  }
  return out;
}

/* ---------- backup and merge ---------- */

const exportData = (state, now) => ({ app: 'KogsNutrition', v: 1, at: now, state });

const isN = n => isObj(n) && NKEYS.every(k => n[k] === null || n[k] === undefined || (isNum(n[k]) && n[k] >= 0));
const isStr = x => typeof x === 'string';
const strOrNull = x => x === null || x === undefined || isStr(x);
const VALID = {
  foods: r => isStr(r.name) && (r.per === 'g' || r.per === 'ml') && isN(r.n),
  diary: r => isStr(r.name) && isYmd(r.d) && MEALS.includes(r.meal) && isN(r.n) && Array.isArray(r.moveIds) && strOrNull(r.lotId),
  lots: r => isStr(r.name) && LOT_UNITS.includes(r.unit) && isObj(r.date) && (r.date.d === null || isYmd(r.date.d)),
  recipes: r => isStr(r.name) && Array.isArray(r.ing) && r.ing.every(isObj) && Array.isArray(r.steps),
  shop: r => isStr(r.name) && Array.isArray(r.need) && (r.q === null || isNum(r.q)),
  buys: r => isStr(r.name) && isYmd(r.d) && (r.cents === null || Number.isInteger(r.cents)) && isNum(r.q) && strOrNull(r.rid),
  marks: r => r.id.startsWith('m:') && isStr(r.name) && strOrNull(r.foodId) && LOCS.includes(r.loc) && typeof r.stock === 'boolean' &&
    (r.pack === undefined || typeof r.pack === 'boolean') && (r.shops === undefined || isObj(r.shops)) &&
    (r.one === null || (isObj(r.one) && isNum(r.one.q) && r.one.q > 0 && ['g', 'ml', 'pc'].includes(r.one.u))),
  hints: () => true,
  water: r => isYmd(r.d) && isNum(r.ml) && r.ml > 0,
  plan: r => isYmd(r.d) && isStr(r.kind),
  media: r => isStr(r.kind) && strOrNull(r.ref) && strOrNull(r.file),
  moves: r => isStr(r.lotId) && isNum(r.q) && WHY.includes(r.why)
};

function checkFile(file) {
  const bad = () => fail('bad_input', 'This is not a valid Morrow Table backup.');
  if (isStr(file)) { try { file = JSON.parse(file); } catch { bad(); } }
  if (!isObj(file) || file.app !== 'KogsNutrition' || file.v !== 1 || !isObj(file.state)) bad();
  const s = { ...file.state };
  for (const name of LATER) if (s[name] === undefined) s[name] = {};
  for (const [name, valid] of Object.entries(VALID)) {
    if (!isObj(s[name])) bad();
    for (const [id, r] of Object.entries(s[name])) {
      if (id === '__proto__' || !isObj(r) || r.id !== id || !isNum(r.at) || !isNum(r.up) || !valid(r)) bad();
    }
  }
  if (!isObj(s.tomb) || !Object.entries(s.tomb).every(([id, ms]) => id !== '__proto__' && isNum(ms))) bad();
  if (!isObj(s.profile) || !Array.isArray(s.done) || !s.done.every(isStr)) bad();
  return s;
}

// Two devices can each change the same diary entry or use the same stock. All moves are kept, so afterwards
// each entry's moves must add up to what the winning entry says, and no lot may be below zero.
function repairStock(merged) {
  const fixed = new Set();
  const fix = (lotId, q, ref) => {
    const own = Object.values(merged.moves).filter(m => m.lotId === lotId);
    const id = `fix:${lotId}:${own.length}`;
    const at = Math.max(...own.map(m => m.at));
    merged.moves[id] = { id, lotId, q: r3(q), why: 'correct', ref, at, up: at };
    fixed.add(lotId);
  };
  const net = new Map();
  for (const m of Object.values(merged.moves)) {
    if (!has(merged.diary, m.ref) && !has(merged.tomb, m.ref)) continue;
    const key = JSON.stringify([m.ref, m.lotId]);
    net.set(key, (net.get(key) || 0) + m.q);
  }
  for (const [key, sum] of net) {
    const [ref, lotId] = JSON.parse(key);
    const own = (get(merged.diary, ref)?.moveIds || []).map(id => get(merged.moves, id)).filter(m => m?.lotId === lotId);
    const off = r3(own.reduce((s, m) => s + m.q, 0) - sum);
    if (off) fix(lotId, off, ref);
  }
  // a receipt taken back on one device while its amount was corrected on the other: the correction must not leave stock behind
  for (const b of Object.values(merged.buys)) {
    const q = b.reversed && has(merged.lots, b.lotId) ? lotQty(merged, b.lotId) : 0;
    if (!(q > 0)) continue;
    const own = Object.values(merged.moves).filter(m => m.lotId === b.lotId);
    if (own.some(m => m.ref === b.id && m.why === 'correct' && m.q > 0) && !own.some(m => m.ref !== b.id && m.q > 0 && m.at > b.reversedAt)) fix(b.lotId, -q, b.lotId);
  }
  for (const lotId of Object.keys(merged.lots)) {
    const q = lotQty(merged, lotId);
    if (q < 0) fix(lotId, -q, lotId);
  }
  return fixed;
}

// Each answer has its own time in `f`; answers saved by an older version all count from `up`.
// An answer with a time and no value was taken back; one with neither is simply not known there.
const answerKeys = p => [...new Set([...Object.keys(p), ...Object.keys(p.f || {})])].filter(k => k !== 'up' && k !== 'f');
function answered(p, k) {
  if (k === 'backupAt') return p[k] || 0;
  if (p.f && (p.up || 0) <= Math.max(0, ...Object.values(p.f))) return has(p.f, k) ? p.f[k] : has(p, k) ? 0 : -1;
  return has(p, k) ? p.up || 0 : -1;
}
// undo: only what differs from now counts as answered at `up`
function restampProfile(was, cur, up) {
  const { f: _, ...out } = was, f = {};
  for (const k of new Set([...answerKeys(was), ...answerKeys(cur)])) if (k !== 'backupAt') f[k] = plain(was[k]) === plain(cur[k]) ? Math.max(0, answered(cur, k)) : up;
  return { ...out, up, f };
}
function mergeProfile(mine, theirs) {
  const out = {}, f = {};
  for (const k of new Set([...answerKeys(mine), ...answerKeys(theirs)])) {
    const [a, b] = [answered(mine, k), answered(theirs, k)];
    const from = a < 0 ? theirs : b < 0 ? mine : later(mine[k], a, theirs[k], b) ? mine : theirs;
    if (from[k] !== undefined) out[k] = from[k];
    if (k !== 'backupAt') f[k] = Math.max(a, b);
  }
  const up = Math.max(mine.up || 0, theirs.up || 0);
  if (up) out.up = up;
  if (mine.f || theirs.f) out.f = f;
  return out;
}

// piece: only some records, and more of them may be on the way; the stock is then put right by repair(), once all are there
function mergeData(state, file, piece = false) {
  const other = checkFile(file);
  const merged = { ...state, tomb: { ...state.tomb }, moves: { ...state.moves } };
  const counts = { added: 0, changed: 0, removed: 0 };
  for (const [id, ms] of Object.entries(other.tomb)) merged.tomb[id] = Math.max(ms, get(merged.tomb, id) || 0);
  const deleted = r => has(merged.tomb, r.id) && merged.tomb[r.id] >= r.up;

  for (const name of TABLES) {
    const table = { ...state[name] };
    for (const [id, theirs] of Object.entries(other[name])) {
      const mine = get(table, id);
      if (deleted(theirs) || theirs === mine) continue;
      if (mine && name === 'shop') {
        const both = mergeLine(mine, theirs);
        if (plain(both) === plain(withStamps(mine))) continue;
        table[id] = both;
      } else if (mine && GROUP[name]) {
        const both = mergeRecord(name, mine, theirs);
        if (plain(both) === plain(tidy(mine))) continue;
        table[id] = both;
      } else {
        if (mine && (theirs.up < mine.up || (theirs.up === mine.up && !(plain(theirs) > plain(mine))))) continue;
        table[id] = theirs;
      }
      counts[mine ? 'changed' : 'added']++;
    }
    for (const r of Object.values(table)) {
      if (!deleted(r)) continue;
      delete table[r.id];
      if (has(state[name], r.id)) counts.removed++;
    }
    merged[name] = table;
    if (name === 'shop' && Object.keys(other.shop).length) foldLines(merged);
  }

  const touched = new Set();
  for (const [id, m] of Object.entries(other.moves)) {
    const mine = get(merged.moves, id);
    // the same receipt line, entered on two devices: the later one counts on both
    if (mine && (m.at < mine.at || (m.at === mine.at && m.q <= mine.q))) continue;
    // one record at a time, the stock itself may come a moment later
    if (!piece && !has(merged.lots, m.lotId)) fail('bad_input', 'The backup has stock changes without their stock.');
    merged.moves[id] = m;
    touched.add(m.lotId);
  }
  const stockChanged = ['moves', 'lots', 'diary'].some(t => Object.keys(other[t]).length) || Object.keys(other.tomb).some(id => has(state.diary, id));
  if (stockChanged && !piece) for (const lotId of repairStock(merged)) touched.add(lotId);
  for (const lotId of touched) if (has(state.lots, lotId) && merged.lots[lotId] === state.lots[lotId]) counts.changed++;

  const profile = mergeProfile(state.profile, other.profile);
  if (plain(profile) !== plain(state.profile)) { merged.profile = profile; counts.changed++; }

  const moved = Object.keys(merged.moves).length !== Object.keys(state.moves).length;
  const buried = Object.entries(merged.tomb).some(([id, ms]) => state.tomb[id] !== ms);
  if (!moved && !buried && !counts.added && !counts.changed && !counts.removed) return { state, ...counts };
  merged.done = [...new Set([...other.done, ...state.done])].slice(-300);
  merged.rev = state.rev + 1;
  return { state: merged, ...counts };
}

/* ---------- one record at a time, for the live sync ----------
   key = "<table>|<id>"; besides the tables there are moves, tomb (a time) and "profile|me". */
const STORES = [...TABLES, 'moves', 'tomb'];
function record(state, key) {
  const i = key.indexOf('|'), table = key.slice(0, i), id = key.slice(i + 1);
  if (table === 'profile') return state.profile;
  return get(state[table], id);
}
// Equal texts mean equal records, also when only one of them remembers the times of its fields.
const recordText = (key, r) => plain(!r ? r : key.startsWith('shop|') ? withStamps(r) : has(GROUP, key.slice(0, key.indexOf('|'))) ? tidy(r) : r) ?? '';
function recordKeys(state) {
  const keys = STORES.flatMap(t => Object.keys(state[t] || {}).map(id => `${t}|${id}`));
  if (Object.keys(state.profile).length) keys.push('profile|me');
  return keys;
}
// What differs between two states; records are replaced and never edited, so comparing them is enough.
function changedKeys(a, b) {
  const keys = [];
  for (const t of STORES) {
    const x = a[t] || {}, y = b[t] || {};
    if (x === y) continue;
    for (const id in y) if (x[id] !== y[id]) keys.push(`${t}|${id}`);
  }
  if (a.profile !== b.profile) keys.push('profile|me');
  return keys;
}
// records: [[key, record]]. A record that is not valid is left out, never the whole delivery.
function joinRecords(state, records) {
  const part = { profile: {}, done: [] };
  for (const t of STORES) part[t] = {};
  for (const [key, r] of records) {
    const i = key.indexOf('|'), t = key.slice(0, i), id = key.slice(i + 1);
    if (id === '__proto__') continue;
    if (t === 'tomb') { if (isNum(r)) part.tomb[id] = r; continue; }
    if (t === 'profile') { if (isObj(r)) part.profile = r; continue; }
    if (has(part, t) && isObj(r) && r.id === id && isNum(r.at) && isNum(r.up) && VALID[t]?.(r)) part[t][id] = r;
  }
  return mergeData(state, { app: 'KogsNutrition', v: 1, at: 0, state: part }, true).state;
}
function repair(state) {
  const merged = { ...state, moves: { ...state.moves } };
  return repairStock(merged).size ? { ...merged, rev: state.rev + 1 } : state;
}
/* For undo: the state as it is now without one change. What another device has changed since stays: only fields that still
   are as the change left them go back. */
function withoutChange(cur, before, after) {
  const out = { ...cur };
  for (const t of [...TABLES, 'moves']) {
    const x = before[t] || {}, y = after[t] || {};
    if (x === y) continue;
    const table = { ...cur[t] };
    for (const id of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (x[id] === y[id]) continue;
      if (!x[id]) delete table[id];
      else if (!y[id]) table[id] ||= x[id];
      else if (table[id]) table[id] = t === 'shop' ? lineBack(x[id], y[id], table[id]) : GROUP[t] ? recordBack(t, x[id], y[id], table[id]) : plain(table[id]) === plain(y[id]) ? x[id] : table[id];
    }
    out[t] = table;
  }
  if (before.profile !== after.profile) {
    out.profile = { ...cur.profile };
    for (const k of new Set([...answerKeys(before.profile), ...answerKeys(after.profile)])) if (plain(before.profile[k]) !== plain(after.profile[k])) {
      if (before.profile[k] === undefined) delete out.profile[k]; else out.profile[k] = before.profile[k];
    }
  }
  return out;
}
function recordBack(name, was, then, cur) {
  const out = { ...cur };
  for (const [, keys] of groupsOf(name, was, then, cur)) {
    if (partOf(was, keys) === partOf(then, keys) || partOf(cur, keys) !== partOf(then, keys)) continue;
    for (const k of keys) if (was[k] === undefined) delete out[k]; else out[k] = was[k];
  }
  return out;
}
const typedOf = a => plain([a.q, a.u, a.t, a.s]);
function lineBack(was, then, cur) {
  const [x, y, z] = [was, then, cur].map(withStamps), out = { ...z };
  for (const k of SHOP_FIELDS) if (plain(x[k]) !== plain(y[k]) && plain(z[k]) === plain(y[k])) out[k] = x[k];
  const back = (a, b, c) => { const all = { ...c }; for (const id of Object.keys(b)) if (plain(a[id]) !== plain(b[id]) && plain(c[id]) === plain(b[id])) all[id] = a[id] || [0, b[id][1], b[id][2]]; return all; };
  const typed = typedOf(x.a) !== typedOf(y.a) && typedOf(z.a) === typedOf(y.a) ? x.a : z.a;
  out.a = { ...typed, p: back(x.a.p, y.a.p, z.a.p) };
  if (z.g) out.g = back(x.g || {}, y.g || {}, z.g);
  return out;
}
// what undo put back counts as changed now, and only that
function restamp(name, r, cur, up) {
  if (name !== 'shop') return !GROUP[name] ? { ...r, up } : cur ? timed(name, cur, r, up) : tidy({ ...r, f: undefined, up });
  if (!cur) return withStamps({ ...sumOf(withStamps(r)), f: undefined, g: undefined, a: undefined, up });
  const old = withStamps(cur), f = { ...old.f };
  const now = (a, b) => Object.fromEntries(Object.entries(a).map(([id, v]) => [id, plain(v) === plain(b[id]) ? v : [v[0], v[1], up]]));
  for (const k of SHOP_FIELDS) if (plain(r[k]) !== plain(old[k])) f[k] = up;
  const out = { ...r, f, a: { ...r.a, t: typedOf(r.a) === typedOf(old.a) ? r.a.t : up, p: now(r.a.p, old.a.p) }, up };
  if (r.g) out.g = now(r.g, old.g || {});
  if (newest(out) < up) return cur;
  return sumOf(out);
}

/* ---------- the meal plan and water, as the pages read them ---------- */
const plan = state => Object.values(state.plan || {}).filter(r => r.meal && r.kind !== 'empty').sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : MEALS.indexOf(a.meal) - MEALS.indexOf(b.meal)));
const water = (state, d) => { const list = Object.values(state.water || {}).filter(w => w.d === d).sort((a, b) => a.at - b.at); return { list, ml: list.reduce((s, w) => s + w.ml, 0) }; };
// By hand bought in the days before a receipt and without a price of its own: the receipt line may be this purchase.
function boughtByHand(state, { foodId, name }, d) {
  return Object.values(state.buys).filter(b => !b.rid && !b.reversed && !b.excluded && b.cents === null && b.d <= addDays(d, 3) && b.d >= addDays(d, -3) && sameThing(b, { foodId, name })).sort((a, b) => a.at - b.at);
}

/* ---------- exchange with KogsKalender ---------- */

// Accepts an array, an {id: recipe} map, or a wrapper {_mr_: …}. Returns recipes ready for recipe.save.
function recipesFromKalender(json) {
  let data = json;
  if (isStr(data)) { try { data = JSON.parse(data); } catch { fail('bad_input', 'Not a JSON file.'); } }
  if (isObj(data) && data._mr_) data = data._mr_;
  const list = Array.isArray(data) ? data.map(r => [r?.id, r]) : isObj(data) ? Object.entries(data) : fail('bad_input', 'No recipes found.');
  return list.map(([id, r]) => {
    if (!isObj(r) || (r.ing !== undefined && !(Array.isArray(r.ing) && r.ing.every(isObj)))) fail('bad_input', 'No recipes found.');
    const steps = isStr(r.steps) ? r.steps.split('\n').map(text).filter(Boolean) : r.steps;
    if (steps !== undefined && steps !== null && !Array.isArray(steps)) fail('bad_input', 'No recipes found.');
    const ing = (r.ing || []).map(i => ({ ...i, q: parseNum(i.q) }));
    const record = recipeRecord({ ...r, ing, steps, serves: parseNum(r.serves) || 1, tags: Array.isArray(r.tags) ? r.tags : [] });
    return r.id || (!Array.isArray(data) && id) ? { id: r.id || id, ...record } : record;
  });
}

// KogsKalender keeps the steps as one text and counts pieces in "pcs".
const recipesToKalender = state => Object.fromEntries(Object.values(state.recipes).map(({ at, up, ...r }) =>
  [r.id, { ...r, steps: r.steps.join('\n'), ing: r.ing.map(i => ({ ...i, u: unit(i.u) === 'pc' ? 'pcs' : i.u })) }]));

const KN = {
  NKEYS, MEALS, LOCS, KNError,
  parseNum, fmt, unit, anyUnit, parseQty, parseItems, toBase, nutrients, sumN,
  checkCode, gtin14, sameCode,
  fromOff, genericFoods, searchLocal, matcher,
  apply, stock, lotQty, available, pickLots,
  day, days, week,
  scale, recipeN, recipePortion, missing, suggest, shopText, hints,
  ymd, addDays, monday,
  exportData, mergeData, record, recordKeys, recordText, changedKeys, joinRecords, repair, withoutChange, restamp, restampProfile, plain, plan, water, boughtByHand, TABLES,
  recipesFromKalender, recipesToKalender,
  normName: norm, markId, hasReceipt, standards, standardFor, product
};
if (typeof module !== 'undefined' && module.exports) module.exports = KN; else root.KN = KN;
})(typeof self !== 'undefined' ? self : this);
