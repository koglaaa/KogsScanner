// MOR-0331: what was bought but never put in the pantry gets its stock from the same purchase.
process.env.TZ = 'Europe/Vienna';
const test = require('node:test');
const assert = require('node:assert/strict');
const KN = require('../core.js');

const NOW = new Date(2026, 2, 10, 12).getTime();
const TODAY = '2026-03-10';
const empty = () => ({ v: 1, rev: 0, foods: {}, diary: {}, lots: {}, moves: {}, recipes: {}, shop: {}, buys: {}, profile: {}, hints: {}, tomb: {}, done: [] });
let serial = 0;
const box = () => ({ s: empty() });
const step = (b, t, fields, id = `op${++serial}`) => { const r = KN.apply(b.s, { id, t, ...fields }, NOW + ++serial); b.s = r.state; return r.result; };
const code = c => e => e instanceof KN.KNError && e.code === c;
const list = (b, name, q = 2, u = 'pc') => step(b, 'shop.add', { items: [{ name, q, u, src: 'me', need: [] }] }) && Object.values(b.s.shop).find(i => i.name === name).id;
const buy = (b, itemId, more) => step(b, 'shop.buy', { itemId, q: 2, u: 'pc', cents: 249, d: TODAY, ...more });
const count = b => [Object.keys(b.s.buys).length, Object.keys(b.s.lots).length, Object.values(b.s.buys).reduce((a, x) => a + (x.cents || 0), 0)];

test('a purchase without stock gets it once; spending stays', () => {
  const b = box(), item = list(b, 'Lemons'), other = list(b, 'Soap');
  const bought = buy(b, item);
  buy(b, other);
  assert.deepEqual(count(b), [2, 0, 498]);
  const op = { buyId: bought.id, itemId: item, q: 2, u: 'pc', loc: 'pantry' };
  const done = step(b, 'buy.stock', op);
  assert.equal(b.s.buys[bought.id].lotId, done.lotId);
  assert.deepEqual(count(b), [2, 1, 498]);
  assert.throws(() => step(b, 'buy.stock', op), code('repeat'));
  assert.deepEqual(count(b), [2, 1, 498]); // the other row stays as it was
});

test('two devices adding it end up with one lot', () => {
  const b = box(), item = list(b, 'Lemons'), bought = buy(b, item);
  const a = { s: structuredClone(b.s) }, c = { s: structuredClone(b.s) };
  const op = { buyId: bought.id, itemId: item, q: 2, u: 'pc', loc: 'pantry' };
  step(a, 'buy.stock', op, 'dev-a');
  step(c, 'buy.stock', op, 'dev-c');
  const m = KN.mergeData(a.s, KN.exportData(c.s, NOW));
  const s = m.state || m;
  assert.equal(Object.keys(s.lots).length, 1);
  assert.equal(Object.keys(s.moves).length, 1);
});

test('marked bought without a purchase record: one purchase without price, once', () => {
  const b = box(), item = list(b, 'Rice');
  assert.throws(() => step(b, 'buy.stock', { itemId: item, q: 1, u: 'pack', loc: 'pantry' }), code('repeat')); // still open
  b.s.shop[item] = { ...b.s.shop[item], bought: true, checked: true };
  assert.throws(() => step(b, 'buy.stock', { itemId: item, q: 0, u: 'pack', loc: 'pantry' }), code('bad_quantity'));
  step(b, 'buy.stock', { itemId: item, q: 1, u: 'pack', loc: 'pantry' });
  assert.deepEqual(count(b), [1, 1, 0]);
  assert.throws(() => step(b, 'buy.stock', { itemId: item, q: 1, u: 'pack', loc: 'pantry' }), code('repeat'));
});
