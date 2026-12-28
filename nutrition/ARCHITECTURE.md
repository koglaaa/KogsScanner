# Morrow Table (technical name KogsNutrition): architecture and contract

Goal: scan a product, see what it is, then log it, put it in the pantry or on the shopping list; cook from recipes; always know what is left.
Loop: scan → food → diary / pantry / shopping → recipe → cooked portions → diary.

**In scope:** barcode + text lookup, own foods, diary, pantry with dates, recipes, cook mode, leftovers, shopping with purchases, start questionnaire, in-app hints, week figures, backup file with merge.
**Out of scope here:** the calendar (Morrow owns appointments and cooking blocks), push messages, gym, servers of our own.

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
| `tests/*.test.js` | `node --test nutrition/tests/*.test.js` |
| `tests/*.e2e.js` | Playwright: `basics` (first questions, backup, PDF receipts, offline, small screens), `today`, `store`, `cook`, `scan` (phone pages), `two` (phone and computer live), `whole` (three complete stories). `devices.js` starts the devices, `live-server.js` stands in for Firebase and Drive |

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
  - `shop.add {items:[…]}` (merges with an open item of the same food/name and compatible unit) · `shop.edit {itemId,…}` · `shop.check {itemId,checked}` (no stock change) · `shop.buy {itemId|null, name, foodId|null, q,u, cents?,store?,d, stock?:{loc,date}}` · `shop.del {itemId}` · `shop.clear {}` removes bought ones · `shop.clearAll {}` removes every shopping-list row only; the UI previews counts, confirms, and offers synced Undo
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

## Receipts (added 24.12.2026)
A receipt fills the pantry and the spending in one step. Three ways in, one list to confirm:
1. **PDF** from a shop or supermarket app: text is read in the browser with pdf.js (`../pdfjs/`, loaded only when needed). The file never leaves the device.
2. **Text** pasted from anywhere (for example iPhone Live Text on a paper receipt).
3. **Photo** of a receipt or of the groceries: read by the private Claude page "Receipt reader" (outside this repo). It gives a text that starts with `KN1 `, which is pasted here. This app itself never sends a picture anywhere.

### `receipt.js` (pure, global `Receipt`, also `module.exports`; uses KN)
- `linesFromItems(items)` turns pdf.js text items `[{str, transform, width}]` of one page into text lines: same baseline (tolerance) = one line, sorted by x, wide gaps become two or more spaces.
- `parse(text, {today})` → `{kind:'receipt'|'haul', store|null, d|null, time|null, total(cents)|null, items:[Item], diff(cents)|null, warnings:[]}`. `Item = {name, count, q|null, u|null, cents|null (after its discounts), food:bool, loc}`; `diff` = total − sum of items (0 = adds up).
  Handles: price at the line end with comma or point, optional EUR/€ and tax letter/number (A B C D 1 2 *); quantity lines before or after the name (`2 x 1,49`, `2 Stk x 1,49`, `0,532 kg x 2,99 EUR/kg`); weights printed in the name (`500G`, `1L`, `6x1,5L`, `10ER`); name on one line and price on the next; discounts (negative lines, `Rabatt`, `Aktion`, `-25%`, jö, `Minus`) go to the item above, or to the whole receipt when they follow a subtotal; Storno removes the item; Pfand/Einwegpfand stays as a non-food item; stops at SUMME/TOTAL/GESAMT/ZU ZAHLEN and ignores tax tables, payment, change, card, loyalty, address, UID, signature lines. Lines that look like items but cannot be read become a warning, never vanish silently. Never returns or stores card, loyalty or address data.
  Text beginning with `KN1 ` is the reader's JSON `{kind, store, d, time, total, items:[{name,count,q,u,price}]}` (prices in EUR): validated strictly (max 200 items, lengths, numbers), same result shape; malformed → KNError bad_input.
