process.env.TZ = 'Europe/Vienna';
const test = require('node:test');
const assert = require('node:assert/strict');
const KN = require('../core.js');
const Sync = require('../sync.js');

const NOW = new Date(2026, 2, 10, 12).getTime();
const TODAY = '2026-03-10';
const empty = () => ({ v: 1, rev: 0, foods: {}, diary: {}, lots: {}, moves: {}, recipes: {}, shop: {}, buys: {}, profile: {}, hints: {}, tomb: {}, done: [] });
const N = o => ({ kcal: null, fat: null, sat: null, carb: null, sugar: null, fibre: null, protein: null, salt: null, ...o });

let serial = 0;
const run = (state, t, fields, now = NOW + serial) => KN.apply(state, { id: `op${++serial}`, t, ...fields }, now);
const step = (box, t, fields, now) => { const r = run(box.s, t, fields, now); box.s = r.state; return r.result; };
const box = () => ({ s: empty() });
const code = c => e => e instanceof KN.KNError && e.code === c;
const addFood = (b, fields) => step(b, 'food.save', { food: { name: 'Food', per: 'g', n: N(), ...fields } }).id;
const addLot = (b, foodId, q, u = 'g', date) => step(b, 'lot.add', { foodId, q, u, loc: 'pantry', date }).id;
const eat = (b, fields) => step(b, 'diary.add', { d: TODAY, meal: 'lunch', u: 'g', ...fields }).id;

test('150 g of 12/20/5 per 100 g; unknown stays null', () => {
  const food = { per: 'g', n: N({ protein: 12, carb: 20, fat: 5 }) };
  const n = KN.nutrients(food, 150, 'g');
  assert.deepEqual([n.protein, n.carb, n.fat], [18, 30, 7.5]);
  assert.equal(n.kcal, null);
  assert.equal(KN.nutrients(food, 150, 'ml').protein, null);
});

test('sumN counts known values only', () => {
  const s = KN.sumN([N({ protein: 3 }), N()]);
  assert.deepEqual(s.protein, { v: 3, known: 1, total: 2 });
  assert.deepEqual(s.kcal, { v: null, known: 0, total: 2 });
  assert.equal(KN.sumN([N({ fat: 0 })]).fat.v, 0);
});

test('numbers, quantities and German units', () => {
  assert.equal(KN.parseNum('1,5'), 1.5);
  assert.equal(KN.parseNum('1/2'), 0.5);
  assert.equal(KN.parseNum('1/0'), null);
  assert.equal(KN.parseNum('abc'), null);
  assert.equal(KN.parseNum('1.000,5'), null);
  assert.equal(KN.fmt(1.5), '1.5');
  assert.equal(KN.fmt(2.0000001), '2');
  assert.deepEqual(KN.parseQty('6 x 1,5 l'), { q: 9000, u: 'ml' });
  assert.deepEqual(KN.parseQty('250ml'), { q: 250, u: 'ml' });
  assert.deepEqual(KN.parseQty('500 g ℮'), { q: 500, u: 'g' });
  assert.deepEqual(KN.parseQty('10 Stk'), { q: 10, u: 'pc' });
  assert.equal(KN.parseQty('a lot'), null);
  assert.deepEqual(KN.toBase(null, 2, 'EL'), { q: 30, u: 'ml' });
  assert.deepEqual(KN.toBase({ pack: { q: 6, u: 'pc' }, piece: { q: 60, u: 'g' } }, 1, 'pack'), { q: 360, u: 'g' });
  assert.equal(KN.toBase({}, 1, 'pc'), null);
});

test('editing a food later leaves old diary entries alone', () => {
  const b = box();
  const f = addFood(b, { n: N({ protein: 10 }) });
  const e = eat(b, { foodId: f, q: 100 });
  step(b, 'food.save', { food: { ...b.s.foods[f], n: N({ protein: 99 }) } });
  assert.equal(b.s.diary[e].n.protein, 10);
  step(b, 'diary.edit', { entryId: e, q: 200 });
  assert.equal(b.s.diary[e].n.protein, 20);
});

test('empty day is not logged; generic food is copied on first use; quick entry', () => {
  const b = box();
  assert.equal(KN.day(b.s, TODAY).logged, false);
  eat(b, { foodId: 'usda:09040', q: 100 });
  assert.equal(b.s.foods['usda:09040'].name, 'Banana');
  step(b, 'diary.add', { d: TODAY, meal: 'snack', name: 'Cake', n: { kcal: 300 } });
  const d = KN.day(b.s, TODAY);
  assert.equal(d.logged, true);
  assert.deepEqual(d.sum.protein, { v: 1.09, known: 1, total: 2 });
});

test('apply never mutates, and the same op id twice changes nothing', () => {
  const s = empty();
  const frozen = JSON.stringify(s);
  const op = { id: 'x', t: 'food.save', food: { name: 'A', n: N() } };
  const once = KN.apply(s, op, NOW);
  assert.equal(JSON.stringify(s), frozen);
  const twice = KN.apply(once.state, op, NOW + 1);
  assert.equal(twice.state, once.state);
  assert.deepEqual(twice.result, { repeat: true });
  assert.throws(() => run(s, 'nope', {}), code('bad_input'));
});

test('floating point leaves no crumbs, last portion cannot be eaten twice', () => {
  const b = box();
  const f = addFood(b);
  const lot = addLot(b, f, 0.3);
  eat(b, { foodId: f, lotId: lot, q: 0.1 });
  eat(b, { foodId: f, lotId: lot, q: 0.2 });
  assert.equal(KN.lotQty(b.s, lot), 0);
  assert.throws(() => eat(b, { foodId: f, lotId: lot, q: 0.1 }), code('not_enough'));
  const two = addLot(b, f, 0.1);
  step(b, 'lot.set', { lotId: two, q: 0.3 });
  eat(b, { foodId: f, lotId: two, q: 0.3 });
  assert.equal(KN.stock(b.s, TODAY).length, 0);
  assert.throws(() => step(b, 'food.fav', { foodId: 'nope', fav: true }), code('missing'));
});

