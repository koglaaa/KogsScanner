# KogsNutrition: architecture and contract

Goal: scan a product, see what it is, then log it, put it in the pantry or on the shopping list; cook from recipes; always know what is left.
Loop: scan → food → diary / pantry / shopping → recipe → cooked portions → diary.

**In scope:** barcode + text lookup, own foods, diary, pantry with dates, recipes, cook mode, leftovers, shopping with purchases, start questionnaire, in-app hints, week figures, backup file with merge.
**Out of scope here:** week planning and calendar (KogsKalender owns meal slots and cooking blocks), push messages, photo estimates, gym, accounts/servers.

## Ground rules
- Static files, no build step, no framework, no dependency besides the existing `../zxing-*.js`. Plain ES2022, classic scripts, no inline script or `on…=` attributes (page has a strict CSP).
- All personal data stays in the browser's `localStorage`. Only a barcode or a search word goes to Open Food Facts. Never log or send anything else.
- Text from outside is only ever written with `textContent`.
- `null`/missing nutrient = unknown and is NEVER counted as 0. A stored 0 is a real 0. Sums show "at least" when something is unknown.
- g and ml are never converted into each other. Pieces and packs convert only when the food has that weight.
- No calorie goal, weight, diet or exercise advice, no scores, no red/green judgement. Targets exist only if the user types one.
- A date is only what the user confirmed. A barcode never gives a date. Past use-by stock is excluded from suggestions and from automatic picking. Best-before is "check it", not "unsafe".
- Planning, checking off and opening something never moves stock. Only confirmed actions do.

## Files (`nutrition/`)
| file | role |
|---|---|
| `core.js` | pure logic, global `KN`, also `module.exports`. No DOM, no storage, no Date.now() without an injected `now` |
| `off.js` | Open Food Facts adapter, global `OFF`, also `module.exports`; `fetch`, clock and storage injectable |
| `generic-foods.js` | 106 basic foods from USDA (exists) `GENERIC_ROWS` |
| `store.js` | localStorage, commit, undo, other-tab refresh, global `Store` |
| `scan.js` | camera + photo reading, global `Scanner` (taken from `../index.html`) |
| `app.js`, `views/*.js`, `style.css`, `index.html` | UI |
| `sw.js`, `manifest.webmanifest` | offline start, home screen |
| `tests/*.test.js` | `node --test nutrition/tests/*.test.js` ; `tests/e2e.js` = Playwright run with a mocked OFF |

## State (one JSON document, key `kogsnutrition-v1`)
```
{ v:1, rev:0, foods:{}, diary:{}, lots:{}, moves:{}, recipes:{}, shop:{}, buys:{}, profile:{}, hints:{}, tomb:{}, done:[] }
```
Every record: `id`, `at` (created ms), `up` (last change ms). `tomb[id]=ms` marks deletions (needed for merging). `done` = last 300 operation ids.