- `isFood(name)` / `guessLoc(name)`: small German word lists. Non-food (Sackerl, Pfand, Waschmittel, Gutschein, …) starts unticked for the pantry.
- `rid(parsed)` → stable id from store, date, time, total and the items, or null for a haul.
- `propose(state, parsed)` → rows `[{…item, key, stock:bool, foodId|null, food|null, amount:{q,u}, loc, itemId|null (open shopping item it settles), known:bool}]`: a remembered name (`marks`) wins, else saved food with the same name, else none. `amount` = count × known size, else pieces.

### Core additions
- New table `marks` `{id:'m:'+normalised receipt name, name, foodId|null, one:{q,u}|null (amount of ONE bought item), loc, stock:bool}`: what the user decided for a receipt name last time. Older saved data and older backups without `marks` stay valid.
- `buys` keep optional `rid` as the duplicate-detection key. New receipt purchases also carry `receiptId` (groups a distinct visit), source, printed total/time, attachment status, printed line name, and linked `lotId`. Old purchases group by `rid`; records without either id remain manual purchases. No new saved-data key is required.
- op `receipt.add {rid|null, receiptId?, total?, time?, source?, attachment?, kind, store, d, rows:[{name, cents|null, count, q, u, stock:bool, foodId|null, loc, date?, itemId|null, buyId?, mark?:bool}]}`: all or nothing. kind 'receipt': one buy per row, plus stock when `stock`; settles `itemId`; links a prior hand-entered purchase by `buyId`; throws `repeat` when `rid` is already there (unless `again:true`). A deliberate second import gets its own `receiptId` while retaining `rid`. kind 'haul': stock only, no buys. Writes the marks. Result `{receiptId, buys, lots}`.
- op `buy.del {buyId}` excludes a purchase from spending but retains its history; `buy.restore {buyId}` includes it again unless its receipt was reversed. `buy.edit {buyId, cents?, d?, store?, name?}` edits spending details only. `buy.correct {buyId, q, u, cents?}` changes the receipt quantity/price and adjusts remaining linked stock and the shopping-list contribution when possible; incompatible units or reductions beyond remaining stock fail explicitly.
- op `receipt.attachment {receiptId, status}` records `saved`, `failed`, or `none` on the receipt's buys. The original files stay in the local receipt-picture store; a retry is offered only while the original file is still available in memory.
- op `receipt.reverse {receiptId}` is durable and idempotent: excludes the receipt from spending, removes only remaining stock in linked lots, clears its shopping-list contribution, and retains the receipt rows/history. Past consumption and unrelated later list changes are not rewritten.
- Receipt history groups by `receiptId` with legacy `rid` fallback, supports search and line corrections, and preserves distinct repeat visits. Unknown units stay in review with a warning; unresolved prices, unreadable lines, and printed-total differences require review before saving. Week spending reports known prices separately from missing prices, counts distinct receipts separately from manual purchases, and counts shopping days independently.
- op `lot.link {lotId, foodId}`: gives stock without a food its food (units must fit: pieces stay pieces when the food has no piece weight; if it has a pack and the lot counts pieces, one piece = one pack, converted by moves with why 'correct').

### Standard items (rule from the user, 24.12.2026)
Receipts fill the pantry; barcodes are mainly for cooking. An item bought in **2 different purchases** (different receipts or days, not count 2 on one receipt) becomes a standard item by itself. Once it was scanned, barcode and nutrition values stay linked, so later receipts bring the values along without a new scan.
- `KN.standards(state)` → `[{key, name, foodId|null, food|null, times, last (ymd), one, loc, aisle}]`, most often bought first; derived from `buys` (group by foodId, else by normalised name; a mark joins a receipt name to its food), never stored as a flag. Non-food (mark `stock:false` or no stock and not food) is left out.
- `KN.standardFor(state, food)` → standard items without a food that may be this product, best first `[{…standard, score}]` (shared name parts, abbreviations such as "HAFERFL." ~ "Haferflocken", equal pack size), max 5. It only suggests; the link is always confirmed by a tap, because receipts shorten names.
- op `mark.link {name, foodId}`: remembers the food for this receipt name, and gives the food to all buys and all stock with that name that have none yet (same conversion rule as `lot.link`; stock whose units do not fit keeps its unit and is still linked). `mark.unlink {name}` only forgets it for the future.