test('first expiring first; passed use-by is never picked', () => {
  const b = box();
  const f = addFood(b);
  const later = addLot(b, f, 100, 'g', { kind: 'best_before', d: '2026-04-01' });
  const soon = addLot(b, f, 100, 'g', { kind: 'use_by', d: '2026-03-12' });
  const gone = addLot(b, f, 100, 'g', { kind: 'use_by', d: '2026-03-09' });
  const old = addLot(b, f, 50, 'g', { kind: 'best_before', d: '2026-03-01' });
  assert.deepEqual(KN.stock(b.s, TODAY).map(s => s.state), ['check', 'blocked', 'soon', 'ok']);
  assert.deepEqual(KN.pickLots(b.s, f, 170, 'g', TODAY), [{ lotId: old, q: 50, u: 'g' }, { lotId: soon, q: 100, u: 'g' }, { lotId: later, q: 20, u: 'g' }]);
  assert.equal(KN.available(b.s, { foodId: f }, TODAY).q, 250);
  assert.throws(() => eat(b, { foodId: f, lotId: gone, q: 1 }), code('expired'));
  assert.throws(() => step(b, 'food.del', { foodId: f }), code('in_use'));
});

const cookSetup = () => {
  const b = box();
  const a = addFood(b, { name: 'A', n: N({ protein: 10 }) });
  const c = addFood(b, { name: 'C', n: N({ protein: 5 }) });
  const la = addLot(b, a, 1000), lc = addLot(b, c, 1000);
  const r = step(b, 'recipe.save', { recipe: { name: 'Stew', serves: 2, ing: [{ n: 'A', q: 300, u: 'g', foodId: a }] } }).id;
  return { b, a, c, la, lc, r };
};

test('recipe scales 2 to 4 servings while 3 portions are really cooked', () => {
  const { b, a, la, r } = cookSetup();
  const scaled = KN.scale(b.s.recipes[r], 4);
  assert.equal(scaled.ing[0].q, 600);
  assert.equal(b.s.recipes[r].ing[0].q, 300);
  const { id } = step(b, 'recipe.cook', { recipeId: r, portions: 3, uses: [{ name: 'A', foodId: a, lotId: la, q: 600, u: 'g' }], loc: 'fridge' });
  assert.equal(KN.lotQty(b.s, id), 3);
  assert.equal(b.s.lots[id].n.protein, 20);
  assert.equal(KN.lotQty(b.s, la), 400);
});

test('batch 600 g at 10 plus 400 g at 5, 4 portions, then eating, editing, deleting', () => {
  const { b, a, c, la, lc, r } = cookSetup();
  const res = step(b, 'recipe.cook', {
    recipeId: r, portions: 4, loc: 'fridge', eat: { portions: 1, d: TODAY, meal: 'dinner', slot: TODAY + '.dinner' },
    uses: [{ name: 'A', foodId: a, lotId: la, q: 600, u: 'g' }, { name: 'C', foodId: c, lotId: lc, q: 0.4, u: 'kg' }]
  });
  assert.equal(b.s.lots[res.id].n.protein, 20);
  assert.equal(b.s.lots[res.id].n.kcal, null);
  assert.equal(KN.lotQty(b.s, res.id), 3);
  assert.equal(b.s.diary[res.entryId].n.protein, 20);
  assert.equal(b.s.diary[res.entryId].slot, TODAY + '.dinner', 'the planned meal counts as eaten');
  assert.equal(KN.lotQty(b.s, lc), 600);

  const e = eat(b, { lotId: res.id, q: 1, u: 'portion' });
  assert.equal(KN.lotQty(b.s, la), 400, 'eating a portion leaves ingredients alone');
  step(b, 'diary.edit', { entryId: e, q: 2 });
  assert.equal(KN.lotQty(b.s, res.id), 1);
  assert.throws(() => step(b, 'diary.edit', { entryId: e, q: 4 }), code('not_enough'));
  step(b, 'diary.edit', { entryId: e, q: 0.5 });
  assert.equal(KN.lotQty(b.s, res.id), 2.5);
  step(b, 'diary.del', { entryId: e });
  assert.equal(KN.lotQty(b.s, res.id), 3);
  assert.equal(KN.week(b.s, KN.monday(TODAY)).cooked, 1);
});

test('an ingredient without a value makes the batch nutrient unknown, with partial kept', () => {
  const { b, a, la, r } = cookSetup();
  const { id } = step(b, 'recipe.cook', { recipeId: r, portions: 2, uses: [{ name: 'A', foodId: a, lotId: la, q: 200, u: 'g' }, { name: 'salt', q: null, u: null }] });
  assert.equal(b.s.lots[id].n.protein, null);
  assert.deepEqual(b.s.lots[id].partial.protein, { v: 10, known: 1, total: 2 });
});

test('750 g needed with 250 g in stock is 500 g short; checking moves no stock; partial purchase', () => {
  const b = box();
  const f = addFood(b, { name: 'Rice' });
  addLot(b, f, 250);
  const recipe = { name: 'R', serves: 1, ing: [{ n: 'rice', q: 750, u: 'g', foodId: null }] };
  const [row] = KN.missing(b.s, recipe, 1, TODAY);
  assert.deepEqual(row.short, { q: 500, u: 'g' });
  assert.equal(row.status, 'part');
  assert.equal(KN.missing(b.s, { serves: 1, ing: [{ n: 'Rice', q: 1, u: 'pc' }] }, 1, TODAY)[0].status, 'unknown');

  const [item] = step(b, 'shop.add', { items: [{ name: 'Rice', foodId: f, q: 500, u: 'g', aisle: 'Dry' }] }).ids;
  assert.deepEqual(step(b, 'shop.add', { items: [{ name: 'rice', q: 0.5, u: 'kg' }] }).ids, [item]);
  assert.equal(b.s.shop[item].q, 1000);
  assert.equal(KN.shopText(b.s), 'Dry\n- Rice 1000 g');
  const moves = Object.keys(b.s.moves).length;
  step(b, 'shop.check', { itemId: item, checked: true });
  assert.equal(Object.keys(b.s.moves).length, moves);

  step(b, 'shop.buy', { itemId: item, q: 400, u: 'g', cents: 129, d: TODAY, stock: { loc: 'pantry' } });
  assert.deepEqual([b.s.shop[item].q, b.s.shop[item].bought, b.s.shop[item].checked], [600, false, false]);
  assert.equal(KN.available(b.s, { foodId: f }, TODAY).q, 650);
  step(b, 'shop.buy', { itemId: item, q: 1, u: 'kg', d: TODAY });
  assert.equal(b.s.shop[item].bought, true);
  const w = KN.week(b.s, KN.monday(TODAY));
  assert.deepEqual([w.spentCents, w.buysWithoutPrice], [129, 1]);
  assert.throws(() => step(b, 'shop.buy', { name: 'x', q: 1, u: 'pc', cents: 1.5, d: TODAY }), code('bad_input'));
  step(b, 'shop.clear', {});
  assert.equal(b.s.shop[item], undefined);
  assert.ok(b.s.tomb[item]);
});

