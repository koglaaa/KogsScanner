# KRG Sync: hook-up notes

Status 24.12.2026: built into KogsNutrition (More > Sync), off until an address and a key are entered. Tested with made-up data. The client is `../nutrition/sync.js`.

Store: one private Google Sheet "KRG Sync", one tab per app (`nutrition`, later `gym`). `Code.gs` is the web app in front of it: key check, lock, revision check. Script access is limited to this one sheet (`@OnlyCurrentDoc`).
Device copy stays in localStorage, so the apps work offline. Merging is done by the app (`KN.mergeData`), not by the script.
Tests: `node --test sync.test.js` (runs the real Code.gs against a fake sheet and the real core.js).

## Setup by the owner of the sheet (about 5 minutes, once)
1. Open the sheet "KRG Sync" > Extensions > Apps Script, replace the text with `Code.gs`, save.
2. Choose `setup`, press Run, allow access. Google warns that the app isn't verified, because it is your own script: Advanced > Go to project.
3. Deploy > New deployment > Web app. Execute as: Me. Who has access: Anyone. Copy the address ending in /exec.
4. KogsNutrition > More > Sync, on each device: paste the address and the key from the tab "Key".
Later script changes: Deploy > Manage deployments > edit > New version (keeps the address).

## KogsNutrition
- CSP `connect-src` add `https://script.google.com https://script.googleusercontent.com`; load `sync.js` after `store.js`, add it to the sw.js cache; the service worker must not touch these two hosts.
- Address, key, last rev, last time: own localStorage key `kogsnutrition-sync`, never in the state or the backup file, never in the repo.
- `Store.merge(next)`: like `put(load(), next, false)`. Do not use `replace`, it is undoable.
- `Store.undo()` must save `Sync.revert(cur, undo.state, Date.now())` instead of the old state, otherwise undone things return with the next sync. Do this also when sync is off.
- `Store.wipe()`: disconnect sync first and say so, otherwise everything comes back.
- `Sync.create({url,key,app:'nutrition',fetch:(...a)=>fetch(...a),read:()=>Store.state,write:Store.merge,pack:s=>KN.exportData(s,Date.now()),merge:(s,f)=>KN.mergeData(s,f).state,load,save,onStatus})`
- Call `sync()`: on start, 1.5 s after a commit, on `visibilitychange` to visible and to hidden, on `online`, every 60 s while visible.
- Show one quiet line: "Synced 14:32", "Offline, will send later", or the error. Codes: offline, key, busy, damaged, error. An old backup reminder can go once sync is on.

## Workspace
- Declare the connector "Google Sheets" with only `get_values`. Watch `{spreadsheetId, range:'nutrition!A1:A400'}` with a refetch interval of 60 s and on focus.
- `Sync.decode(values)` gives `{rev, at, file}`; hand `file` to the same function that the backup import uses. On a thrown error keep the old data and retry once.
- Show the time of the last change. The workspace only reads. Spreadsheet id: setting in the db, not in the public code.

## Limits
Needs internet to pass a change on; iOS stops pages in the background, so an unsent change goes out when the app is opened again. For the same record changed on two devices the later change wins (device clocks). 400 rows hold about 18 million characters.
