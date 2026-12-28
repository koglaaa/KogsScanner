// KogsNutrition receipt reading (see ARCHITECTURE.md, "Receipts"). Pure: no DOM, no storage, no clock of its own.
(function (root) {
'use strict';
const KN = typeof module !== 'undefined' && module.exports ? require('./core.js') : root.KN;
const Depts = typeof module !== 'undefined' && module.exports ? require('./departments.js') : root.Depts;

const MAX_TEXT = 200000, MAX_LINES = 5000, MAX_ITEMS = 200, MAX_NAME = 80;
const bad = () => { throw new KN.KNError('bad_input', 'This is not a readable receipt.'); };
const r3 = x => Math.round((x + Number.EPSILON) * 1000) / 1000;
const euro = c => (c / 100).toFixed(2);

/* ---------- pdf.js text items to lines ---------- */

function linesFromItems(items) {
  const cells = (Array.isArray(items) ? items : [])
    .filter(i => i && typeof i.str === 'string' && i.str.trim() && Array.isArray(i.transform))
    .map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width || 0, h: Math.abs(i.transform[3]) || 10 }))
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const c of cells) {
    const row = rows[rows.length - 1];
    if (row && Math.abs(row.y - c.y) <= Math.max(2, c.h * 0.4)) row.cells.push(c);
    else rows.push({ y: c.y, cells: [c] });
  }
  return rows.map(row => {
    let out = '', end = null;
    for (const c of row.cells.sort((a, b) => a.x - b.x)) {
      const gap = end === null ? 0 : c.x - end;
      if (end !== null) out += gap > c.h * 0.9 ? '  ' : gap > c.h * 0.15 ? ' ' : '';
      out += c.s;
      end = c.x + c.w;
    }
    return out.trim();
  });
}

/* ---------- names ---------- */

// German joins words, so a household word inside a food name must not count: Sonnenblumenbrot, Schwammerl, Serviettenknödel,
// Bauernpfandl, Pflastersteine (gingerbread). Flowers are a word that starts or ends with "blumen".
const PAID_ONLY = ['sackerl', 'trage?tasche', 'obstsack', 'stofftasche', 'papiertasche', 'einkaufstasche', 'pfand(?!l(?:\\b|n))', 'leergut',
  'gutschein', 'liefergebühr', 'versand', 'servicegebühr'];
const NON_FOOD = new RegExp([...PAID_ONLY, 'waschmittel', 'spulmittel', 'spuelmittel', 'spülmittel',
  'toilettenpapier', 'klopapier', '\\bwc\\b', 'küchenrolle', 'kuechenrolle', 'taschentuch', 'taschentüch', 'zahnpasta', 'zahncreme',
  'zahnbürste', 'shampoo', 'duschgel', '\\bseife', 'flüssigseife', '\\bdeo', 'windel', 'batterie', 'müllsack', 'müllbeutel', 'alufolie',
  'frischhaltefolie', 'backpapier', 'serviette(?!n-?kn)', '\\bkerze', 'zeitung', 'zigarette', 'tabak', 'katzen(?!zungen)', 'hunde(?!rt)', 'reiniger',
  'weichspüler', 'weichspueler', '\\bputz', 'schwamm(?!erl)', 'rasier', 'tampon', 'slipeinlage', '\\bwatte', 'pflaster(?!stein)', '\\bblumen(?!kohl|honig)', 'blumen(?![a-zäöüß])', 'feuerzeug'
].join('|'), 'i');
const isFood = name => !NON_FOOD.test(String(name ?? ''));
// kitchen towels go into the pantry too; bags, deposits and fees are only paid for
const isKept = (re => name => !re.test(String(name ?? '')))(new RegExp(PAID_ONLY.join('|'), 'i'));
const isDeposit = name => /pfand(?!l(?:\b|n))|leergut/i.test(String(name ?? ''));

