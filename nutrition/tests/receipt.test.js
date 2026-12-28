process.env.TZ = 'Europe/Vienna';
const test = require('node:test');
const assert = require('node:assert/strict');
const KN = require('../core.js');
const Receipt = require('../receipt.js');

const today = '2026-12-24';
const parse = lines => Receipt.parse(Array.isArray(lines) ? lines.join('\n') : lines, { today });
const code = c => e => e instanceof KN.KNError && e.code === c;
const brief = r => r.items.map(i => [i.name, i.count, i.q, i.u, i.cents]);

// Every layout and every value is invented.
const FIXTURES = {
  taxLetterAfterPrice: {
    lines: [
      'BILLA AG', 'Beispielgasse 99', '0000 Musterort', 'UID ATU00000000', '',
      'CLEVER VOLLMILCH 1L     1,29 B',
      '  2 x 0,89',
      'BIO JOGHURT 500G        1,78 B',
      'BUTTER 250G             2,79 B',
      'AKTION                 -0,60 B',
      'BANANEN                 1,59 B',
      '0,532 kg x 2,99 EUR/kg',
      'PFAND EINWEG            0,25 A',
      'SUMME           EUR     7,10',
      'Bankomatzahlung         7,10',
      'Karte: XXXX XXXX XXXX 4321', 'jö Karte 2621000000000', 'jö Punkte 42',
      'A 20% 0,21 0,04 0,25', 'B 10% 6,23 0,62 6,85',
      'Datum: 23.12.2026  Zeit: 17:45', 'RKSV-Signatur _R1-AT0_aaaa_1,23'
    ],
    store: 'Billa', d: '2026-12-23', time: '17:45', total: 710,
    items: [['CLEVER VOLLMILCH 1L', 1, 1000, 'ml', 129], ['BIO JOGHURT 500G', 2, 500, 'g', 178], ['BUTTER 250G', 1, 250, 'g', 219],
      ['BANANEN', 1, 532, 'g', 159], ['PFAND EINWEG', 1, null, null, 25]]
  },
  quantityBeforeName: {
    lines: [
      'INTERSPAR', 'Filiale 0000', '02.03.26 08:12',
      '3 x 0,49', 'SEMMEL                  1,47',
      '0,200 kg x 9,90 EUR/kg', 'KAESE GOUDA             1,98',
      '2 Stk x 1,49', 'EIER 10ER               2,98',
      'WASCHMITTEL             4,99',
      'ZU ZAHLEN              11,42'
    ],
    store: 'Interspar', d: '2026-03-02', time: '08:12', total: 1142,
    items: [['SEMMEL', 3, null, null, 147], ['KAESE GOUDA', 1, 200, 'g', 198], ['EIER 10ER', 2, 10, 'pc', 298], ['WASCHMITTEL', 1, null, null, 499]]
  },
  nameAndPriceSeparate: {
    lines: [
      'HOFER KG', '2026-12-01 19:03:11',
      'Haferflocken 500 g', '0,95 A',
      'Mineralwasser 6x1,5L', '2,34 B',
      'Tomaten', '2 x 1,10', '2,20',
      'Zwiebeln', '3 x 0,30',
      'Summe', '6,39',
      'Gegeben Bar 10,00', 'Rückgeld 3,61', 'TSE-Signatur: abcdef'
    ],
    store: 'Hofer', d: '2026-12-01', time: '19:03', total: 639,
    items: [['Haferflocken 500 g', 1, 500, 'g', 95], ['Mineralwasser 6x1,5L', 1, 9000, 'ml', 234], ['Tomaten', 2, null, null, 220], ['Zwiebeln', 3, null, null, 90]]
  },
  appPdfColumns: {
    lines: [
      'Lidl Plus   Digitaler Kassenbon',
      'Artikel                      Menge      Preis EUR',
      'Vollkornbrot 750g                        2.49 A',
      'Paprika Mix                  2 x 1.99    3.98 A',
      '   Lidl Plus Rabatt                     -1.00',
      'TK Pizza Salami                          3.29 A',
      'Sofortstorno TK Pizza Salami            -3.29 A',
      'Tragetasche                              0.30 B',
      'Zwischensumme                            5.77',
      'Preisvorteil Gutschein                  -0.50',
      'zu zahlen                                5.27',
      'MwSt%  MwSt  Netto  Brutto', 'A 10 %  0,45  4,52  4,97', 'Datum 24.12.2026 10:00'
    ],
    store: 'Lidl', d: '2026-12-24', time: '10:00', total: 527,
    items: [['Vollkornbrot 750g', 1, 750, 'g', 228], ['Paprika Mix', 2, null, null, 272], ['Tragetasche', 1, null, null, 27]]
  },
  minusBehindAndThousands: {
    lines: [
      'EUROSPAR', 'Es bediente Sie Kassa 3',
      'S-BUDGET REIS 1KG          1,99 1',
      'RABATT 25%                 0,50- 1',
      '-25% Sticker',
      'PARTYPLATTE             1.234,50 2 *',
      'Leergut                    0,29-',
      'SUMME EUR               1.235,70',
      'Kartenzahlung 1.235,70'
    ],
    store: 'Eurospar', d: null, time: null, total: 123570,
    items: [['S-BUDGET REIS 1KG', 1, 1000, 'g', 149], ['PARTYPLATTE', 1, null, null, 123421]]
  },
  subtotalDiscountAfterSumme: {
    lines: [
      'BILLA PLUS', '2 x Skyr 450g            3,98', 'Äpfel                    € 2,00', 'MinusL Milch 1L          1,49',
      'SUMME                    7,47', 'jö Bonus Rabatt         -0,75', 'ZU ZAHLEN                6,72', '05.12.2026'
    ],
    store: 'Billa Plus', d: '2026-12-05', time: null, total: 672,
    items: [['Skyr 450g', 2, 450, 'g', 358], ['Äpfel', 1, null, null, 180], ['MinusL Milch 1L', 1, 1000, 'ml', 134]]
  }
};