- **Food** `{id, kind:'product'|'generic'|'own', name, brand, code (digits as printed)|null, src:{p:'off'|'usda'|'me', id, at, url}, per:'g'|'ml', n:{kcal,fat,sat,carb,sugar,fibre,protein,salt} per 100 g/ml, pack:{q,u}|null, serving:{q,u}|null, piece:{q,u}|null, allergens:[…]|null (null = unknown), edited:bool, fav:bool, aisle}`
- **Diary entry** `{id, d:'YYYY-MM-DD', meal:'breakfast'|'lunch'|'dinner'|'snack', name, foodId|null, lotId|null, q, u, n:{…absolute amounts, snapshot}, moveIds:[], note}` — `n` never changes when the food changes later.
- **Lot** `{id, kind:'food'|'batch', foodId|null, recipeId|null, name, unit:'g'|'ml'|'pc'|'portion', loc:'pantry'|'fridge'|'freezer', date:{kind:'best_before'|'use_by'|'unknown', d|null}, bought|null, opened|null, cooked|null, frozen|null, n|null (batch: per portion)}`. Quantity is NOT stored on the lot.
- **Move** `{id, lotId, q (signed), why:'add'|'eat'|'cook'|'waste'|'correct'|'split'|'undo', at, ref}`; immutable. Stock of a lot = sum of its moves, never below 0.
- **Recipe** same field names as KogsKalender's meal recipes, so both can exchange them: `{id, name, serves, active, total (min), keeps (days in the fridge, user's own value)|null, tags:[], ing:[{n,q|null,u,aisle,foodId|null}], steps:[…strings], fav, note}`
- **Shop item** `{id, name, foodId|null, q|null, u, aisle, need:[recipe names], src:'me'|'recipe', checked:bool, bought:bool}`; **Buy** `{id, name, foodId, q, u, cents|null, store|null, d, itemId|null}`
- **profile** answers of the questionnaire, each `value | 0 | null(not asked) | 'skip'`; plus `targets:{kcal|protein|…: number}` (only typed by the user), `avoid:[words]`, `track:'none'|'macros'|'all'`.

## `KN` (core.js)
Units: `g kg dag ml cl dl l tbsp(15 ml) tsp(5 ml) pc pack portion`; German input `EL TL Stk Pkg` accepted.
- `parseNum(str)` "1,5" "1.5" "1/2" → number, else null. `fmt(num, maxDigits)` → German-free, plain "1.5"; no trailing zeros.
- `parseQty("500 g" | "6 x 1,5 l" | "250ml")` → `{q,u}` in g/ml/pc or null.
- `toBase(food,q,u)` → `{q,u:'g'|'ml'}` or null (uses `piece`, `pack`, `serving`; `portion` = serving).
- `nutrients(food,q,u)` → `{kcal…: number|null}` absolute; all null if not convertible or if g/ml does not match `food.per`.
- `sumN(list)` → `{key:{v, known, total}}` over a list of n-objects; `v` null when known=0.
- Barcodes: `checkCode(str)` → `{ok, code, kind:'EAN13'|'EAN8'|'UPCA'|…, internal:bool (prefix 02, 04, 2x of 13 digits / store-weighed), reason}`; `gtin14(code)`; `sameCode(a,b)`.
- `fromOff(product, now)` → `{food, warnings:[…]}` (see below). `genericFoods()` → foods with id `usda:<ndb>` from GENERIC_ROWS. `searchLocal(state, text, limit)` → foods, own and saved first (favourites, recent use), then generic; matches German and English names, umlaut-insensitive; same name start ranks first.
- `apply(state, op, now)` → `{state, result}`; never mutates the input; throws `KNError` (`.code`: `not_enough|bad_quantity|bad_unit|missing|expired|in_use|bad_input`). `op={id, t, …}`; an op id in `done` is a no-op returning `result:{repeat:true}`. New record ids are derived from the op id.
  - `food.save {food}` · `food.fav {foodId,fav}` · `food.del {foodId}` (throws in_use when stock is left)
  - `diary.add {d,meal,foodId,q,u,note?,lotId?}` or `{d,meal,lotId,q,u}` (batch: u 'portion'). With `lotId` the stock goes down in the same operation. Generic foods are copied into `foods` on first use. Quick entry: `{d,meal,name,n}` without food.
  - `diary.edit {entryId,d?,meal?,q?,u?,note?}` (recalculates from the entry's own snapshot, proportionally; stock corrected by the difference) · `diary.del {entryId}` (stock comes back through an `undo` move) · `diary.copy {entryIds,d,meal?}` (never touches stock)
  - `lot.add {foodId,q,u,loc,date,bought?,opened?}` (packs/kg converted to g/ml when the food allows, otherwise kept as pc) · `lot.edit {lotId,loc?,date?,opened?}` · `lot.set {lotId,q,why:'correct'|'waste'}` new counted quantity · `lot.split {lotId,q,loc,date?}` part goes to another place, both moves at once
  - `recipe.save {recipe}` · `recipe.del {recipeId}` · `recipe.cook {recipeId, portions (really cooked), uses:[{name,foodId|null,lotId|null,q,u}], loc, date, eat?:{portions,d,meal}}` → takes the used stock, creates ONE batch lot with per-portion nutrients = sum(uses)/portions (a nutrient is null as soon as one used ingredient lacks it; store `partial:{key:{v,known,total}}` for display), optionally logs what was eaten now
  - `shop.add {items:[…]}` (merges with an open item of the same food/name and compatible unit) · `shop.edit {itemId,…}` · `shop.check {itemId,checked}` (no stock change) · `shop.buy {itemId|null, name, foodId|null, q,u, cents?,store?,d, stock?:{loc,date}}` · `shop.del {itemId}` · `shop.clear {}` removes bought ones
  - `profile.save {profile}` (partial) · `hint.dismiss {key, until}`
- Reads: `stock(state)` → `[{lot, q, food, state:'ok'|'soon'(≤3 days)|'check'(best before passed)|'blocked'(use by passed)|'nodate'}]`, soonest date first, needs `today`; `lotQty(state,lotId)`; `available(state,{foodId,name},today)` → `{q,u,lots}` without blocked; `pickLots(state,foodId,q,u,today)` first-expiring-first.
- `day(state,d)` → `{logged:bool, meals:{breakfast:[…]…}, sum}`; `days(state,from,to)`; `week(state,mondayYmd)` → `{loggedDays, avg per logged day, cooked, spentCents, buysWithoutPrice, wasted:[…]}`.
- `scale(recipe,portions)`; `recipeN(state,recipe)` → `{perPortion:{key:{v,known,total}}}`; `missing(state,recipe,portions,today)` → per ingredient `{ing, need, have, short:{q,u}|null, status:'have'|'part'|'none'|'unknown'}` (unknown: no quantity or units don't fit); `suggest(state,today,{maxMin})` → recipes ranked by "all there", uses soon-dated stock, time; `avoid` words and allergens exclude hard, a food with unknown allergens gives a `note`. Matching ingredient ↔ stock: by foodId, else by normalised name.
- `shopText(state)` plain text by aisle. `hints(state,today)` → `[{key,kind,text,action}]`: soon dates ("review"), blocked stock, open batch portions, cooking rhythm vs. the user's own number, pantry not touched ≥21 days, no backup ≥14 days with data. Max 4, most useful first, dismissable, never pushes anyone to eat something.
- `ymd(date)`, `addDays(ymd,n)`, `monday(ymd)`; local dates only, no UTC shifts.
- `exportData(state,now)` → `{app:'KogsNutrition', v:1, at, state}`; `mergeData(state,file)` → `{state, added, changed, removed}`: newer `up` wins per record, moves are a union, tombstones respected, never negative stock left without a `correct` move; same file twice changes nothing. Rejects anything malformed without touching the state.
- `recipesFromKalender(json)` / `recipesToKalender(state)`: array or `{id:recipe}` in the `_mr_` shape; `steps` may be a string with line breaks.

## `OFF` (off.js)
`OFF.create({fetch, now, storage})` → `{lookup(code), search(text)}`.
- `lookup` → `{kind:'found',food,warnings}|{kind:'not_found'}|{kind:'unavailable',retryAfter}|{kind:'invalid',reason}|{kind:'offline'}`.
- URL `https://world.openfoodfacts.org/api/v3/product/<code>?fields=code,product_name,product_name_de,product_name_en,brands,quantity,product_quantity,product_quantity_unit,serving_size,nutriments,nutrition_data_per,allergens_tags,last_modified_t`. Verified live 2026-12-24 from github.io (CORS is open). Found = HTTP 200 and `status` starting with "success" and `product`. Not found = HTTP 404 with `result.id:"product_not_found"`. Any 429/5xx/other/HTML/timeout (8 s) = unavailable, never cached as a miss.
- Search `https://search.openfoodfacts.org/search?q=<text + ' countries:"en:austria"'>&page_size=20&langs=de,en&fields=…` (verified). Response `hits:[{code,brands:["xx:clever"],quantity,nutriments,product_name,product_name_de}]`. Strip quotes/colons and other query syntax from the user's text. Zero hits → once more without the country. Only on submit, never per keystroke.
- Own limits below the official ones (15 products, 10 searches a minute): 12 and 8. Same request in flight is shared. Hits are cached 7 days (max 200), confirmed misses 24 h. No custom headers (would cause a preflight).
- `fromOff`: name `product_name_de` → `product_name` → `product_name_en`; `per` = 'ml' when `product_quantity_unit`/quantity is a volume, else 'g'; values only from `*_100g`; numbers only, negative or > plausible (kcal>950, g>100) → null + warning; kcal missing but `energy-kj_100g` present → kcal = kJ/4.184 + warning; salt missing but sodium present → ×2.5; fat+carb+protein > 105 → warning; `quantity` → pack.
