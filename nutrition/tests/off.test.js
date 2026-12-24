const test = require('node:test');
const assert = require('node:assert/strict');
const KN = require('../core.js');
const OFF = require('../off.js');

const CODE = '4006381333931';
const reply = (status, body, headers = {}) => ({
  status,
  headers: { get: k => headers[k] ?? null },
  json: async () => (typeof body === 'string' ? JSON.parse(body) : body)
});
const product = (extra = {}) => ({ code: CODE, product_name: 'Oats', brands: 'x', quantity: '500 g', nutriments: { 'energy-kcal_100g': 370, proteins_100g: 13 }, ...extra });
const found = extra => reply(200, { status: 'success', product: product(extra) });

function setup(handler, opts = {}) {
  const data = new Map();
  const env = { calls: [], t: 1e12 };
  env.off = OFF.create({
    fetch: async (url, init) => { env.calls.push(url); return handler(url, init, env.calls.length); },
    now: () => env.t,
    storage: { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) },
    ...opts
  });
  return env;
}

test('found, then served from the cache for 7 days', async () => {
  const env = setup(() => found());
  const r = await env.off.lookup(CODE);
  assert.equal(r.kind, 'found');
  assert.deepEqual([r.food.name, r.food.code, r.food.per, r.food.pack], ['Oats', CODE, 'g', { q: 500, u: 'g' }]);
  assert.equal((await env.off.lookup(CODE)).kind, 'found');
  assert.equal(env.calls.length, 1);
  env.t += 8 * 864e5;
  await env.off.lookup(CODE);
  assert.equal(env.calls.length, 2);
});

test('a confirmed 404 is cached for 24 hours', async () => {
  const env = setup(() => reply(404, { result: { id: 'product_not_found' } }));
  assert.equal((await env.off.lookup(CODE)).kind, 'not_found');
  assert.equal((await env.off.lookup(CODE)).kind, 'not_found');
  assert.equal(env.calls.length, 1);
  env.t += 864e5;
  await env.off.lookup(CODE);
  assert.equal(env.calls.length, 2);
});

test('503, 429, HTML and odd 404s are unavailable and not cached', async () => {
  for (const res of [reply(503, {}), reply(429, {}, { 'retry-after': '17' }), reply(200, '<html>'), reply(404, '<html>')]) {
    const env = setup(() => res);
    const r = await env.off.lookup(CODE);
    assert.equal(r.kind, 'unavailable');
    assert.ok(r.retryAfter > 0);
    await env.off.lookup(CODE);
    assert.equal(env.calls.length, 2);
  }
});

test('timeout is unavailable and not cached; a failing network is offline', async () => {
  const slow = setup(() => new Promise(() => {}), { timeout: 10 });
  assert.equal((await slow.off.lookup(CODE)).kind, 'unavailable');
  await slow.off.lookup(CODE);
  assert.equal(slow.calls.length, 2);
  const none = setup(() => { throw new TypeError('failed to fetch'); });
  assert.equal((await none.off.lookup(CODE)).kind, 'offline');
});

test('two parallel lookups make one request', async () => {
  const env = setup(() => found());
  const [a, b] = await Promise.all([env.off.lookup(CODE), env.off.lookup(CODE)]);
  assert.equal(env.calls.length, 1);
  assert.equal(a.food.id, b.food.id);
});

test('invalid codes are not sent; own rate limit of 12 a minute', async () => {
  const env = setup(() => reply(503, {}));
  assert.equal((await env.off.lookup('123')).kind, 'invalid');
  for (let i = 0; i < 12; i++) await env.off.lookup(CODE);
  const r = await env.off.lookup(CODE);
  assert.deepEqual([r.kind, r.retryAfter, env.calls.length], ['unavailable', 60, 12]);
  env.t += 60e3;
  await env.off.lookup(CODE);
  assert.equal(env.calls.length, 13);
});

test('fromOff: bad, negative and string numbers, kJ only, sodium, volume', () => {
  const { food, warnings } = KN.fromOff(product({
    quantity: '1 l',
    nutriments: { 'energy-kj_100g': 418.4, fat_100g: -1, sugars_100g: '5', proteins_100g: 250, sodium_100g: 0.4, carbohydrates_100g: 0 }
  }), 1);
  assert.equal(food.per, 'ml');
  assert.deepEqual([food.n.kcal, food.n.fat, food.n.sugar, food.n.protein, food.n.salt, food.n.carb], [100, null, null, null, 1, 0]);
  assert.ok(warnings.some(w => w.includes('kJ')));
  assert.equal(food.allergens, null);
  assert.ok(KN.fromOff(product({ nutriments: { fat_100g: 60, carbohydrates_100g: 40, proteins_100g: 10 } }), 1).warnings.length);
});

test('HTML in names passes through as plain text', async () => {
  const env = setup(() => found({ product_name: '<img src=x onerror=alert(1)>', allergens_tags: ['en:milk'] }));
  const { food } = await env.off.lookup(CODE);
  assert.equal(food.name, '<img src=x onerror=alert(1)>');
  assert.deepEqual(food.allergens, ['milk']);
});

test('search strips query syntax and retries without the country', async () => {
  const env = setup((url, init, n) => reply(200, { hits: n === 1 ? [] : [{ code: CODE, brands: ['xx:clever'], product_name: 'Milk' }] }));
  const r = await env.off.search('milk" OR code:*');
  assert.equal(r.kind, 'found');
  assert.equal(r.foods[0].brand, 'Clever');
  const q = env.calls.map(u => new URL(u).searchParams.get('q'));
  assert.deepEqual(q, ['milk or code countries:"en:austria"', 'milk or code']);
  assert.equal((await env.off.search('"":')).kind, 'invalid');
  const none = setup(() => reply(200, { hits: [] }));
  assert.deepEqual(await none.off.search('zzz'), { kind: 'not_found', foods: [] });
});