for (const [label, f] of Object.entries(FIXTURES)) {
  test(`layout: ${label}`, () => {
    const r = parse(f.lines);
    assert.deepEqual(brief(r), f.items, JSON.stringify(r.warnings));
    assert.deepEqual([r.kind, r.store, r.d, r.time, r.total, r.diff], ['receipt', f.store, f.d, f.time, f.total, 0]);
    assert.equal(r.items.reduce((s, i) => s + i.cents, 0), r.total);
    assert.ok(r.items.every(i => Number.isInteger(i.cents) && i.cents >= 0));
    assert.ok(!r.warnings.some(w => /not read|without/i.test(w)), r.warnings.join(' / '));
    assert.doesNotMatch(JSON.stringify(r), /4321|2621000|XXXX|Beispielgasse|Musterort|ATU0|jö (Karte|Punkte)|Signatur/);
  });
}

test('an unreadable line shows as a warning or a difference, never silently', () => {
  for (const broken of ['BUTTER 250G     2,7? B', 'BUTTER 250G     279 B', 'BUTTER 250G', '2,79', '8%#! ,9']) {
    const r = parse(['SPAR', 'MILCH 1L   1,29', broken, 'BROT   2,00', 'SUMME 6,08']);
    assert.ok(r.diff !== 0 || r.warnings.length, broken);
    assert.ok(r.items.length >= 2, broken);
  }
  const r = parse(['SPAR', 'MILCH 1L   1,29', 'BUTTER 2,7?', 'SUMME 4,08']);
  assert.equal(r.diff, 279);
  assert.match(r.warnings.join(), /BUTTER/);
  assert.equal(parse(['SPAR', 'MILCH 1,29']).diff, null);
  assert.deepEqual([parse('hello').items, parse('hello').warnings], [[], []]);
});