const FREEZER = /\btk\b|^tk[- ]|tiefk|gefroren|speiseeis|\beis\b|eiscreme|pizza(?!teig|k[äa]|tomat|gew|sauce|so[sß]|mehl|schinken|salami)|fischst|pommes/i;
const SHELF = /brot\b|semmel|weckerl|geb[äa]ck|striezel|kipferl|toast|suppe|h-?milch|haltbar|erdnuss|kokos|pulver|nudel|spaghetti|\breis\b|dose|konserve|chips|keks|schoko|waffel|zwieback|essig|sauce|sugo/i;
const FRIDGE = /milch|jogh|jogurt|butter|käse|kaese|topfen|rahm\b|sahne|obers|schinken|wurst|würst|speck|fleisch|hühner|huehner|\bhuhn|hendl|\bpute|\brind|schwein|faschiert|lachs|\bfisch|\beier\b|tofu|salat|hummus|mozzarella|gouda|emmentaler|\bfeta\b|parmesan|skyr|kefir|margarine|teig\b/i;
function guessLoc(name) {
  const s = String(name ?? '');
  if (!isFood(s)) return 'pantry';
  if (FREEZER.test(s)) return 'freezer';
  return !SHELF.test(s) && FRIDGE.test(s) ? 'fridge' : 'pantry';
}

