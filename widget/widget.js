// Morrow Table on the Home Screen: Scan is the large tile, each other tile opens its page of the web app in the browser.
const APP = "https://koglaaa.github.io/KogsScanner/nutrition/#";
const PAPER = { light: "#FFFFFF", dark: "#15201B" }, GROUND = { linear: [PAPER, PAPER] };
const INK = { light: "#172633", dark: "#EBF1EE" }, GRAY = { light: "#4C5A66", dark: "#A9B8B0" };
const GREEN = { light: "#187647", dark: "#6FCB9A" }, FIELD = { light: "#E2F0E8", dark: "#22392E" };
const TILE = "#187647", ON = "#FFFFFF";
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
// A real EAN-13 pattern (9001234567896): 95 modules, 1 = bar
const CODE = "10100011010100111011001100100110100001010001101010100111010100001000100100100011101001010000101";
const BARS = [...CODE.matchAll(/1+/g)].flatMap(r => {
  const a = r.index / 95, b = (r.index + r[0].length) / 95;
  return [["M", a, 0], ["L", b, 0], ["L", b, 1], ["L", a, 1], ["Z"]];
});
// Placeholder until the logo of Morrow Table is supplied: an M in bold Palatino. To swap it, change only mark().
const M = [["M",1.0,0.0535],["L",1.0,0.0],["C",0.8878,0.0043,0.8878,0.0043,0.8761,0.0043],["C",0.8643,0.0043,0.8643,0.0043,0.7532,0.0],["C",0.7222,0.0999,0.7126,0.1302,0.7009,0.1635],["L",0.5053,0.7106],["L",0.3365,0.233],["C",0.3248,0.1997,0.3066,0.1476,0.2564,0.0],["L",0.1282,0.0043],["L",0.1229,0.0043],["L",0.1154,0.0043],["L",0.0908,0.0043],["L",0.0545,0.0029],["L",0.0,0.0],["L",0.0,0.0535],["L",0.0395,0.0579],["C",0.0887,0.0637,0.0897,0.0695,0.0908,0.1997],["L",0.0908,0.7902],["C",0.0897,0.9204,0.0887,0.9262,0.0395,0.932],["L",0.0,0.9363],["L",0.0,0.9899],["C",0.0705,0.987,0.0994,0.9855,0.1239,0.9855],["C",0.1485,0.9855,0.1752,0.987,0.2447,0.9899],["L",0.2447,0.9363],["L",0.2051,0.932],["C",0.156,0.9262,0.1538,0.9204,0.1538,0.7902],["L",0.1538,0.1867],["L",0.3996,0.8799],["C",0.4071,0.9016,0.4188,0.9363,0.438,1.0],["L",0.4744,1.0],["C",0.4947,0.9334,0.4989,0.919,0.5385,0.809],["L",0.7585,0.1881],["L",0.7585,0.7902],["C",0.7575,0.8784,0.7564,0.9016,0.7489,0.9117],["C",0.7425,0.9204,0.7329,0.9247,0.7073,0.9276],["L",0.6677,0.932],["L",0.6677,0.9899],["C",0.7575,0.987,0.7959,0.9855,0.8333,0.9855],["C",0.8718,0.9855,0.9092,0.987,1.0,0.9899],["L",1.0,0.932],["L",0.9605,0.9276],["C",0.9359,0.9247,0.9263,0.9219,0.9199,0.9132],["C",0.9113,0.9016,0.9103,0.8813,0.9092,0.7902],["L",0.9092,0.1997],["C",0.9103,0.0695,0.9113,0.0637,0.9605,0.0579],["Z"]];
const mark = height => Path({ d: M, width: height * 1.354, height, fill: GREEN });
const PLACES = [
  ["shopping", "basket", "Shopping", "What to buy"],
  ["pantry", "jar", "Pantry", "What is at home"],
  ["cook", "cooking-pot", "Cook", "Recipes, portions"],
  ["receipt", "receipt", "Receipt", "Into the pantry"],
  ["today", "fork-knife", "Today", "Log a meal"],
  ["week", "calendar-blank", "Week", "What you ate"],
];
const head = (font, height) => HStack({ spacing: 8, height, maxWidth: "infinity", frameAlign: "leading", padding: { leading: 4 } },
  mark(font), Text("Morrow Table", { font, weight: "semibold", lineLimit: 1 }));
// The large tile opens the scanner; the camera starts by itself.
const scan = (width, height, words, font) => Link(APP + "scan", { label: "Scan a barcode", width, height },
  VStack({ spacing: 8, width, height, background: TILE, cornerRadius: 16, color: ON },
    Path({ d: BARS, width: Math.min(width - 32, 230), height: height - 24 - 8 - font * 1.25, fill: ON, accentable: true }),
    Text(words, { font, weight: "semibold", color: ON, lineLimit: 1 })));
const key = ([page, icon, word, says], width, height, wide) => Link(APP + page, { label: word, width, height },
  wide
    ? VStack({ align: "leading", spacing: 6, width, height, padding: { horizontal: 12 }, frameAlign: "leading", background: FIELD, cornerRadius: 16 },
        HStack({ spacing: 6 }, Icon(icon, { font: 17, color: GREEN, style: "fill" }), Text(word, { font: 15, weight: "semibold", lineLimit: 1 })),
        Text(says, { font: 13, color: GRAY, lineLimit: 1 }))
    : VStack({ spacing: 3, width, height, background: FIELD, cornerRadius: 12 },
        Icon(icon, { font: 17, color: GREEN, style: "fill" }), Text(word, { font: 13, weight: "semibold", lineLimit: 1 })));
const keys = (n, width, height, wide) => {
  const rows = n / 2, w = (width - 8) / 2, h = (height - 8 * (rows - 1)) / rows;
  return VStack({ spacing: 8, width, height }, Array.from({ length: rows }, (_, r) =>
    HStack({ spacing: 8 }, PLACES.slice(r * 2, r * 2 + 2).map(p => key(p, w, h, wide)))));
};

widget = {
  layout: 2,
  settings: {},
  initialState: {},
  render(ctx) {
    const root = { ...FULL, fullBleed: true, padding: 16, containerBackground: GROUND, color: INK, tint: GREEN };
    const w = ctx.width - 32, h = ctx.height - 32;
    if (ctx.family === "small") return VStack({ spacing: 8, ...root }, head(13, 20), scan(w, h - 28, "Scan", 20));
    if (ctx.family === "medium") {
      const left = w - 170;
      return HStack({ spacing: 8, ...root }, scan(left, h, "Scan", 17),
        VStack({ spacing: 8 }, head(15, 22), keys(4, 162, h - 30, false)));
    }
    if (ctx.family === "extraWide") {
      const half = (w - 24) / 2;
      return HStack({ spacing: 24, ...root }, VStack({ spacing: 12 }, head(20, 26), scan(half, h - 38, "Scan a barcode", 20)), keys(6, half, h, true));
    }
    const tall = ctx.family === "extraLarge", grid = tall ? 270 : 168;
    return VStack({ spacing: 0, ...root }, head(17, 24), VStack({ padding: { vertical: 8 } }, scan(w, h - grid - 40, "Scan a barcode", 17)), keys(tall ? 6 : 4, w, grid, true));
  },
  extraWide: ctx => widget.render(ctx),
};