test('impossible and future dates are unknown', () => {
  const d = s => parse(['MILCH 1,29', 'SUMME 1,29', s]).d;
  assert.deepEqual(['31.02.2026', '25.12.2026', '24.12.2026', '1.3.26', '2026-13-01', '2025-11-30', 'gültig bis 01.01.2026'].map(d),
    [null, null, '2026-12-24', '2026-03-01', null, '2025-11-30', null]);
});

test('pdf text items become lines with column gaps', () => {
  const t = (str, x, y, width) => ({ str, transform: [10, 0, 0, 10, x, y], width });
  const lines = Receipt.linesFromItems([t('1,29', 200, 700.4, 20), t('MILCH', 10, 700, 30), t('1L', 43, 700, 10), t('SUMME', 10, 680, 30), t('1,29', 200, 680, 20)]);
  assert.deepEqual(lines, ['MILCH 1L  1,29', 'SUMME  1,29']);
  assert.equal(Receipt.parse(lines.join('\n'), { today }).diff, 0);
});

const kn1 = o => Receipt.parse('KN1 ' + JSON.stringify({ kind: 'receipt', store: 'Spar', d: '2026-12-20', time: '12:00', total: 2.98, items: [], ...o }), { today });

test('KN1 from the reader', () => {
  const r = kn1({ items: [{ name: 'Milch', count: 2, q: 1, u: 'l', price: 2.98 }] });
  assert.deepEqual(brief(r), [['Milch', 2, 1000, 'ml', 298]]);
  assert.deepEqual([r.total, r.diff, r.items[0].loc, r.items[0].food], [298, 0, 'fridge', true]);
  const haul = kn1({ kind: 'haul', total: null, items: [{ name: 'Banane', count: 4 }] });
  assert.deepEqual([haul.kind, haul.total, haul.diff, haul.items[0].cents, Receipt.rid(haul)], ['haul', null, null, null, null]);
});

test('broken or hostile KN1 is rejected or stays plain text', () => {
  for (const text of ['KN1 {', 'KN1 []', 'KN1 null', 'KN1 {"kind":"x","items":[]}', 'KN1 {"kind":"receipt","items":{}}']) {
    assert.throws(() => Receipt.parse(text, { today }), code('bad_input'), text);
  }
  const rows = [{ name: 5 }, { name: 'a', count: -1 }, { name: 'a', count: 1.5 }, { name: 'a', price: -1 }, { name: 'a', price: '1' },
    { name: 'a', q: 'NaN', u: 'g' }, { name: 'a', q: -3, u: 'g' }, { name: 'x'.repeat(500) }, null];
  for (const row of rows) assert.throws(() => kn1({ items: [row] }), code('bad_input'), JSON.stringify(row));
  assert.throws(() => kn1({ items: Array(201).fill({ name: 'a' }) }), code('bad_input'));
  assert.throws(() => Receipt.parse('KN1 {"kind":"receipt","total":1e999,"items":[]}', { today }), code('bad_input'));
  const r = Receipt.parse('KN1 {"kind":"receipt","__proto__":{"a":1},"d":"2099-01-01","store":"Weg 3","items":[{"name":"<img src=x onerror=1>","__proto__":{"food":false}},{"name":"Visa 4111 1111 1111 1111"}]}', { today });
  assert.deepEqual([r.items[0].name, r.items[1].name, r.d, r.store, {}.a], ['<img src=x onerror=1>', 'Visa', null, null, undefined]);
});

test('unknown reader units stay reviewable instead of rejecting the whole receipt', () => {
  const r = kn1({ items: [{ name: 'Milch', count: 1, q: 1, u: 'carton', price: 1.29 }] });
  assert.deepEqual([r.items[0].q, r.items[0].u, r.items[0].unitWarning], [null, null, 'Unknown unit "carton"']);
  assert.match(r.warnings.join(), /Milch: Unknown unit "carton"/);
  assert.equal(Receipt.parse('KN1 ' + JSON.stringify({ kind: 'receipt', items: [{ name: 'Milch', q: 1, u: 'pack', price: 1.29 }] }), { today }).items[0].u, 'pack');
});