// Long numbers, masked card numbers and mail addresses are never kept, whatever line they came from.
const clean = s => String(s).replace(/\S+@\S+/g, ' ').replace(/[x*#]{3,}[\s\d]*/gi, ' ').replace(/(?:\d[ -]?){8,}\d?/g, ' ')
  .replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);

function sizeIn(name) {
  const m = name.match(/(?:\d+\s*[x×*]\s*)?(?:\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?)\s*(?:kg|dag|g|ml|cl|l)(?![\p{L}\d])/iu);
  const q = m && KN.parseQty(m[0]);
  if (q) return q;
  const n = name.match(/(?<![\d.,])(\d{1,3})\s*(?:er|stk\.?|stück)(?![\p{L}\d])/iu);
  return n && Number(n[1]) > 0 ? { q: Number(n[1]), u: 'pc' } : null;
}

function item(name, count, size, cents) {
  return { name, count, q: size ? size.q : null, u: size ? size.u : null, cents, food: isFood(name), loc: guessLoc(name) };
}

/* ---------- dates and stores ---------- */

// Only a real day that is not in the future; anything else is unknown.
function dateOf(y, m, d, today) {
  const year = y < 100 ? 2000 + y : y;
  const s = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  if (year < 2000 || KN.addDays(s, 0) !== s) return null;
  return today && s > today ? null : s;
}

function readDate(str, today) {
  let m = str.match(/(?<![\d.])(\d{1,2})\.(\d{1,2})\.(\d{4}|\d\d)(?![\d.,]\d)/);
  if (m) return dateOf(Number(m[3]), Number(m[2]), Number(m[1]), today);
  m = str.match(/(?<!\d)(\d{4})-(\d\d)-(\d\d)(?!\d)/);
  return m ? dateOf(Number(m[1]), Number(m[2]), Number(m[3]), today) : null;
}

const readTime = str => {
  const m = str.match(/(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?(?![\d:])/);
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
};
const NOT_A_DATE = /gültig|gueltig|einlös|einloes|mindestens haltbar|\bmhd\b|\bbis\b|geburt|öffnungs|\bmo\s*-/i;

function dateAndTime(lines, today) {
  const usable = lines.filter(l => !NOT_A_DATE.test(l));
  const dated = usable.filter(l => readDate(l, today));
  const line = dated.find(l => readTime(l) || /datum/i.test(l)) || dated[0];
  if (!line) return { d: null, time: null };
  const near = usable.find(l => /uhrzeit|\bzeit\b|\buhr\b/i.test(l) && readTime(l));
  return { d: readDate(line, today), time: readTime(line) || (near ? readTime(near) : null) };
}

// Only names from this list are reported, so that no address or person ends up as the store.
const STORES = [
  [/billa\s*plus/i, 'Billa Plus'], [/\bbilla\b/i, 'Billa'], [/interspar/i, 'Interspar'], [/eurospar/i, 'Eurospar'], [/\bspar\b/i, 'Spar'],
  [/\bhofer\b/i, 'Hofer'], [/\blidl\b/i, 'Lidl'], [/\bpenny\b/i, 'Penny'], [/\bm-?preis\b/i, 'MPreis'], [/unimarkt/i, 'Unimarkt'],
  [/\badeg\b/i, 'Adeg'], [/nah\s*&\s*frisch/i, 'Nah&Frisch'], [/\bmetro\b/i, 'Metro'], [/\bmerkur\b/i, 'Merkur'], [/\bbipa\b/i, 'BIPA'],
  [/\bdm[- ]drogerie|^dm\b/i, 'dm'], [/\bmüller\s+drogerie/i, 'Müller']
];
const storeIn = str => STORES.find(([re]) => re.test(str))?.[1] || null;

/* ---------- text receipts ---------- */

const AMOUNT = String.raw`\d{1,3}(?:[.,]\d{3})+[.,]\d\d|\d{1,6}[.,]\d\d`;
const PRICE_END = new RegExp(String.raw`(?:^|\s)(?:(?:EUR|€)\s*)?(-\s?)?(?:(?:EUR|€)\s*)?(${AMOUNT})(\s?-)?(?:\s?(?:EUR|€))?(\s?-)?(?:\s*\*?\s*(?:[A-E]|[0-9])?\s*\*?)?$`, 'i');
const toCents = s => {
  const i = s.length - 3;
  return Number(s.slice(0, i).replace(/[.,]/g, '')) * 100 + Number(s.slice(i + 1));
};

// { cents (negative for a minus before or after), rest } or null
function priceAtEnd(line) {
  const m = line.match(PRICE_END);
  if (!m) return null;
  const sign = m[1] || m[3] || m[4] ? -1 : 1;
  return { cents: sign * toCents(m[2]), rest: line.slice(0, m.index).trim() };
}

const UNIT_PRICE = String.raw`(?:(?:EUR|€)\s*)?(\d{1,4}[.,]\d\d)(?![\d]|\s*(?:kg|g|ml|l)(?![\p{L}]))(?:\s*(?:EUR|€))?`;
const WEIGHT = new RegExp(String.raw`(?<![\d.,])(\d{1,3}[.,]\d{1,3})\s*kg\s*(?:[x×*à@]\s*)?${UNIT_PRICE}(?:\s*\/\s*kg)?`, 'iu');
const COUNT = new RegExp(String.raw`(?<![\d.,])(\d{1,3})\s*(?:stk\.?|stück|st\.)?\s*[x×*à@]\s*${UNIT_PRICE}(?:\s*\/\s*(?:stk\.?|stück))?`, 'iu');

function quantityIn(line) {
  let m = line.match(WEIGHT);
  if (m) {
    const kg = Number(m[1].replace(',', '.'));
    return kg > 0 ? { count: 1, size: { q: r3(kg * 1000), u: 'g' }, expect: Math.round(kg * toCents(m[2])), m } : null;
  }
  m = line.match(COUNT);
  if (m && Number(m[1]) > 0) return { count: Number(m[1]), size: null, expect: Number(m[1]) * toCents(m[2]), m };
  return null;
}
const without = (line, m) => `${line.slice(0, m.index)} ${line.slice(m.index + m[0].length)}`.trim();
const fits = (quantity, cents) => Math.abs(quantity.expect - cents) <= 1;

const NOISE = new RegExp([
  String.raw`\b(?:uid|mwst|ust|netto|brutto|bankomat|bankomatkarte|maestro|mastercard|visa|kreditkarte|debit|kontaktlos|terminal|iban|bic|trx|tse|rksv)\b`,
  String.raw`\batu\s?\d`, String.raw`signatur|beleg|rechnungs?[- ]?n|\bkass[ae]\b|filiale|\btel\b|telefon|\bfax\b|öffnungszeit|www\.|https?:|@`,
  String.raw`karten?[- ]?n(?:r|ummer)|kunden[- ]?n|kundenkarte|bestell[- ]?n|punkte|jö.{0,20}(?:karte|\bnr\b|nummer)|[x*#]{4,}`,
  String.raw`rückgeld|rueckgeld|\bgegeben\b|wechselgeld|zahlung|bezahlt|zahlart|\bdatum\b|uhrzeit|vielen dank|\bdanke\b|bedien`,
  String.raw`stra(?:ß|ss)e\b|str\.\s*\d|gasse\b|platz\s*\d|^\d{4}\s+\p{Lu}[\p{Ll}]+`,
  String.raw`gespart|sie sparen|gesamtersparnis|ersparnis (?:gesamt|heute)|(?:summe|gesamt).{0,12}(?:rabatt|erspar|vorteil)|^statt\b`,
  String.raw`^(?:eur|€)$|^[A-E]\s*[:=]?\s*\d{1,2}\s*%|^[-=_*.#\s]+$|anzahl (?:artikel|posten)|^bar\b(?!\S)`
].join('|'), 'iu');

const SUBTOTAL = /^\W*(?:zwischen\s*-?\s*summe|zw\.?\s*-?\s*summe|subtotal)/i;
const PAYABLE = /^\W*(?:zu\s*zahlen|zahlbetrag|rechnungsbetrag|endbetrag|zu\s*bezahlen)/i;
const TOTAL = /^\W*(?:zu\s*(?:be)?zahlen|zahlbetrag|rechnungsbetrag|endbetrag|summe\b|total(?:betrag)?\b|gesamt(?:betrag|summe|preis)?\b)/i;
const NOT_TOTAL = /rabatt|erspar|gespart|vorteil|mwst|\bust\b|steuer|punkte|netto|gewicht/i;
const isTotal = l => TOTAL.test(l) && !NOT_TOTAL.test(l) && !SUBTOTAL.test(l);

const DISCOUNT_WORDS = /^(?:(?:jö|aktions?|mengen|sofort|treue|preis|lidl ?plus)[\s-]*)?(?:rabatt|nachlass|preisvorteil|ersparnis)(?!\p{L})|^-\s?\d{1,2}\s?%|^minus\s?\d{1,2}\s?%|^aktion\s*-/iu;
const DISCOUNT_HINT = /rabatt|nachlass|preisvorteil|^-?\s?\d{1,2}\s?%|^aktion$|^jö\b/i;
const STORNO = /(?:^|\W)(?:sofort|zeilen|artikel)?-?storno(?:\W|$)/i;
// ends like a price whose digits could not be read
const LOOKS_PRICED = /\d\s?[.,]\s?[\dOolI?]{2}\s*(?:€|EUR)?\s*[A-D*]?$/;

// Where the items end: the first total, unless a discount and another total (or "zu zahlen") follow it.
function findEnd(lines) {
  const first = lines.findIndex(l => priceAtEnd(l) && !isTotal(l) && !NOISE.test(l));
  const totals = lines.map((l, i) => (isTotal(l) && i > first ? i : -1)).filter(i => i >= 0);
  if (!totals.length) return -1;
  let end = totals[0];
  for (const next of totals.slice(1)) {
    const between = lines.slice(end + 1, next);
    const discount = between.some(l => priceAtEnd(l)?.cents < 0 || DISCOUNT_WORDS.test(l));
    const paid = between.some(l => /bankomat|karte|rückgeld|gegeben|mwst|^bar\b/i.test(l));
    if (paid || !(discount || PAYABLE.test(lines[next]))) break;
    end = next;
  }
  return end;
}

function totalAt(lines, i) {
  const own = priceAtEnd(lines[i]);
  const found = own || (lines[i + 1] && priceAtEnd(lines[i + 1]));
  return found && (own || !found.rest) ? found.cents : null;
}

function readItems(lines, end) {
  const items = [], warnings = [];
  let name = null;      // a name still waiting for its price
  let amount = null;    // a quantity line still waiting for its item
  let last = null;      // the item made by the line just before
  let extra = 0;        // discounts and returned deposit for the whole receipt (negative)
  let subtotal = false, storno = false;

  const warn = (what, line) => warnings.push(`${what}: ${clean(line) || '(unreadable)'}`);
  const push = (rawName, cents, quantity) => {
    let n = clean(rawName).replace(/^(?:\d{4,}\s+)/, '').replace(/[\s:*]+$/, '');
    let count = quantity?.count || 1;
    const lead = !quantity && n.match(/^(\d{1,2})\s*(?:[x×]|stk\.?|stück)\s+(?=\p{L})/iu);
    if (lead && Number(lead[1]) > 0) { count = Number(lead[1]); n = n.slice(lead[0].length); }
    if ((n.match(/\p{L}/gu) || []).length < 2) { warn('A price without a readable name', `${rawName} ${euro(cents)}`); return; }
    last = item(n, count, quantity?.size || sizeIn(n), cents);
    items.push(last);
  };
  // a name followed by a quantity line without a total: the price is amount × unit price
  const flush = () => {
    if (name && amount) push(name, amount.total ?? amount.expect, amount);
    else if (amount) warn('A quantity without an item', amount.line);
    else if (name && items.length) warn('Line not read', name);
    name = amount = null;
  };
  const takeBack = (cents, label) => {
    const key = KN.markId(label.replace(STORNO, ' '));
    let at = -1;
    for (let i = items.length - 1; i >= 0; i--) {
      if (items[i].cents !== cents) continue;
      if (at < 0) at = i;
      if (KN.markId(items[i].name) === key) { at = i; break; }
    }
    if (at >= 0) items.splice(at, 1);
    else warn('Storno without a matching item', `${label} ${euro(cents)}`);
    storno = false;
    last = null;
  };
  const discount = (cents, label) => {
    const above = items[items.length - 1];
    const back = isDeposit(label);
    if (subtotal || back || !above) { extra -= cents; return; }
    const part = Math.min(cents, above.cents);
    above.cents -= part;
    extra -= cents - part;
  };

  for (let i = 0; i < end; i++) {
    const line = lines[i];
    if (SUBTOTAL.test(line) || isTotal(line)) {
      flush();
      if (items.length) subtotal = true;
      if (!priceAtEnd(line) && lines[i + 1] && priceAtEnd(lines[i + 1])?.rest === '') i++;
      last = null;
      continue;
    }
    if (NOISE.test(line)) { last = null; continue; }

    if (STORNO.test(line)) {
      flush();
      const price = priceAtEnd(line);
      if (price) takeBack(Math.abs(price.cents), price.rest);
      else storno = true;
      continue;
    }

    const quantity = quantityIn(line);
    if (quantity) {
      let rest = without(line, quantity.m);
      const price = priceAtEnd(rest);
      if (price) rest = price.rest;
      rest = rest.replace(/^(?:EUR|€)$/i, '');
      const before = last;
      last = null;
      if (/\p{L}{2}/u.test(rest)) {
        flush();
        push(rest, price ? price.cents : quantity.expect, quantity);
        continue;
      }
      // Does the line belong to the item above? Not when the next line is a named price with this value.
      const next = lines[i + 1] && priceAtEnd(lines[i + 1]);
      const nextTakes = next && /\p{L}{2}/u.test(next.rest) && fits(quantity, next.cents) && !quantityIn(lines[i + 1]);
      if (before && !name && !nextTakes && fits(quantity, before.cents) && (!price || price.cents === before.cents)) {
        before.count = quantity.count;
        if (quantity.size) Object.assign(before, quantity.size);
        continue;
      }
      if (name && price) { push(name, price.cents, quantity); name = null; continue; }
      if (amount) flush();
      amount = { ...quantity, total: price ? price.cents : null, line };
      continue;
    }

    const price = priceAtEnd(line);
    if (price) {
      const label = price.rest.replace(/^(?:EUR|€)$/i, '');
      if (price.cents < 0 || DISCOUNT_WORDS.test(label)) {
        flush();
        if (storno) takeBack(Math.abs(price.cents), label);
        else discount(Math.abs(price.cents), label || 'Rabatt');
        last = null;
        continue;
      }
      if (storno) { takeBack(price.cents, label); continue; }
      if (label) {
        if (amount && name && !fits(amount, price.cents)) flush();
        const q = amount;
        if (name && items.length) warn('Line not read', name);
        name = amount = null;
        push(label, price.cents, q);
      } else if (name) {
        const q = amount;
        const n = name;
        name = amount = null;
        push(n, price.cents, q);
      } else if (amount) {
        amount.total = price.cents;
      } else {
        warn('A price without a name', line);
      }
      continue;
    }

    last = null;
    if (DISCOUNT_HINT.test(line)) continue;
    if (LOOKS_PRICED.test(line)) { flush(); warn('Line not read', line); continue; }
    if (!/\p{L}{2}/u.test(line)) { if (items.length && /\d/.test(line)) warn('Line not read', line); continue; }
    // quantity first, name second, the price already known from the quantity line
    if (amount && !name) {
      const q = amount;
      amount = null;
      push(line, q.total ?? q.expect, q);
      continue;
    }
    if (name) flush();
    name = line;
  }
  flush();
  return { items, warnings, extra };
}

// A discount (or returned deposit) on the whole receipt is shared by price, to the cent, so that the
// items add up to what was paid; deposit items keep their price.
function spread(items, off) {
  const onto = items.filter(x => x.cents > 0 && !isDeposit(x.name));
  const sum = onto.reduce((s, x) => s + x.cents, 0);
  const take = Math.min(off, sum);
  if (!(take > 0)) return;
  const shares = onto.map(x => ({ x, share: Math.floor(take * x.cents / sum), rest: (take * x.cents) % sum }));
  let left = take - shares.reduce((s, p) => s + p.share, 0);
  for (const p of [...shares].sort((a, b) => b.rest - a.rest)) if (left > 0) { p.share++; left--; }
  for (const p of shares) p.x.cents -= p.share;
}

function parseText(text, today) {
  const lines = text.replace(/[\u2212\u2013\u2014]/g, '-').replace(/\t/g, '  ').split(/\r\n?|\n/)
    .map(l => l.replace(/[\u00a0\u2000-\u200b\ufeff]/g, ' ').trim()).filter(Boolean)
    .slice(0, MAX_LINES).map(l => l.slice(0, 250));
  const end = findEnd(lines);
  const total = end < 0 ? null : totalAt(lines, end);
  const { items, warnings, extra } = readItems(lines, end < 0 ? lines.length : end);
  // warnings are only for lines that could not be used; what else is wrong shows in diff and total
  if (extra < 0) spread(items, -extra);
  if (items.length > MAX_ITEMS) warnings.push(`Only the first ${MAX_ITEMS} items are shown.`);
  // the store is looked for around the items first: own brands carry the shop's name
  const priced = lines.findIndex(l => priceAtEnd(l));
  const head = lines.slice(0, priced < 0 ? 15 : priced);
  const foot = end < 0 ? [] : lines.slice(end);
  const store = [...head, ...foot].map(storeIn).find(Boolean) || null;
  const shown = items.slice(0, MAX_ITEMS);
  return {
    kind: 'receipt', store, ...dateAndTime(lines, today), total, items: shown,
    diff: total === null ? null : total - shown.reduce((s, x) => s + x.cents, 0), warnings
  };
}

/* ---------- the reader's KN1 text ---------- */

const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const none = x => x === null || x === undefined;
const str = (x, max) => (typeof x === 'string' && x.length <= max ? x : bad());
const num = (x, min, max) => (typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : bad());

function kn1Size(q, u) {
  if (none(q)) return null;
  num(q, 0.001, 1e6);
  const raw = none(u) ? '' : str(u, 12), c = KN.unit(raw);
  if (!c) return { q: null, u: null, warning: raw ? `Unknown unit "${clean(raw)}"` : 'Unit not provided' };
  if (c === 'pc') return { q: r3(q), u: 'pc' };
  if (c === 'pack') return { q: r3(q), u: 'pack' };
  const base = c && !['pack', 'portion'].includes(c) ? KN.toBase(null, q, c) : null;
  return base ? { q: r3(base.q), u: base.u } : bad();
}

function parseKn1(json, today) {
  let data;
  try { data = JSON.parse(json); } catch { bad(); }
  if (!isObj(data) || !['receipt', 'haul'].includes(data.kind) || !Array.isArray(data.items) || data.items.length > MAX_ITEMS) bad();
  const haul = data.kind === 'haul';
  const cents = x => (none(x) ? null : Math.round(num(x, 0, 100000) * 100));
  const warnings = [], items = data.items.map(raw => {
    if (!isObj(raw)) bad();
    const name = clean(str(raw.name, 200)) || bad();
    const count = none(raw.count) ? 1 : num(raw.count, 1, 999);
    if (!Number.isInteger(count)) bad();
    const price = cents(raw.price);
    const size = kn1Size(raw.q, raw.u), row = item(name, count, size || sizeIn(name), haul ? null : price);
    if (size?.warning) { row.unitWarning = size.warning; warnings.push(`${name}: ${size.warning}`); }
    // the thing on the shopping list that the reader took it for, and what one would call it
    return { ...row, ...(!none(raw.want) && { want: clean(str(raw.want, 200)) }), ...(!none(raw.plain) && { plain: clean(str(raw.plain, 200)) }) };
  });
  const total = haul ? null : cents(data.total);
  const store = none(data.store) ? null : str(data.store, 100);
  const day = none(data.d) ? null : readDate(str(data.d, 30), today);
  const time = none(data.time) ? null : readTime(str(data.time, 30));
  return {
    // an unlisted shop name is kept, unless it has digits and so may be an address
    kind: data.kind, store: store === null ? null : storeIn(store) || (/\d/.test(store) ? null : clean(store).slice(0, 40) || null),
    d: day, time, total, items,
    diff: total === null || items.some(x => x.cents === null) ? null : total - items.reduce((s, x) => s + x.cents, 0),
    warnings
  };
}

function parse(text, { today } = {}) {
  const s = Array.isArray(text) ? text.join('\n') : text;
  if (typeof s !== 'string' || s.length > MAX_TEXT) bad();
  const start = s.replace(/^[\s\ufeff]+/, '');
  return /^KN1\s/.test(start) ? parseKn1(start.slice(4), today) : parseText(s, today);
}

/* ---------- id and proposal ---------- */

function hash(s, seed) {
  let h = seed;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h.toString(16).padStart(8, '0');
}

function rid(parsed) {
  if (!parsed || parsed.kind !== 'receipt' || !parsed.items.length) return null;
  const items = parsed.items.map(x => `${KN.markId(x.name)}|${x.count}|${x.cents}`).sort();
  const s = JSON.stringify([parsed.store, parsed.d, parsed.time, parsed.total, items]);
  return 'r:' + hash(s, 2166136261) + hash(s, 40389);
}

// "BIO MILCH 1L" is the milk on the list: all its words are there, and it ends with the same one
const words = s => KN.normName(s).replace(/\d+([.,]\d+)?\s*(kg|g|ml|cl|l|er|x|%)?(?=\s|$)/g, ' ').split(/[^\p{L}]+/u).filter(w => w.length > 2);
function like(printed, wanted) {
  const have = words(printed), w = words(wanted);
  return w.length > 0 && w.at(-1) === have.at(-1) && w.every(x => have.includes(x));
}

// Which lines of a receipt were already bought by hand (moved to Pantry before the receipt was there). One purchase answers
// one line. Result: per row the buy, or null. A row with `apart` was said to be bought a second time.
function handBuys(state, rows, d) {
  const used = new Set(), hand = Object.values(state.buys).filter(b => !b.rid && b.cents === null);
  const free = what => KN.boughtByHand(state, what, d).find(b => !used.has(b.id));
  // sure ones first, so that a guess never takes the purchase of a sure one
  const out = rows.map(r => {
    const b = r.apart || isDeposit(r.printed || r.name) ? null : free({ foodId: r.foodId, name: r.name });
    if (b) used.add(b.id);
    return b || null;
  });
  rows.forEach((r, n) => {
    if (out[n] || r.apart || isDeposit(r.printed || r.name)) return;
    for (const h of hand) {
      if (used.has(h.id) || !(like(r.printed || r.name, h.name) || like(r.name, h.name))) continue;
      const b = free({ foodId: h.foodId, name: h.name });
      if (b) { used.add(b.id); out[n] = b; return; }
    }
  });
  return out;
}

function propose(state, parsed) {
  const own = Object.prototype.hasOwnProperty;
  const byName = new Map(Object.values(state.foods).map(f => [KN.markId(f.name), f]));
  const generic = new Map(KN.genericFoods().map(f => [f.id, f]));
  const foodOf = id => (!id ? null : own.call(state.foods, id) ? state.foods[id] : generic.get(id) || null);
  const open = Object.values(state.shop).filter(i => !i.bought);
  const settled = new Set();
  // exact names go first, so that a guess never takes the item of a sure one
  const guess = it => (it.want ? i => KN.markId(i.name) === KN.markId(it.want) : i => like(it.name, i.name));
  const rows = parsed.items.map(it => {
    const key = KN.markId(it.name);
    const mark = state.marks && own.call(state.marks, key) ? state.marks[key] : null;
    const food = mark ? foodOf(mark.foodId) : byName.get(key) || null;
    // the size ("1 piece" is none): what this receipt prints, else a correction, else the pack of the scanned food, else what an earlier receipt said
    const packed = food?.pack ? KN.toBase(food, 1, 'pack') : null;
    const [one, sizeFrom] = it.q !== null && !(it.q === 1 && it.u === 'pc') ? [{ q: it.q, u: it.u }, 'receipt'] : mark?.one && (mark.sizeFrom === 'me' || !packed) ? [mark.one, mark.sizeFrom || 'receipt']
      : packed ? [packed, 'scan'] : [null, null];
    // without a size it is a count of pieces or packs: as remembered, else guessed from the name
    const told = mark && typeof mark.pack === 'boolean' && mark.unitFrom === 'me';
    const unit = told ? (mark.pack ? 'pack' : 'pc') : Depts.unit(mark?.as || it.name);
    const amount = one ? { q: r3(one.q * it.count), u: one.u } : { q: it.count, u: unit };
    const wanted = open.find(i => !settled.has(i.id) &&
      ((food && i.foodId === food.id) || KN.markId(i.name) === key || (mark?.as && KN.markId(i.name) === KN.markId(mark.as)) || (food && KN.markId(i.name) === KN.markId(food.name))));
    if (wanted) settled.add(wanted.id);
    return {
      ...it, name: mark?.as || it.name, printed: it.name, key, stock: !it.food && isKept(it.name) || (mark ? mark.stock : it.food), foodId: food ? food.id : null, food, amount, unitFrom: one ? null : told ? 'me' : 'guess', sizeFrom,
      loc: mark ? mark.loc : it.loc, itemId: wanted ? wanted.id : null, known: !!(mark || food)
    };
  });
  for (const r of rows) {
    const i = !r.itemId && !isDeposit(r.printed) && open.filter(x => !settled.has(x.id)).find(guess(r));
    if (!i) { if (!r.known && r.plain) r.name = r.plain; continue; }
    settled.add(i.id);
    r.itemId = i.id;
    // the pantry calls it what the list and the recipes call it, and the printed name is remembered for the next time
    if (!r.known) Object.assign(r, { name: i.name, food: foodOf(i.foodId), foodId: foodOf(i.foodId) ? i.foodId : null, listed: true });
  }
  return rows;
}

const Receipt = { linesFromItems, parse, isFood, isKept, isDeposit, guessLoc, rid, propose, like, handBuys };
if (typeof module !== 'undefined' && module.exports) module.exports = Receipt; else root.Receipt = Receipt;
})(typeof self !== 'undefined' ? self : this);