## Departments, samples and look (24.12.2026, second update)
- `departments.js` (Depts): 13 departments in walking order; `of(aisle, ...names)` gives the chosen department, else a guess from the German or English name, else ''. Guessed when shown, never stored, so better rules reach old entries too. Old aisle names are translated. `place(d)` gives the storage place.
- `samples.js` (Samples): `foods()` and `recipes()` with fixed ids (`off:…`, `sample:…`). Values come from the Open Food Facts export of 24.12.2026 and USDA SR28. They are added only on a tap, as one undoable step; adding them twice replaces the same records.
- `receipt.add` rows may carry `printed`, the name on the receipt. If the name was corrected, a second mark with `as` = corrected name is kept, so the next receipt is recognised. `mark.link` also updates those marks.
- Look: neutral ground, rounded cards, the Morrow Table green (#187647), Georgia for page titles and the system font for the rest. Pastel discs (`.disc .t-<key>`) mark only departments and meals; tokens stand at the top of `style.css`. Solid icons are Phosphor Icons (MIT) in the sprite of `index.html`.

## Sync (off until an address and a key are entered)
- `sync.js` is a copy of the shared KRG Sync client; `views/syncing.js` holds settings, timing and the page More > Sync. Address and key live only in localStorage `kogsnutrition-sync`: never in the state, the backup file or this repository.
- `Store.merge` saves what came from elsewhere without undo; listeners get `remote = true`, and a redraw waits while someone is typing.
- Undo always saves `Sync.revert(…)`: tombstones, new dates and opposite stock moves, so other devices follow. Every new table must be added to `TABLES` in `sync.js` too.

## What the app learns about a product (24.12.2026, fourth update)
The groundwork for getting better with every purchase. One record per printed name in `marks` (synced and in the backup); names of one product hang together by `as` (corrected name) and `foodId` (barcode and values).
- Mark fields added: `pack:bool` + `unitFrom:'guess'|'me'` (what one bought item is), `one` + `sizeFrom:'receipt'|'me'` (what it holds), `shops:{shop: last day}`. Unknown fields survive older versions. A size that comes from the scanned food is not copied: the food's `pack` stays the source, so correcting it counts at once.
- Order for the unit: correction, else the guess `Depts.unit(name)`. Order for the size: printed on this receipt, correction, scanned pack, earlier receipt. A pack without a known size is never given a weight.
- Stock keeps the unit `pc` inside; lots carry `pack` and `unitFrom`, `P.lotUnit(lot)` gives the word. Lots without `pack` (older data) are guessed when shown.
- op `unit.set {lotId, pack, one|null}`: corrects all uncounted stock of the product and its marks. `mark.link` turns packs into g/ml when the scanned food has a pack size. `KN.product(state, name)` → `{name, foodId, code, size:{q,u,from}, unit:{pack,from}, names:[{name, shops}]}`.
- `standardFor` asks "Is this your …?" from the first purchase on, no longer from the second.
- Diary: `diary.add {recipeId, q, u:'portion'}` logs a portion of a recipe without touching stock; with cooked portions in stock the batch is used instead.
- Open: spending into Morrow Ledger. `buys` hold shop, day, cents after discounts, item name and `rid` (stable for duplicate detection), plus the visit-level `receiptId` and printed receipt total when known. Distinct visits can share a duplicate fingerprint without being merged in receipt history.

## Pictures of recipes (24.12.2026)
- `pictures.js` (Pictures): one small JPEG per recipe in IndexedDB `kogsnutrition-pictures`, outside the saved document, because localStorage holds only about 5 MB. Record `{id: recipe id, data, up}` or `{id, gone:true, up}`; the newer `up` wins. Never in the state, never in this repository.
- `shrink(file)` draws the photo anew: at most 720 px on the long side and 90,000 characters. That also drops the place and time of the photo and applies its rotation.
- Sync: a second client in `views/syncing.js`, app name `recipe-pictures`, so its own tab in the same sheet. It runs after the food data and cannot block it; on start, after a change, with "Sync now" and every five minutes. `sent` in `sync.js` spares loading all pictures at every start.
- Backup: top-level key `pictures` in the file; older versions ignore it.
- A deleted recipe keeps its picture until the next start (`tidy`), so that Undo brings both back.
- The picture area has the same height with and without a picture, so nothing moves.

## Review of 25.12.2026
- `receipt.add` gives the rows of a receipt ids made of `rid` and the printed name, so the same receipt entered on two devices is joined by the merge. For such a move with two contents the later one counts. `again:true`, and a receipt that was undone or deleted here before, get ids of their own.
- A saved record may refer to a food that was deleted (here or elsewhere). `knownFood` then gives null: the operation works, and the values stay unknown.
- `week` leaves out moves that were undone (`undo:<move>:<time>`).
- `profile.save` with only `backupAt` leaves `profile.up` as it is; a merge keeps the later `backupAt` and the later answers.
- `KN.matcher(query)` → `{words, test(...texts), ranges(text)}` is the one search for all lists; `P.mark(text, find)` marks what it found.
- Inside Morrow: `window.MORROW.plan`, or later `{say:'plan', plan}`, is a list `[{d, meal, name, recipeId?}]`. The Overview shows it as "Planned for today", only when there is something. It is shown, never logged.
- `Syncing.late()`: rounds have failed for a day, or never worked. The Overview then says so.

## Logo
`logo.webp`, `logo-dark.webp` and the icons are made smaller from the supplied Morrow Table files (logo library v3.0). Never redraw them; a new version replaces the files.

## Phone pages, live sync and photos (26.12.2026)
Below the phone width `views/phone.js` and `views/phone-*.js` draw their own pages (Today, Pantry, Scan, Cook, Shopping, Week); the computer keeps `views/*.js`. Both work on the same records and operations.
- **Live sync** `live.js`: Firebase Realtime Database over plain `fetch` and server-sent events, no SDK. One record of a table = one entry `u/<uid>/r/<table|id> = {s: server time, j: record as text}`. Settings in localStorage `kogsnutrition-live`, never in the state or a backup file. Setup: `../sync/SETUP.md`.
- **Way of a change:** `Store` saves and draws first, then the record goes to the outbox (saved on the device, survives a restart), then out. What comes in goes through `KN.mergeRecord`.
- **Merging is per field.** Foods, purchases, recipes, lots, diary and marks carry times per group of fields; two devices that change different fields of one record both keep their change. Bought amounts on a shopping line are kept per purchase (`g`), so what is open is always the sum minus what was bought. Stock is the sum of moves with fixed ids, so an operation that arrives twice counts once.
- **Undo** (`KN.restamp`) takes back only the fields that the undone step changed.
- `KN.repair` puts right what only shows when all pieces have arrived. It runs three seconds after the last delivery, never on a single record.
- A record that the database refuses is set aside and named on the Sync page; it does not hold up the others.
- **The sheet** (`sync.js`) stays as backup and as the slow way when live sync is off.
- **Photos** `photos.js`: the original in IndexedDB until it is in Drive, a small copy in the records' `media`. Upload through `../sync/Code.gs`; the id of the photo makes a repeated upload harmless. A photo deleted in Drive is uploaded again by a device that still has the original.
- **Inside Morrow** `host.js` passes requests through Morrow, which allows only the addresses of Firebase and the user's script. Meal plan (`plan.js`) and water go both ways; nothing is written before the first data of Morrow has arrived.
- **Plan my meals** `mealplan.js` (what to suggest, pure) and `views/phone-plan.js` (`#today/plan`): one draft for three ways, on the device only (`kogsnutrition-mealdraft`) until it is saved as `plan.set` operations. Dishes are handed to Morrow before the leftovers that need them. Not shown inside Morrow, which has its own planner.
- **Example data** `example.js` lives in memory only: while it is on, nothing is saved or sent.