test('food or not, and where it goes', () => {
  assert.deepEqual(['Sackerl', 'Einwegpfand', 'Gutschein', 'Blumenkohl', 'Milch'].map(Receipt.isFood), [false, false, false, true, true]);
  // kitchen towels are kept in the pantry, bags and fees are only paid for
  assert.deepEqual(['Küchenrolle', 'Spülmittel', 'Milch', 'Sackerl', 'Einwegpfand', 'Liefergebühr'].map(Receipt.isKept), [true, true, true, false, false, false]);
  // a household word inside a food name does not count, at either end of the compound
  for (const n of ['Sonnenblumenbrot', 'SONNENBLUMENÖL 1L', 'Sonnenblumenkerne', 'Blumenhonig', 'Eierschwammerl', 'Serviettenknödel', 'Bauernpfandl', 'Katzenzungen']) assert.ok(Receipt.isFood(n), n);
  for (const n of ['Blumenstrauß', 'Schnittblumen Mix', 'Sonnenblumen', 'Milch PfandFl.1', 'Putzschwamm', 'Servietten 3lg', 'Hundefutter']) assert.ok(!Receipt.isFood(n), n);
  assert.deepEqual(['Milch PfandFl.1', 'Bauernpfandl'].map(Receipt.isDeposit), [true, false]);
  assert.deepEqual(['TK Spinat', 'Joghurt', 'Eiernudeln', 'H-Milch', 'Mehl'].map(Receipt.guessLoc), ['freezer', 'fridge', 'pantry', 'pantry', 'pantry']);
});

const empty = () => ({ v: 1, rev: 0, foods: {}, diary: {}, lots: {}, moves: {}, recipes: {}, shop: {}, buys: {}, profile: {}, hints: {}, tomb: {}, done: [] });
let serial = 0;
const step = (box, t, fields) => { const r = KN.apply(box.s, { id: `op${++serial}`, t, ...fields }, new Date(2026, 11, 24, 12).getTime() + serial); box.s = r.state; return r.result; };
const rowsOf = (state, parsed) => Receipt.propose(state, parsed).map(p => ({ ...p, q: p.amount.q, u: p.amount.u }));
const add = (box, parsed) => step(box, 'receipt.add', { rid: Receipt.rid(parsed), kind: parsed.kind, store: parsed.store, d: parsed.d, rows: rowsOf(box.s, parsed) });

test('a receipt fills pantry and spending once; scanning later brings values along', () => {
  const b = { s: empty() };
  const first = parse(['SPAR', 'HAFERFL. 500G  0,95', 'SACKERL 0,30', 'SUMME 1,25', '01.12.2026 10:00']);
  step(b, 'shop.add', { items: [{ name: 'Haferfl. 500g' }] });
  const rows = Receipt.propose(b.s, first);
  assert.deepEqual([rows[0].stock, rows[1].stock, rows[0].amount, rows[0].known], [true, false, { q: 500, u: 'g' }, false]);
  assert.ok(rows[0].itemId);
  const out = add(b, first);
  assert.deepEqual([out.buys.length, out.lots.length], [2, 1]);
  assert.equal(b.s.shop[rows[0].itemId].bought, true);
  assert.throws(() => add(b, parse(['SPAR', 'HAFERFL. 500G  0,95', 'SACKERL 0,30', 'SUMME 1,25', '01.12.2026 10:00'])), code('repeat'));

  add(b, parse(['SPAR', 'HAFERFL. 500G  0,95', 'SACKERL 0,30', 'SUMME 1,25', '08.12.2026 10:00']));
  const [std, ...more] = KN.standards(b.s);
  assert.deepEqual([std.name, std.times, std.last, more.length], ['HAFERFL. 500G', 2, '2026-12-08', 0]);

  const food = step(b, 'food.save', { food: { name: 'Haferflocken', per: 'g', n: { kcal: 370 }, pack: { q: 500, u: 'g' } } }).id;
  assert.equal(KN.standardFor(b.s, b.s.foods[food])[0].name, 'HAFERFL. 500G');
  step(b, 'mark.link', { name: std.name, foodId: food });
  assert.ok(KN.stock(b.s, today).every(s => s.food?.n.kcal === 370));
  assert.ok(Object.values(b.s.buys).filter(x => /HAFER/.test(x.name)).every(x => x.foodId === food));
  assert.equal(KN.standards(b.s)[0].foodId, food);
  const next = Receipt.propose(b.s, parse(['SPAR', 'HAFERFL. 500G  0,95', 'SUMME 0,95']))[0];
  assert.deepEqual([next.foodId, next.known, next.food.n.kcal], [food, true, 370]);
});

