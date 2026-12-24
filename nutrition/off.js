// Open Food Facts adapter. Only a barcode or a search word ever leaves the device.
(function (root) {
'use strict';
const KN = typeof module !== 'undefined' && module.exports ? require('./core.js') : root.KN;

const PRODUCT_URL = 'https://world.openfoodfacts.org/api/v3/product/';
const SEARCH_URL = 'https://search.openfoodfacts.org/search';
const PRODUCT_FIELDS = 'code,product_name,product_name_de,product_name_en,brands,quantity,product_quantity,product_quantity_unit,serving_size,nutriments,nutrition_data_per,allergens_tags,last_modified_t';
const SEARCH_FIELDS = 'code,product_name,product_name_de,product_name_en,brands,quantity,product_quantity,product_quantity_unit,serving_size,nutriments,allergens_tags';
const CACHE_KEY = 'kogsnutrition-off-v1';
const WINDOW_MS = 60e3, HIT_MS = 7 * 864e5, MISS_MS = 864e5, MAX_HITS = 200;
// below the official limits of 15 and 10 a minute
const LIMITS = { product: 12, search: 8 };

// Characters of the search syntax (quotes, colons, brackets …) are dropped; lower case disarms AND/OR/NOT.
const cleanQuery = text => String(text ?? '').replace(/[^\p{L}\p{N}%.,]+/gu, ' ').trim().toLowerCase();

const defaultStorage = () => { try { return root.localStorage || null; } catch { return null; } };

// retryAfter is always in seconds.
function create({ fetch = root.fetch?.bind(root), now = Date.now, storage = defaultStorage(), timeout = 8000 } = {}) {
  const calls = { product: [], search: [] };
  const inFlight = new Map();
  const unavailable = (retryAfter = 30) => ({ kind: 'unavailable', retryAfter });

  function readCache() {
    try {
      const c = JSON.parse(storage.getItem(CACHE_KEY));
      if (c && c.hits && c.misses) return c;
    } catch { /* missing or damaged cache: start empty */ }
    return { hits: {}, misses: {} };
  }

  function remember(key, result) {
    const cache = readCache();
    delete cache.hits[key];
    delete cache.misses[key];
    if (result.kind === 'found') cache.hits[key] = { t: now(), food: result.food, warnings: result.warnings };
    else cache.misses[key] = now();
    const oldest = Object.keys(cache.hits).sort((a, b) => cache.hits[a].t - cache.hits[b].t);
    for (const k of oldest.slice(0, Math.max(0, oldest.length - MAX_HITS))) delete cache.hits[k];
    for (const [k, t] of Object.entries(cache.misses)) if (now() - t >= MISS_MS) delete cache.misses[k];
    try { storage.setItem(CACHE_KEY, JSON.stringify(cache)); } catch { /* full or blocked storage only costs the cache */ }
  }

  function cached(key) {
    const { hits, misses } = readCache();
    const hit = hits[key];
    if (hit && now() - hit.t < HIT_MS) return { kind: 'found', food: hit.food, warnings: hit.warnings };
    return misses[key] !== undefined && now() - misses[key] < MISS_MS ? { kind: 'not_found' } : null;
  }

  // Seconds to wait when our own limit is reached, else 0 and the call is counted.
  function throttle(type) {
    const t = now();
    const recent = calls[type] = calls[type].filter(x => t - x < WINDOW_MS);
    if (recent.length >= LIMITS[type]) return Math.ceil((recent[0] + WINDOW_MS - t) / 1000);
    recent.push(t);
    return 0;
  }

  // Resolves to {status, body, retryAfter} or to a finished {kind} failure; body is null if not JSON.
  async function request(type, url) {
    const wait = throttle(type);
    if (wait) return unavailable(wait);
    if (root.navigator?.onLine === false) return { kind: 'offline' };
    const abort = new AbortController();
    let timer;
    const late = new Promise(resolve => {
      timer = setTimeout(() => { abort.abort(); resolve(unavailable(10)); }, timeout);
    });
    const answer = (async () => {
      let res;
      try {
        res = await fetch(url, { signal: abort.signal });
      } catch (e) {
        return e?.name === 'AbortError' ? unavailable(10) : { kind: 'offline', ...(e?.say && { say: e.say }) };
      }
      let body = null;
      try { body = await res.json(); } catch { /* HTML error page or cut-off body */ }
      return { status: res.status, body, retryAfter: Number(res.headers?.get?.('retry-after')) || (res.status === 429 ? 60 : 30) };
    })();
    try { return await Promise.race([answer, late]); } finally { clearTimeout(timer); }
  }

  function shared(key, run) {
    if (!inFlight.has(key)) inFlight.set(key, run().finally(() => inFlight.delete(key)));
    return inFlight.get(key);
  }

  async function fetchProduct(code, key) {
    const r = await request('product', `${PRODUCT_URL}${code}?fields=${PRODUCT_FIELDS}`);
    if (r.kind) return r;
    const { status, body } = r;
    let result = null;
    if (status === 200 && String(body?.status).startsWith('success') && body.product) {
      // the food keeps the digits as printed, whatever padding the database uses
      result = { kind: 'found', ...KN.fromOff({ ...body.product, code }, now()) };
    } else if (status === 404 && body?.result?.id === 'product_not_found') {
      result = { kind: 'not_found' };
    }
    if (!result) return unavailable(r.retryAfter);
    remember(key, result);
    return result;
  }

  function lookup(input) {
    const check = KN.checkCode(input);
    if (!check.ok) return Promise.resolve({ kind: 'invalid', reason: check.reason });
    const key = KN.gtin14(check.code);
    const known = cached(key);
    return known ? Promise.resolve(known) : shared(key, () => fetchProduct(check.code, key));
  }

  // Every answer carries `foods` (possibly empty) so a list can always be drawn from it.
  async function fetchSearch(query) {
    for (const q of [`${query} countries:"en:austria"`, query]) {
      const r = await request('search', `${SEARCH_URL}?q=${encodeURIComponent(q)}&page_size=20&langs=de,en&fields=${SEARCH_FIELDS}`);
      if (r.kind) return { ...r, foods: [] };
      if (r.status !== 200 || !Array.isArray(r.body?.hits)) return { ...unavailable(r.retryAfter), foods: [] };
      const foods = r.body.hits.filter(h => h && /^\d+$/.test(h.code)).map(h => KN.fromOff(h, now()).food);
      if (foods.length) return { kind: 'found', foods };
    }
    return { kind: 'not_found', foods: [] };
  }

  function search(text) {
    const query = cleanQuery(text);
    if (!query) return Promise.resolve({ kind: 'invalid', reason: 'Type a word to search for.', foods: [] });
    return shared('q:' + query, () => fetchSearch(query));
  }

  return { lookup, search };
}

const OFF = { create };
if (typeof module !== 'undefined' && module.exports) module.exports = OFF; else root.OFF = OFF;
})(typeof self !== 'undefined' ? self : this);
