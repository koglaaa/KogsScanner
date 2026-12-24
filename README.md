# KogsScanner

A barcode scanner for supermarket products that runs in the phone's browser. Open the page, allow the camera, and hold a barcode inside the frame.

- Reads EAN-13, EAN-8 and UPC-A.
- Live camera, with a photo as the fallback.
- Scans are stored only in the browser of the device. Nothing is uploaded.

No build step: `index.html` is the whole app. To run it locally, serve the folder, for example with `python3 -m http.server`.

`zxing-reader.js` and `zxing-wasm-data.js` come from [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) 3.1.8 (MIT), which includes [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp) (Apache License 2.0).