test('a haul adds stock without spending', () => {
  const b = { s: empty() };
  add(b, { ...kn1({ kind: 'haul', total: null, items: [{ name: 'Banane', count: 4 }] }), d: null });
  assert.deepEqual([Object.keys(b.s.buys).length, KN.stock(b.s, today)[0].q, KN.standards(b.s).length], [0, 4, 0]);
});

test('a name corrected in the review is recognised on the next receipt',()=>{
  let s={v:1,rev:0,foods:{},diary:{},lots:{},moves:{},recipes:{},shop:{},buys:{},profile:{},hints:{},tomb:{},marks:{},done:[]};
  const item={name:'MILF.HALTB.MI',count:1,q:null,u:null,cents:119,food:true,loc:'fridge'},op=o=>{s=KN.apply(s,o,Date.UTC(2026,11,24)).state};
  op({t:'receipt.add',id:'r1',rid:null,kind:'receipt',store:'Hofer',d:'2026-12-24',rows:[{name:'Milk',printed:item.name,cents:119,count:1,stock:true,loc:'fridge'}]});
  assert.equal(Receipt.propose(s,{items:[item]})[0].name,'Milk');
  op({t:'food.save',id:'f1',food:{id:'me:1',name:'Whole milk',per:'ml',n:{kcal:64}}});op({t:'mark.link',id:'l1',name:'Milk',foodId:'me:1'});
  const [r]=Receipt.propose(s,{items:[item]});assert.deepEqual([r.name,r.printed,r.foodId],['Milk',item.name,'me:1']);
});