test('clearing the shopping list removes only its rows and is undoable', () => {
  const b = box();
  const itemIds = step(b, 'shop.add', { items: [{ name: 'Rice', q: 1, u: 'kg' }, { name: 'Tea', q: 1, u: 'pack' }] }).ids;
  step(b, 'shop.buy', { itemId: itemIds[0], q: 1, u: 'kg', cents: 250, d: TODAY, stock: { loc: 'pantry' } });
  step(b, 'receipt.add', { rid: 'receipt-clear-test', receiptId: 'receipt-clear-test', kind: 'receipt', store: 'Shop', d: TODAY,
    rows: [{ name: 'Milk', count: 1, q: 1000, u: 'ml', cents: 129, stock: true, loc: 'fridge' }] });
  const before = b.s, buys = JSON.stringify(b.s.buys), lots = JSON.stringify(b.s.lots), total = Object.keys(b.s.shop).length;
  assert.equal(total, 2);
  const clear = step(b, 'shop.clearAll', {});
  const after = b.s;
  assert.equal(clear.ids.length, total);
  assert.deepEqual(Object.keys(b.s.shop), []);
  assert.ok(clear.ids.every(id => b.s.tomb[id]));
  assert.deepEqual([JSON.stringify(b.s.buys), JSON.stringify(b.s.lots)], [buys, lots]);
  assert.equal(KN.hasReceipt(b.s, 'receipt-clear-test'), true);

  b.s = Sync.revert(b.s, KN.withoutChange(b.s, before, after), NOW + 100);
  assert.equal(Object.keys(b.s.shop).length, total);
  assert.deepEqual([JSON.stringify(b.s.buys), JSON.stringify(b.s.lots)], [buys, lots]);
  assert.equal(KN.hasReceipt(b.s, 'receipt-clear-test'), true);

  const emptyList = box();
  assert.deepEqual(step(emptyList, 'shop.clearAll', {}), { ids: [] });
  assert.deepEqual(Object.keys(emptyList.s.shop), []);
});

test('barcodes', () => {
  assert.equal(KN.checkCode('4006381333931').ok, true);
  assert.equal(KN.checkCode('4006381333932').ok, false);
  assert.equal(KN.checkCode('96385074').kind, 'EAN8');
  const upc = KN.checkCode('036000291452');
  assert.deepEqual([upc.ok, upc.code, upc.kind, upc.internal], [true, '036000291452', 'UPCA', false]);
  assert.equal(KN.sameCode('036000291452', '0036000291452'), true);
  assert.equal(KN.gtin14('036000291452'), '00036000291452');
  assert.equal(KN.checkCode('2012345000001').internal || !KN.checkCode('2012345000001').ok, true);
  assert.equal(KN.checkCode('2000000000008').internal, true);
  assert.equal(KN.checkCode('12ab').ok, false);
});

