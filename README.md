# KogsScanner

A barcode scanner for supermarket products that runs in the phone's browser. Open the page, allow the camera, and hold a barcode inside the frame.

- Reads EAN-13, EAN-8 and UPC-A.
- Live camera, with a photo as the fallback.
- Scans are stored only in the browser of the device. Nothing is uploaded.

## Morrow Table (until 2026: KogsNutrition)

`nutrition/` is an app built around the scanner: scan a product, log it, put it in the pantry or on the shopping list, cook from recipes and keep track of the portions left.

- Product data comes from [Open Food Facts](https://world.openfoodfacts.org) (ODbL), basic foods from the USDA National Nutrient Database, Release 28 (public domain). Only the barcode or the search word is sent.
- Everything you enter stays in the browser of the device, unless you switch on sync with your own private Google Sheet. A backup file moves it to another device.
- How it works inside: [nutrition/ARCHITECTURE.md](nutrition/ARCHITECTURE.md).
- Tests: `node --test nutrition/tests/*.test.js` and, with Playwright and Chrome, `node nutrition/tests/e2e.js`.
- `sync/`: the Google Apps Script for that sheet, its setup notes and tests (`node --test sync/sync.test.js`).
- `widget/`: the source of the iPhone widget that opens the scanner.
- For each release, raise `VERSION` in `nutrition/sw.js`.

No build step: `index.html` is the whole app. To run it locally, serve the folder, for example with `python3 -m http.server`.

`zxing-reader.js` and `zxing-wasm-data.js` come from [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) 3.1.8 (MIT), which includes [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp) (Apache License 2.0).