test('piece or pack: guessed from the name, corrected once, replaced by a scan, and learned for the next purchase', () => {
  const b = { s: empty() };
  const bill = (day, ...lines) => parse(['HOFER', ...lines, `${day}.12.2026 10:00`]);
  const buy = (day, ...lines) => add(b, bill(day, ...lines));
  const next = (...lines) => Receipt.propose(b.s, bill(20, ...lines));
  const [speck, gurke] = next('SPECK 2,49', 'GURKE 0,79');
  assert.deepEqual([speck.amount, speck.unitFrom, gurke.amount], [{ q: 1, u: 'pack' }, 'guess', { q: 1, u: 'pc' }]);
  buy('01', 'SPECK 2,49', 'GURKE 0,79', 'KAESE 3,00');
  const lot = n => Object.values(b.s.lots).filter(l => l.name === n).pop();
  assert.deepEqual([lot('SPECK').unit, lot('SPECK').pack, lot('SPECK').unitFrom, KN.product(b.s, 'Speck').names], ['pc', true, 'guess', [{ name: 'SPECK', shops: ['Hofer'] }]]);

  // a correction reaches the stock, wins over the guess and is known next time
  step(b, 'unit.set', { lotId: lot('GURKE').id, pack: true, one: null });
  assert.deepEqual([next('GURKE 0,79')[0].amount, next('GURKE 0,79')[0].unitFrom], [{ q: 1, u: 'pack' }, 'me']);
  step(b, 'unit.set', { lotId: lot('KAESE').id, pack: true, one: { q: 0.2, u: 'kg' } });
  assert.deepEqual([lot('KAESE').unit, KN.lotQty(b.s, lot('KAESE').id), KN.product(b.s, 'kaese').size], ['g', 200, { q: 200, u: 'g', from: 'me' }]);
  assert.deepEqual(next('2 x 3,00', 'KAESE 6,00')[0].amount, { q: 400, u: 'g' });

  // one purchase is enough to ask on a scan; its pack size counts from then on, also after it was corrected
  const id = step(b, 'food.save', { food: { name: 'Speck geschnitten', code: '4061459990065', src: { p: 'off', id: 'x', at: 1, url: '' }, per: 'g', n: { kcal: 205 }, pack: { q: 120, u: 'g' } } }).id;
  assert.equal(KN.standardFor(b.s, b.s.foods[id])[0].name, 'SPECK');
  step(b, 'mark.link', { name: 'SPECK', foodId: id });
  assert.deepEqual([lot('SPECK').unit, KN.lotQty(b.s, lot('SPECK').id)], ['g', 120]);
  assert.deepEqual([next('SPECK 2,49')[0].amount, next('SPECK 2,49')[0].sizeFrom], [{ q: 120, u: 'g' }, 'scan']);
  buy('08', 'SPECK 2,49');
  step(b, 'food.save', { food: { ...b.s.foods[id], pack: { q: 150, u: 'g' } } });
  assert.deepEqual(next('SPECK 2,49')[0].amount, { q: 150, u: 'g' });
  assert.deepEqual([KN.product(b.s, 'SPECK').code, KN.product(b.s, 'SPECK').size.from], ['4061459990065', 'scan']);
  const other = KN.mergeData(empty(), JSON.parse(JSON.stringify(KN.exportData(b.s, 1)))).state;
  assert.deepEqual(other.marks, b.s.marks);
});

test('a receipt finds what is on the shopping list, by the reader\'s word or by the last word', () => {
  const b = { s: empty() };
  step(b, 'shop.add', { items: [{ name: 'Chicken breast', q: 300, u: 'g' }, { name: 'Milch' }, { name: 'Butter' }, { name: 'Spinach', q: 500, u: 'g' }] });
  const id = n => Object.values(b.s.shop).find(i => i.name === n).id, bill = parse('KN1 ' + JSON.stringify({ kind: 'receipt', store: 'Hofer', d: '2026-12-24', total: 9, items: [
    { name: 'HUEHNERFILET 250G', count: 1, q: 250, u: 'g', price: 4, want: 'Chicken breast' }, { name: 'BIO MILCH 1L', count: 1, price: 1.5 },
    { name: 'BUTTERKEKSE', count: 1, price: 1.5 }, { name: 'TK SPINAT 400G', count: 1, q: 400, u: 'g', price: 2, want: 'Spinach' }] }));
  step(b, 'shop.check', { itemId: id('Chicken breast'), checked: true });
  const rows = Receipt.propose(b.s, bill);
  assert.deepEqual(rows.map(r => [r.name, r.itemId]), [['Chicken breast', id('Chicken breast')], ['Milch', id('Milch')], ['BUTTERKEKSE', null], ['Spinach', id('Spinach')]]);
  add(b, bill);
  const now = n => b.s.shop[id(n)];
  // ticked in the shop: done, although the pack was smaller; not ticked: the rest stays
  assert.deepEqual([now('Chicken breast').bought, now('Milch').bought, now('Butter').bought, now('Spinach').bought, now('Spinach').q], [true, true, false, false, 100]);
  assert.ok(KN.stock(b.s, today).some(s => s.lot.name === 'Chicken breast'));
  // the printed name is known from now on, without the reader's word
  step(b, 'shop.add', { items: [{ name: 'Chicken breast' }] });
  const next = Receipt.propose(b.s, parse(['SPAR', 'HUEHNERFILET 250G  4,00', 'SUMME 4,00']))[0];
  assert.deepEqual([next.name, !!next.itemId], ['Chicken breast', true]);
});