test('local dates across DST and year end', () => {
  assert.equal(KN.addDays('2026-03-28', 1), '2026-03-29');
  assert.equal(KN.addDays('2026-03-29', 1), '2026-03-30');
  assert.equal(KN.addDays('2026-10-25', 1), '2026-10-26');
  assert.equal(KN.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(KN.monday('2027-01-01'), '2026-12-28');
  assert.equal(KN.monday('2026-03-29'), '2026-03-23');
  assert.equal(KN.ymd(new Date(2026, 0, 1, 0, 30)), '2026-01-01');
  assert.equal(KN.days(empty(), '2026-03-27', '2026-03-31').length, 5);
});

test('search: own first, German names, umlauts', () => {
  const b = box();
  addFood(b, { name: 'My apple pie' });
  assert.equal(KN.searchLocal(b.s, 'apple', 5)[0].name, 'My apple pie');
  assert.equal(KN.searchLocal(b.s, 'Apfel', 5)[0].name, 'Apple');
  assert.equal(KN.searchLocal(b.s, 'rapsoel', 5)[0].name, 'Rapeseed oil');
  assert.ok(KN.genericFoods().length > 100);
});

test('suggest excludes avoided words and allergens, notes unknown ones', () => {
  const b = box();
  const milk = addFood(b, { name: 'Drink', allergens: ['milk'] });
  step(b, 'recipe.save', { recipe: { name: 'Shake', ing: [{ n: 'Drink', q: 1, u: 'ml', foodId: milk }] } });
  step(b, 'recipe.save', { recipe: { name: 'Risotto', ing: [{ n: 'Reis', q: 1, u: 'g' }] } });
  step(b, 'profile.save', { profile: { avoid: ['Milch', 'Ei'] } });
  const list = KN.suggest(b.s, TODAY);
  assert.deepEqual(list.map(x => x.recipe.name), ['Risotto']);
  assert.match(list[0].note, /Reis/);
});

test('hints: at most 4, dismissable', () => {
  const b = box();
  const f = addFood(b, { name: 'Yoghurt' });
  addLot(b, f, 1, 'g', { kind: 'use_by', d: '2026-03-11' });
  assert.deepEqual(KN.hints(b.s, TODAY).map(h => h.key), ['soon']);
  step(b, 'hint.dismiss', { key: 'soon', until: '2026-03-11' });
  assert.equal(KN.hints(b.s, TODAY).length, 0);
  assert.ok(KN.hints(b.s, '2026-04-20').some(h => h.key === 'backup'));
});

const copy = x => JSON.parse(JSON.stringify(x));
const file = s => copy(KN.exportData(s, NOW));

test('merge: same file twice, newer wins, deletion survives', () => {
  const b = box();
  const f = addFood(b, { name: 'Old' });
  const other = { s: copy(b.s) };
  step(other, 'food.save', { food: { ...other.s.foods[f], name: 'New' } }, NOW + 5000);
  const first = KN.mergeData(b.s, file(other.s));
  assert.equal(first.state.foods[f].name, 'New');
  assert.equal(first.changed, 1);
  const again = KN.mergeData(first.state, file(other.s));
  assert.equal(again.state, first.state);
  assert.deepEqual([again.added, again.changed, again.removed], [0, 0, 0]);

  step(other, 'food.del', { foodId: f }, NOW + 9000);
  const gone = KN.mergeData(first.state, file(other.s));
  assert.deepEqual([gone.state.foods[f], gone.removed], [undefined, 1]);
  const back = KN.mergeData(gone.state, file(b.s));
  assert.equal(back.state.foods[f], undefined, 'an old file does not bring it back');
});

test('merge rejects malformed files without touching the state', () => {
  const b = box();
  addFood(b);
  const before = JSON.stringify(b.s);
  const broken = file(b.s);
  Object.values(broken.state.foods)[0].n.kcal = 'many';
  const orphan = file(b.s);
  orphan.state.moves.m = { id: 'm', lotId: 'none', q: 1, why: 'add', at: 1, up: 1 };
  for (const bad of [null, 'nonsense', {}, { app: 'KogsNutrition', v: 1, state: {} }, broken, orphan]) {
    assert.throws(() => KN.mergeData(b.s, bad), code('bad_input'));
  }
  assert.equal(JSON.stringify(b.s), before);
});

test('merge never leaves negative stock, and repeats cleanly', () => {
  const b = box();
  const f = addFood(b);
  const lot = addLot(b, f, 100);
  const other = { s: copy(b.s) };
  eat(b, { foodId: f, lotId: lot, q: 80 });
  eat(other, { foodId: f, lotId: lot, q: 70 });
  const m = KN.mergeData(b.s, file(other.s));
  assert.equal(KN.lotQty(m.state, lot), 0);
  assert.ok(Object.values(m.state.moves).some(x => x.why === 'correct'));
  assert.equal(KN.mergeData(m.state, file(other.s)).state, m.state);
});

test('merge: two edits of one entry count once', () => {
  const b = box();
  const f = addFood(b);
  const lot = addLot(b, f, 100);
  const e = eat(b, { foodId: f, lotId: lot, q: 10 });
  const other = { s: copy(b.s) };
  step(b, 'diary.edit', { entryId: e, q: 20 }, NOW + 1000);
  step(other, 'diary.edit', { entryId: e, q: 30 }, NOW + 2000);
  const m = KN.mergeData(b.s, file(other.s));
  assert.equal(m.state.diary[e].q, 30);
  assert.equal(KN.lotQty(m.state, lot), 70);
  step(b, 'diary.del', { entryId: e }, NOW + 3000);
  step(other, 'diary.del', { entryId: e }, NOW + 4000);
  assert.equal(KN.lotQty(KN.mergeData(b.s, file(other.s)).state, lot), 100);
});

test('lot add, split and waste', () => {
  const b = box();
  const f = addFood(b, { name: 'Milk', per: 'ml', pack: { q: 1000, u: 'ml' } });
  const lot = addLot(b, f, 2, 'pack');
  assert.deepEqual([b.s.lots[lot].unit, KN.lotQty(b.s, lot)], ['ml', 2000]);
  const part = step(b, 'lot.split', { lotId: lot, q: 500, loc: 'freezer' }).id;
  assert.deepEqual([KN.lotQty(b.s, lot), KN.lotQty(b.s, part), b.s.lots[part].frozen], [1500, 500, TODAY]);
  step(b, 'lot.set', { lotId: part, q: 0, why: 'waste' });
  assert.equal(KN.week(b.s, KN.monday(TODAY)).wasted[0].q, 500);
});

test('recipes go to KogsKalender and back', () => {
  const [r] = KN.recipesFromKalender({ abc: { name: 'Soup', serves: 2, steps: 'cut\ncook', ing: [{ n: 'Leek', q: '1,5', u: 'pc' }] } });
  assert.deepEqual([r.id, r.steps, r.ing[0].q], ['abc', ['cut', 'cook'], 1.5]);
  const b = box();
  step(b, 'recipe.save', { recipe: r });
  assert.deepEqual(KN.recipesFromKalender(KN.recipesToKalender(b.s))[0], r);
  assert.throws(() => KN.recipesFromKalender('{'), code('bad_input'));
});

test('a backup of everything the operations create merges into an empty app', () => {
  const { b, a, la, r } = cookSetup();
  step(b, 'recipe.cook', { recipeId: r, portions: 2, eat: { portions: 1, d: TODAY, meal: 'lunch' }, uses: [{ name: 'A', foodId: a, lotId: la, q: 100, u: 'g' }] });
  step(b, 'diary.add', { d: TODAY, meal: 'snack', name: 'Cake', n: {} });
  step(b, 'shop.add', { items: [{ name: 'Bread' }] });
  step(b, 'shop.buy', { name: 'Bread', q: 1, u: 'pc', d: TODAY, stock: { loc: 'pantry' } });
  const m = KN.mergeData(empty(), file(b.s));
  assert.deepEqual(m.state.lots, file(b.s).state.lots);
  assert.equal(KN.lotQty(m.state, la), 900);
});

test('recipes leave in the form KogsKalender keeps: steps as text, pieces as pcs', () => {
  const b = box();
  step(b, 'recipe.save', { recipe: { name: 'Omelette', serves: 1, steps: ['Beat', 'Fry'], ing: [{ n: 'Egg', q: 2, u: 'pcs' }] } });
  const [r] = Object.values(KN.recipesToKalender(b.s));
  assert.equal(r.steps, 'Beat\nFry');
  assert.equal(r.ing[0].u, 'pcs');
});

test('brand tags from the search become readable names; pieces have the USDA weight', () => {
  assert.equal(KN.fromOff({ code: '9010437055598', product_name: 'Topfen', brands: ['xx:ja-naturlich', 'xx:topfen'] }, 1).food.brand, 'Ja naturlich');
  const egg = KN.genericFoods().find(f => f.name === 'Egg');
  assert.equal(KN.toBase(egg, 2, 'pc').q, 100);
});

/* ---------- receipts and standard items ---------- */

const row = fields => ({ name: 'MILCH', cents: 129, count: 1, q: 1, u: 'pc', stock: true, loc: 'pantry', foodId: null, ...fields });
const receipt = (b, rid, rows, d = TODAY) => step(b, 'receipt.add', { rid, kind: 'receipt', store: 'Spar', d, rows });

test('standard after 2 purchases, not after count 2 on one receipt', () => {
  const b = box();
  receipt(b, 'a', [row({ count: 2, q: 2 }), row()]);
  assert.deepEqual(KN.standards(b.s), []);
  receipt(b, 'b', [row()]);
  assert.deepEqual(KN.standards(b.s).map(s => [s.name, s.times, s.foodId, s.loc]), [['MILCH', 2, null, 'pantry']]);
  step(b, 'shop.buy', { name: 'Soap', q: 1, u: 'pc', d: TODAY });
  step(b, 'shop.buy', { name: 'Soap', q: 1, u: 'pc', d: '2026-03-01' });
  assert.equal(KN.standards(b.s).length, 1);
});

test('receipt.add is all or nothing, and the same receipt twice needs "again"', () => {
  const b = box();
  const before = b.s;
  for (const badRow of [row({ cents: 1.5 }), row({ q: -1 }), row({ count: 0 }), row({ loc: 'x' }), row({ foodId: 'nope' }), row({ name: ' ' })]) {
    assert.throws(() => receipt(b, 'a', [row(), badRow]), e => e instanceof KN.KNError);
    assert.equal(b.s, before);
  }
  receipt(b, 'a', [row()]);
  assert.equal(KN.hasReceipt(b.s, 'a'), true);
  assert.throws(() => receipt(b, 'a', [row()]), code('repeat'));
  step(b, 'receipt.add', { rid: 'a', kind: 'receipt', d: TODAY, again: true, rows: [row()] });
  assert.equal(Object.keys(b.s.buys).length, 2);
});

test('buy.edit and buy.del change spending only', () => {
  const b = box();
  const { buys: [id] } = receipt(b, 'a', [row()]);
  step(b, 'buy.edit', { buyId: id, cents: 99, store: '', name: 'Milk' });
  assert.deepEqual([b.s.buys[id].cents, b.s.buys[id].store, b.s.buys[id].name], [99, null, 'Milk']);
  step(b, 'buy.del', { buyId: id });
  assert.deepEqual([Object.keys(b.s.buys), b.s.buys[id].excluded, KN.stock(b.s, TODAY).length, KN.hasReceipt(b.s, 'a')], [[id], true, 1, true]);
});

test('lot.link: a piece becomes a pack, and undoing an earlier meal returns the same share', () => {
  const b = box();
  const { lots: [lot] } = receipt(b, 'a', [row({ count: 3, q: 3 })]);
  const e = step(b, 'diary.add', { d: TODAY, meal: 'lunch', lotId: lot, q: 1, u: 'pc' }).id;
  const f = addFood(b, { name: 'Milk', per: 'ml', pack: { q: 1000, u: 'ml' } });
  step(b, 'lot.link', { lotId: lot, foodId: f });
  assert.deepEqual([b.s.lots[lot].unit, KN.lotQty(b.s, lot), b.s.lots[lot].foodId], ['ml', 2000, f]);
  step(b, 'diary.del', { entryId: e });
  assert.equal(KN.lotQty(b.s, lot), 3000);

  const apple = addFood(b, { name: 'Apple' });
  const { lots: [pcs] } = receipt(b, 'b', [row({ name: 'APFEL', count: 4, q: 4 })]);
  step(b, 'lot.link', { lotId: pcs, foodId: apple });
  assert.deepEqual([b.s.lots[pcs].unit, KN.lotQty(b.s, pcs)], ['pc', 4]);
  const { lots: [ml] } = receipt(b, 'c', [row({ name: 'SAFT', q: 500, u: 'ml' })]);
  assert.throws(() => step(b, 'lot.link', { lotId: ml, foodId: apple }), code('bad_unit'));
  step(b, 'mark.link', { name: 'saft', foodId: apple });
  assert.deepEqual([b.s.lots[ml].unit, b.s.lots[ml].foodId], ['ml', apple]);
  step(b, 'mark.unlink', { name: 'SAFT' });
  assert.deepEqual([b.s.marks['m:saft'].foodId, b.s.lots[ml].foodId], [null, apple]);
});

test('saved states and backups without marks keep working; marks travel in a backup', () => {
  const b = box();
  delete b.s.marks;
  addFood(b, { name: 'Old' });
  const old = copy(b.s);
  delete old.marks;
  assert.deepEqual(KN.standards(old), []);
  KN.hints(old, TODAY);
  assert.equal(KN.mergeData(old, file(old)).state, old);
  receipt(b, 'a', [row()]);
  const merged = KN.mergeData(b.s, file(old));
  assert.equal(merged.state, b.s);
  const fresh = KN.mergeData(old, file(b.s)).state;
  assert.equal(fresh.marks['m:milch'].stock, true);
  assert.equal(KN.hasReceipt(fresh, 'a'), true);
  assert.equal(KN.mergeData(fresh, file(b.s)).state, fresh);
  const broken = copy(b.s);
  broken.marks['m:milch'].loc = 'attic';
  assert.throws(() => KN.mergeData(empty(), file(broken)), code('bad_input'));
});

test('one portion of a recipe goes into the diary without touching stock; unknown stays unknown', () => {
  const b = box();
  const oats = addFood(b, { name: 'Oats', n: N({ kcal: 400, protein: 10 }) });
  const milk = addFood(b, { name: 'Milk', n: N({ kcal: 50 }) });
  addLot(b, oats, 500);
  const recipeId = step(b, 'recipe.save', { recipe: { name: 'Porridge', serves: 2, ing: [{ n: 'Oats', q: 100, u: 'g', foodId: oats }, { n: 'Milk', q: 200, u: 'g', foodId: milk }, { n: 'Salt', q: null, u: null }] } }).id;
  const id = step(b, 'diary.add', { d: TODAY, meal: 'lunch', recipeId, q: 1, u: 'portion' }).id;
  assert.equal(b.s.diary[id].n.kcal, 250);
  assert.equal(b.s.diary[id].n.protein, null);
  assert.equal(b.s.diary[id].name, 'Porridge');
  assert.deepEqual(b.s.diary[id].moveIds, []);
  assert.equal(Object.keys(b.s.moves).length, 1);
  step(b, 'diary.edit', { entryId: id, q: 1.5 });
  assert.equal(b.s.diary[id].n.kcal, 375);
  assert.throws(() => run(b.s, 'diary.add', { d: TODAY, meal: 'lunch', recipeId, q: 1, u: 'g' }), code('bad_unit'));
  assert.equal(KN.mergeData(empty(), file(b.s)).state.diary[id].recipeId, recipeId);
});

/* ---------- review of 25.12.2026 ---------- */

const JOIN = (a, b) => KN.mergeData(a, JSON.parse(JSON.stringify(KN.exportData(b, NOW)))).state;
const receiptOp = (rows, x) => ({ rid: 'r:0011', kind: 'receipt', store: 'Spar', d: TODAY, rows, ...x });
const line = (name, q, cents, x) => ({ name, printed: name, count: 1, q, u: 'pc', cents, stock: true, loc: 'fridge', ...x });

test('the same receipt added on two devices counts once after a merge', () => {
  const a = box(), b = box();
  const rows = [line('Milch', 1, 149), line('Milch', 1, 149), line('Brot', 1, 299)];
  step(a, 'receipt.add', receiptOp(rows));
  step(b, 'receipt.add', receiptOp([rows[0], rows[1], line('Brot', 2, 299)]));
  const ab = JOIN(a.s, b.s), ba = JOIN(b.s, a.s);
  assert.equal(KN.week(ab, KN.monday(TODAY)).spentCents, 597);
  assert.deepEqual(KN.stock(ab, TODAY).map(x => x.q).sort(), [1, 1, 2]);
  assert.deepEqual(ab.moves, ba.moves);
  // on purpose a second time, and once more after everything was undone
  step(a, 'receipt.add', receiptOp(rows, { again: true }));
  assert.equal(Object.keys(a.s.buys).length, 6);
  const before = b.s;
  const c = box();
  step(c, 'receipt.add', receiptOp(rows));
  c.s = Sync.revert(c.s, empty(), NOW + 1e6);
  step(c, 'receipt.add', receiptOp(rows), NOW + 2e6);
  assert.equal(KN.stock(c.s, TODAY).length, 3);
  assert.equal(b.s, before);
});

test('a food that was deleted does not block cooking, buying or eating what refers to it', () => {
  const b = box();
  const f = addFood(b, { name: 'Reis', n: N({ kcal: 350 }) });
  const { id: recipeId } = step(b, 'recipe.save', { recipe: { name: 'Reis', serves: 2, ing: [{ n: 'Reis', q: 100, u: 'g', foodId: f }] } });
  step(b, 'shop.add', { items: [{ name: 'Reis', foodId: f, q: 1, u: 'pack' }] });
  const other = { s: b.s };
  step(b, 'food.del', { foodId: f });
  const batch = step(b, 'recipe.cook', { recipeId, portions: 2, uses: [{ name: 'Reis', foodId: f, lotId: null, q: 100, u: 'g' }] });
  assert.equal(b.s.lots[batch.id].n.kcal, null); // unknown, not 0
  const { lotId } = step(b, 'shop.buy', { itemId: Object.keys(b.s.shop)[0], q: 1, u: 'pack', d: TODAY, stock: { loc: 'pantry' } });
  assert.equal(KN.lotQty(b.s, lotId), 1);
  // stock another device added before it heard that the food is gone
  const lot = addLot(other, f, 500);
  const joined = { s: JOIN(other.s, b.s) };
  assert.equal(joined.s.foods[f], undefined);
  const eaten = eat(joined, { lotId: lot, q: 200 }), entry = joined.s.diary[eaten];
  assert.deepEqual([entry.foodId, entry.n.kcal, KN.lotQty(joined.s, lot)], [null, null, 300]);
  assert.throws(() => eat(b, { foodId: f, q: 1 }), code('missing'));
});

test('the week leaves out what was undone', () => {
  const b = box();
  const lot = addLot(b, addFood(b), 500);
  const { id: recipeId } = step(b, 'recipe.save', { recipe: { name: 'R', serves: 2, ing: [] } });
  const start = b.s, mon = KN.monday(TODAY);
  step(b, 'lot.set', { lotId: lot, q: 0, why: 'waste' });
  assert.equal(KN.week(b.s, mon).wasted.length, 1);
  b.s = Sync.revert(b.s, start, NOW + 1e3);
  assert.equal(KN.week(b.s, mon).wasted.length, 0);
  const again = b.s;
  step(b, 'recipe.cook', { recipeId, portions: 2, uses: [] });
  assert.equal(KN.week(b.s, mon).cooked, 1);
  b.s = Sync.revert(b.s, again, NOW + 2e3);
  assert.equal(KN.week(b.s, mon).cooked, 0);
});

test('a pack and pieces of the same thing join only when the pack size is known', () => {
  const b = box(), list = () => Object.values(b.s.shop).map(i => `${i.q} ${i.u}`);
  step(b, 'shop.add', { items: [{ name: 'Eier', q: 6, u: 'pc' }, { name: 'Eier', q: 1, u: 'pack' }] });
  assert.deepEqual(list(), ['6 pc', '1 pack']);
  const f = addFood(b, { name: 'Bio-Eier', pack: { q: 10, u: 'pc' } });
  step(b, 'shop.add', { items: [{ name: 'Bio-Eier', foodId: f, q: 6, u: 'pc' }, { name: 'Bio-Eier', foodId: f, q: 1, u: 'pack' }] });
  assert.deepEqual(list(), ['6 pc', '1 pack', '16 pc']);
});

test('saving a backup on one device does not undo answers given on another', () => {
  const a = box(), b = box();
  step(a, 'profile.save', { profile: { household: 2 } }, NOW);
  b.s = JOIN(b.s, a.s);
  step(a, 'profile.save', { profile: { targets: { protein: 140 } } }, NOW + 1e3);
  step(b, 'profile.save', { profile: { backupAt: NOW + 2e3 } }, NOW + 2e3);
  const ab = JOIN(a.s, b.s), ba = JOIN(b.s, a.s);
  assert.deepEqual([ab.profile.targets, ab.profile.backupAt, ab.profile.household], [{ protein: 140 }, NOW + 2e3, 2]);
  assert.deepEqual(ab.profile, ba.profile);
  assert.equal(JOIN(ab, ba), ab);
});

test('search: any word order, umlauts in every spelling, and the matched letters of the original text', () => {
  const marked = (query, text) => KN.matcher(query).ranges(text).map(([a, b]) => text.slice(a, b));
  const hit = (query, ...texts) => KN.matcher(query).test(...texts);
  assert.deepEqual(marked('kase', 'Bergkäse'), ['käse']);
  assert.deepEqual(marked('kaese', 'Bergkäse'), ['käse']);
  assert.deepEqual(marked('käse', 'Bergkaese mild'), ['kaese']);
  assert.deepEqual(marked('strasse', 'Hauptstraße 1'), ['straße']);
  assert.deepEqual(marked('reis hendl', 'Hendl mit Reis'), ['Hendl', 'Reis']);
  assert.deepEqual(marked('milch lch', 'Vollmilch'), ['milch']);
  assert.deepEqual(marked('C++ [ <b>', 'C++ [x] <b>'), ['C++', '[', '<b>']);
  assert.deepEqual(marked('', 'Milch'), []);
  assert.ok(hit('spar milch', 'Milch', 'Spar'));
  assert.ok(!hit('milch zzz', 'Milch', 'Spar'));
  assert.ok(hit('suesskartoffel', 'Süßkartoffelpüree'));
  // the whole name first, then its beginning, then the beginning of a word, then the rest
  const b = box();
  for (const name of ['Speiseeis', 'Bio Eis', 'Eistee', 'Eis']) addFood(b, { name });
  assert.deepEqual(KN.searchLocal(b.s, 'eis', 4).map(f => f.name), ['Eis', 'Eistee', 'Bio Eis', 'Speiseeis']);
});

test('suggestions read the stock once, not once per ingredient', () => {
  const b = box();
  addLot(b, addFood(b, { name: 'Reis' }), 500);
  for (let i = 0; i < 20; i++) step(b, 'recipe.save', { recipe: { name: 'R' + i, serves: 1, ing: [{ n: 'Reis', q: 100, u: 'g' }, { n: 'Ei', q: 1, u: 'pc' }] } });
  const { moves } = b.s;
  let reads = 0;
  const watched = Object.defineProperty({ ...b.s }, 'moves', { get() { reads++; return moves; } });
  const out = KN.suggest(watched, TODAY);
  assert.deepEqual(out[0].missing.map(m => m.status), ['have', 'none']);
  assert.equal(reads, 1);
});

/* ---------- what a meal plan needs ---------- */
const open1 = (b, name) => Object.values(b.s.shop).filter(i => !i.bought && (!name || i.name === name));
const needs = (b, items, plan = 'w1') => step(b, 'shop.plan', { plan, items: items.map(([name, q, u, more]) => ({ name, key: name.toLowerCase() + '|' + (u || ''), q, u, need: ['Omelette'], ...more })) });

test('a meal plan: the same needs twice change nothing, a new amount replaces the old one', () => {
  const b = box();
  assert.deepEqual(needs(b, [['Eggs', 10, 'pc'], ['Salt', null, null]]), { added: 2, changed: 0, removed: 0 });
  assert.deepEqual(needs(b, [['Eggs', 10, 'pc'], ['Salt', null, null]]), { added: 0, changed: 0, removed: 0 });
  assert.equal(open1(b, 'Eggs')[0].q, 10);
  assert.deepEqual(needs(b, [['Eggs', 14, 'pc']]), { added: 0, changed: 1, removed: 1 });
  assert.deepEqual(open1(b).map(i => [i.name, i.q]), [['Eggs', 14]]);
  assert.deepEqual(needs(b, []), { added: 0, changed: 0, removed: 1 });
});
test('a meal plan leaves the own lines alone, and an own change of its amount stays', () => {
  const b = box();
  step(b, 'shop.add', { items: [{ name: 'Eggs', q: 2, u: 'pc', need: [], src: 'me' }] });
  needs(b, [['Eggs', 10, 'pc']]);
  assert.deepEqual(open1(b).map(i => i.q).sort((x, y) => x - y), [2, 10]);
  const line = open1(b).find(i => i.plan);
  step(b, 'shop.edit', { itemId: line.id, q: 12, u: 'pc' });
  needs(b, [['Eggs', 6, 'pc']]);
  assert.equal(b.s.shop[line.id].q, 8, 'two more than the plan asks for');
  needs(b, []);
  assert.deepEqual(open1(b).map(i => [i.q, !!i.plan]).sort(), [[2, false], [2, false]], 'the two extra ones are the person\'s own');
});
test('a meal plan and purchases: part of it, without the pantry, and what is in the cart', () => {
  const b = box();
  needs(b, [['Rice', 500, 'g']]);
  const id = open1(b)[0].id;
  // 200 g into the pantry: the need gets smaller by itself, from 500 to 300
  step(b, 'shop.buy', { itemId: id, q: 200, u: 'g', d: TODAY, stock: { loc: 'pantry' } });
  assert.deepEqual(needs(b, [['Rice', 300, 'g']]), { added: 0, changed: 0, removed: 0 });
  assert.equal(b.s.shop[id].q, 300);
  // 100 g eaten on the way home: the need stays 300, but 100 are bought
  step(b, 'shop.buy', { itemId: id, q: 100, u: 'g', d: TODAY });
  assert.deepEqual(needs(b, [['Rice', 300, 'g']]), { added: 0, changed: 0, removed: 0 });
  assert.equal(b.s.shop[id].q, 200);
  step(b, 'shop.check', { itemId: id, checked: true });
  assert.deepEqual(needs(b, [['Rice', 350, 'g']]), { added: 1, changed: 0, removed: 0 }, 'only the difference is new');
  assert.deepEqual(open1(b).map(i => [i.q, i.checked]), [[200, true], [50, false]]);
  // a pack of unknown weight settles the line and is not asked for again
  const c = box();
  needs(c, [['Spinach', 200, 'g']]);
  step(c, 'shop.buy', { itemId: open1(c)[0].id, q: 1, u: 'pack', d: TODAY, stock: { loc: 'fridge' } });
  assert.deepEqual(needs(c, [['Spinach', 200, 'g']]), { added: 0, changed: 0, removed: 0 });
});
test('two devices that send the same plan have one line after a merge', () => {
  const a = box(), b = box();
  needs(a, [['Eggs', 10, 'pc']]); needs(b, [['Eggs', 10, 'pc']]);
  const m = KN.mergeData(a.s, KN.exportData(b.s, NOW)).state;
  assert.deepEqual(Object.values(m.shop).map(i => i.q), [10]);
});

test('units that are only counted stay with their amount: cup, clove and any other word', () => {
  let s = JSON.parse(JSON.stringify(KN.apply({ v: 1, rev: 0, foods: {}, diary: {}, lots: {}, moves: {}, recipes: {}, shop: {}, buys: {}, profile: {}, hints: {}, marks: {}, tomb: {}, done: [] },
    { id: 'u1', t: 'shop.add', items: [{ name: 'Rice', q: 1, u: 'cup' }, { name: 'Garlic', q: 1, u: 'clove' }, { name: 'Dill', q: 2, u: 'sprig' }] }, 1).state));
  const step = (op, now = 2) => (s = KN.apply(s, op, now).state);
  step({ id: 'u2', t: 'shop.add', items: [{ name: 'Rice', q: 2, u: 'cups' }, { name: 'Garlic', q: 100, u: 'g' }] });
  const list = () => Object.values(s.shop).map(i => `${i.name} ${i.q} ${i.u}`).sort();
  assert.deepEqual(list(), ['Dill 2 sprig', 'Garlic 1 clove', 'Garlic 100 g', 'Rice 3 cup']);
  assert.match(KN.shopText(s), /Rice 3 cup/);
  step({ id: 'u3', t: 'shop.plan', plan: '2026-W52', items: [{ key: 'flour|cup', name: 'Flour', q: 2, u: 'cup', need: ['Bread'] }] });
  assert.ok(list().includes('Flour 2 cup'));
  step({ id: 'u4', t: 'recipe.save', recipe: { name: 'R', serves: 1, ing: [{ n: 'Stock', q: 1, u: 'cup' }] } });
  const m = KN.missing(s, Object.values(s.recipes)[0], 1, '2026-12-25')[0];
  assert.deepEqual([m.status, m.short], ['none', { q: 1, u: 'cup' }]);
});

test('quick add of the shopping list: amounts in German and English, several at once', () => {
  const one = t => KN.parseItems(t).map(x => `${x.name}|${x.q}|${x.u}`).join(';');
  const cases = {
    '2l Milch': 'Milch|2|l', '500g Hühnerbrust': 'Hühnerbrust|500|g', '6 Eier': 'Eier|6|pc', '2x Mozzarella': 'Mozzarella|2|pc',
    '1 Packung Küchenrolle': 'Küchenrolle|1|pack', '300 g salmon': 'Salmon|300|g', 'Milch 2l': 'Milch|2|l', 'Milk, 2 l': 'Milk|2|l',
    '1,5 l Apfelsaft': 'Apfelsaft|1.5|l', '6 x 1,5 l Wasser': 'Wasser|9|l', 'Mozzarella x3': 'Mozzarella|3|pc', '2 bags of rice': 'Rice|2|pack',
    '20 dag Schinken': 'Schinken|20|dag', '2 Dosen Tomaten': 'Tomaten|2|can', 'Bread': 'Bread|null|null', '2 lemons': 'Lemons|2|pc',
    'olive oil': 'Olive oil|null|null', '0 Milk': '0 Milk|null|null', '': ''
  };
  for (const [typed, want] of Object.entries(cases)) assert.equal(one(typed), want, typed);
  assert.equal(one('6 Eier, 2x Mozzarella\nButter;Brot 1 Stk'), 'Eier|6|pc;Mozzarella|2|pc;Butter|null|null;Brot|1|pc');
});

test('plan.set keeps the time of day, which travels as time because t is the operation', () => {
  const set = (state, op) => KN.apply(state, { id: 'o' + state.rev, ...op }, NOW).state;
  let s = set(empty(), { t: 'plan.set', d: '2026-12-26', meal: 'dinner', kind: 'out', name: 'Café', time: '19:00' });
  assert.equal(s.plan['slot~2026-12-26.dinner'].t, '19:00');
  s = set(s, { t: 'plan.set', d: '2026-12-26', meal: 'lunch', kind: 'quick', name: 'Bread' });
  assert.equal(s.plan['slot~2026-12-26.lunch'].t, undefined);
});