test('a receipt after "Move to Pantry" joins the purchase made by hand: no second stock, only the price', () => {
  let state = KN.apply({ v: 1, rev: 0, profile: {}, foods: {}, diary: {}, lots: {}, moves: {}, recipes: {}, shop: {}, buys: {}, hints: {}, tomb: {}, marks: {}, done: [] }, { id: 'a', t: 'shop.add', items: [{ name: 'Milch', q: 1, u: 'l' }] }, 1).state;
  const itemId = Object.keys(state.shop)[0];
  state = KN.apply(state, { id: 'b', t: 'shop.buy', itemId, q: 1, u: 'l', d: today, stock: { loc: 'fridge' } }, 2).state;
  const [buy] = Object.values(state.buys), lots = Object.keys(state.lots).length;
  const rows = [{ name: 'BIO MILCH 1L', printed: 'BIO MILCH 1L', foodId: null }, { name: 'BIO MILCH 1L', printed: 'BIO MILCH 1L', foodId: null }, { name: 'PFAND', printed: 'PFAND' }];
  assert.deepEqual(Receipt.handBuys(state, rows, today).map(b => b && b.id), [buy.id, null, null], 'one purchase answers one line');
  assert.equal(Receipt.handBuys(state, [{ ...rows[0], apart: true }], today)[0], null, 'bought again stays a second purchase');
  assert.equal(Receipt.handBuys(state, [rows[0]], '2027-01-05')[0], null, 'a later week is another purchase');
  const op = { id: 'c', t: 'receipt.add', rid: 'r:x', kind: 'receipt', store: 'Billa', d: today, rows: [{ name: 'BIO MILCH 1L', printed: 'BIO MILCH 1L', cents: 129, count: 1, q: 1000, u: 'ml', stock: true, loc: 'fridge', foodId: null, itemId: null, buyId: buy.id }] };
  const next = KN.apply(state, op, 3).state;
  assert.equal(Object.keys(next.lots).length, lots);
  assert.equal(Object.keys(next.buys).length, 1);
  assert.deepEqual([next.buys[buy.id].cents, next.buys[buy.id].store, next.buys[buy.id].rid], [129, 'Billa', 'r:x']);
  assert.equal(KN.hasReceipt(next, 'r:x'), true);
  assert.equal(Receipt.handBuys(next, [rows[0]], today)[0], null, 'a purchase with a receipt is not offered again');
});

test('receipt history distinguishes repeat visits and price-only edits preserve stock quantities', () => {
  const b = { s: empty() }, bill = parse(['HOFER', 'MILCH 1L 1,29', 'SUMME 1,29', '24.12.2026 10:00']);
  const addReceipt = (id, again = false) => step(b, 'receipt.add', {
    rid: Receipt.rid(bill), kind: 'receipt', store: bill.store, d: bill.d, total: bill.total, time: bill.time, source: 'pdf',
    ...(again && { again: true }), rows: rowsOf(b.s, bill)
  });
  const first = addReceipt('first'), firstBuy = b.s.buys[first.buys[0]];
  const firstLot = b.s.lots[firstBuy.lotId];
  assert.deepEqual([first.receiptId, firstBuy.source, firstBuy.receiptTotal, firstBuy.lotId != null], [Receipt.rid(bill), 'pdf', 129, true]);
  assert.throws(() => addReceipt('duplicate'), code('repeat'));
  const second = addReceipt('second', true);
  assert.notEqual(second.receiptId, first.receiptId);

  step(b, 'buy.edit', { buyId: firstBuy.id, cents: 99 });
  assert.deepEqual([b.s.buys[firstBuy.id].q, b.s.buys[firstBuy.id].cents, KN.lotQty(b.s, firstLot.id)], [1000, 99, 1000]);
});

test('correcting receipt quantity changes only remaining attributed stock; reversal is durable and idempotent', () => {
  const b = { s: empty() }, bill = parse(['HOFER', 'MILCH 1L 1,29', 'SUMME 1,29', '24.12.2026 10:00']);
  const imported = step(b, 'receipt.add', {
    rid: Receipt.rid(bill), kind: 'receipt', store: bill.store, d: bill.d, total: bill.total, rows: rowsOf(b.s, bill)
  });
  const buy = b.s.buys[imported.buys[0]], lot = b.s.lots[buy.lotId];
  step(b, 'diary.add', { d: today, meal: 'lunch', lotId: lot.id, q: 200, u: 'ml' });
  step(b, 'buy.correct', { buyId: buy.id, q: 900, u: 'ml', cents: 129 });
  assert.equal(KN.lotQty(b.s, lot.id), 700);
  const priorMoves = Object.keys(b.s.moves).length;
  step(b, 'receipt.reverse', { receiptId: imported.receiptId });
  assert.deepEqual([KN.lotQty(b.s, lot.id), b.s.buys[buy.id].reversed, KN.week(b.s, '2026-12-21').spentCents], [0, true, 0]);
  const afterMoves = Object.keys(b.s.moves).length;
  step(b, 'receipt.reverse', { receiptId: imported.receiptId });
  assert.equal(Object.keys(b.s.moves).length, afterMoves, 'a second reversal makes no stock movement');
  assert.ok(afterMoves > priorMoves);
});

test('receipt quantity correction updates the linked pantry lot and shopping-list remainder', () => {
  const b = { s: empty() }, bill = parse(['HOFER', 'MILCH 1L 1,29', 'SUMME 1,29', '24.12.2026 10:00']);
  const itemId = step(b, 'shop.add', { items: [{ name: 'Milch', q: 1500, u: 'ml' }] }).ids[0];
  const imported = step(b, 'receipt.add', {
    rid: Receipt.rid(bill), kind: 'receipt', store: bill.store, d: bill.d, rows: rowsOf(b.s, bill)
  });
  const buy = b.s.buys[imported.buys[0]];
  assert.deepEqual([buy.itemId, b.s.shop[itemId].q], [itemId, 500]);
  step(b, 'buy.correct', { buyId: buy.id, q: 500, u: 'ml', cents: 129 });
  assert.deepEqual([KN.lotQty(b.s, buy.lotId), b.s.shop[itemId].q, b.s.shop[itemId].bought], [500, 1000, false]);
});

test('unknown prices are counted separately and spending-only removal keeps the purchase recoverable', () => {
  const b = { s: empty() }, bill = { ...kn1({ total: 1.29, items: [{ name: 'Milch', q: 1, u: 'l' }] }), d: today };
  const imported = step(b, 'receipt.add', {
    rid: Receipt.rid(bill), kind: 'receipt', store: bill.store, d: bill.d, rows: rowsOf(b.s, bill)
  });
  const buy = b.s.buys[imported.buys[0]];
  assert.deepEqual([KN.week(b.s, '2026-12-21').spentCents, KN.week(b.s, '2026-12-21').buysWithoutPrice], [0, 1]);
  step(b, 'buy.del', { buyId: buy.id });
  assert.deepEqual([b.s.buys[buy.id].excluded, KN.hasReceipt(b.s, Receipt.rid(bill)), KN.week(b.s, '2026-12-21').buysWithoutPrice], [true, true, 0]);
  step(b, 'buy.restore', { buyId: buy.id });
  assert.deepEqual([b.s.buys[buy.id].excluded, KN.week(b.s, '2026-12-21').buysWithoutPrice], [false, 1]);
  step(b, 'receipt.reverse', { receiptId: imported.receiptId });
  assert.throws(() => step(b, 'buy.restore', { buyId: buy.id }), code('bad_input'));
});
