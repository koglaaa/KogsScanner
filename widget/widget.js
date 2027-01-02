// Morrow Table on the Home Screen: Scan and the pages of the web app as links, with the shopping list and what goes off soon.
// The list is read from the person's own Google Sheet, which the web app fills by itself. Nothing here writes to it.
// Without that data every link still works.
const SHEET = "YOUR_SHEET_ID";
const APP = "https://koglaaa.github.io/morrow-table/nutrition/#";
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
const WARN = { light: "#8A4B00", dark: "#F0B45A" };
const PLACES = [
  ["shopping", "basket", "Shopping", "What to buy"], ["pantry", "jar", "Pantry", "What is at home"],
  ["cook", "cooking-pot", "Cook", "Recipes, portions"], ["receipt", "receipt", "Receipt", "Add to the pantry"],
  ["today", "fork-knife", "Today", "Log a meal"], ["week", "calendar-blank", "Week", "What you ate"],
];

// ---- data: column A of the tab "nutrition" holds {rev, at, len, parts}, then the text in pieces, each with "~" in front ----
const cells = async (from, to) => {
  const r = await connector.call("get_values", { spreadsheetId: SHEET, range: "nutrition!A" + from + ":A" + to });
  if (!r.data || typeof r.data !== "object" || !("range" in r.data)) throw new Error("Unexpected answer");
  return (Array.isArray(r.data.values) ? r.data.values : []).map(v => String((Array.isArray(v) && v[0]) || ""));
};
const rows = x => (x && typeof x === "object" ? Object.values(x).filter(r => r && typeof r === "object") : []);
const short = x => String(x).trim().slice(0, 60);
const pad = n => String(n).padStart(2, "0");
const ymd = (ms, days = 0) => { const d = new Date(ms); d.setDate(d.getDate() + days); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
const midnights = ms => [1, 2, 3].map(n => { const d = new Date(ms); d.setHours(24 * n, 0, 5, 0); return { at: d.getTime() }; });
const UNIT = { pc: "pcs", pack: "packs", portion: "portions" };
const ONE = { pc: "pc", pack: "pack", portion: "portion" };
const amount = (q, u) => !(q > 0) ? "" : (u === "g" || u === "ml") && q >= 1000
  ? Math.round(q / 10) / 100 + (u === "g" ? " kg" : " l") : Math.round(q * 100) / 100 + " " + ((q === 1 ? ONE : UNIT)[u] || u || "");

// What the widget shows of the saved file: open shopping items and stock with a near date.
function summary(state, now) {
  const left = {};
  for (const m of rows(state.moves)) if (Number.isFinite(m.q)) left[m.lotId] = (left[m.lotId] || 0) + m.q;
  const shop = rows(state.shop).filter(x => x.name && !x.bought && !x.checked).map(x => ({ n: short(x.name), a: amount(x.q, x.u) }));
  const lots = rows(state.lots).filter(x => x.name && left[x.id] > 0.0005);
  const until = ymd(now, 7);
  const dated = lots.filter(x => x.date && x.date.d && x.date.d <= until).sort((a, b) => a.date.d.localeCompare(b.date.d))
    .map(x => ({ n: short(x.name), d: x.date.d, by: x.date.kind === "use_by" }));
  return { shop: shop.slice(0, 25), toBuy: shop.length, dated: dated.slice(0, 15), atHome: lots.length };
}
// the same rule as in the web app: within 3 days, or past
const soon = ctx => (ctx.state.data ? ctx.state.data.dated.filter(x => x.d <= ymd(ctx.now, 3)) : []);

// ---- parts ----
const LEAD = { maxWidth: "infinity", frameAlign: "leading" };
const title = (font, height) => HStack({ spacing: 8, height, ...LEAD, padding: { leading: 4 } },
  mark(font), Text("Morrow Table", { font, weight: "semibold", lineLimit: 1 }));
const reload = () => Button({ action: "refresh", style: "plain", width: 32, height: 32, label: "Load the list again" },
  Icon("arrow-clockwise", { font: 17, color: GRAY, width: 32, height: 32, frameAlign: "trailing", padding: { trailing: 4 } }));
// The age is that of the last change the web app sent, so a phone that stopped sending shows.
const age = (ctx, width) => ctx.state.data && Text({ date: ctx.state.data.at, style: "relative" }, { font: 13, color: GRAY, lineLimit: 1, minScale: 0.7, width, textAlign: "trailing", frameAlign: "trailing", padding: { trailing: 4 } });
const changed = ctx => [Text("Changed", { font: 13, color: GRAY, lineLimit: 1 }), age(ctx, 84)];
const top = ctx => bare(ctx)
  ? HStack({ spacing: 8, height: 32, padding: { leading: 4 } }, ctx.state.data ? [mark(17), changed(ctx), Spacer()] : title(17, 32), reload())
  : HStack({ spacing: 4, height: 24 }, title(17, 24), changed(ctx));
const bars = (width, height) => Path({ d: BARS, width, height, fill: ON, accentable: true });
// Scan opens the camera; it starts by itself.
const scan = (width, height, words, font, flat) => Link(APP + "scan", { label: "Scan a barcode", width, height },
  (flat ? HStack : VStack)({ spacing: flat ? 16 : 8, width, height, background: TILE, cornerRadius: 16, color: ON },
    flat ? bars(110, height - 28) : bars(Math.min(width - 32, 230), height - 32 - font * 1.25),
    Text(words, { font, weight: "semibold", color: ON, lineLimit: 1 })));
const key = ([page, icon, word], width, height) => Link(APP + page, { label: word, width, height },
  VStack({ spacing: 1, width, height, padding: { bottom: 3 }, background: FIELD, cornerRadius: 12 },
    Icon(icon, { font: 17, color: GREEN, style: "fill" }), Text(word, { font: 13, weight: "semibold", lineLimit: 1 })));
// With nothing to list, or no data at all, the pages take the room of the list.
const bare = ctx => !ctx.state.data || (!ctx.state.data.shop.length && !soon(ctx).length);
const wide = (ctx, [page, icon, word, says], width, height) => {
  const data = ctx.state.data, now = data && (page === "shopping" ? "Nothing to buy" : page === "pantry" ? data.atHome + (data.atHome === 1 ? " item" : " items") + " at home" : null);
  return Link(APP + page, { width, height },
    VStack({ align: "leading", spacing: 6, width, height, padding: { horizontal: 12 }, frameAlign: "leading", background: FIELD, cornerRadius: 16 },
      HStack({ spacing: 6 }, Icon(icon, { font: 17, color: GREEN, style: "fill" }), Text(word, { font: 15, weight: "semibold", lineLimit: 1 })),
      Text(now || says, { font: 13, color: GRAY, lineLimit: 1 })));
};
const wides = (ctx, n, width, height) => {
  const w = (width - 8) / 2, h = (height - 8 * (n / 2 - 1)) / (n / 2);
  return VStack({ spacing: 8, width, height }, Array.from({ length: n / 2 }, (_, r) =>
    HStack({ spacing: 8 }, PLACES.slice(r * 2, r * 2 + 2).map(p => wide(ctx, p, w, h)))));
};
const keys = (n, columns, width, height) => {
  const lines = n / columns, w = (width - (columns > 3 ? 4 : 8) * (columns - 1)) / columns, h = (height - 8 * (lines - 1)) / lines, gap = columns > 3 ? 4 : 8;
  return VStack({ spacing: 8, width, height }, Array.from({ length: lines }, (_, r) =>
    HStack({ spacing: gap }, PLACES.slice(r * columns, (r + 1) * columns).map(p => key(p, w, h)))));
};
const when = (ctx, x) => {
  if (x.d < ymd(ctx.now)) return x.by ? "Use-by passed" : "Check date";
  if (x.d === ymd(ctx.now)) return "Today";
  return x.d === ymd(ctx.now, 1) ? "Tomorrow" : new Date(x.d + "T12:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric" });
};
const line = (height, page, icon, color, name, says) => Link(APP + page, { maxWidth: "infinity", height },
  HStack({ spacing: 8, height, ...LEAD, padding: { horizontal: 4 } }, Icon(icon, { font: 17, color, width: 20, style: "fill" }),
    Text(name, { font: 15, lineLimit: 1, ...LEAD }), says && Text(says, { font: 15, color, lineLimit: 1, fixedSize: true })));
const count = n => n + " to buy";
// First what goes off soon, then what to buy.
function list(ctx, brief) {
  const data = ctx.state.data, due = soon(ctx), small = ctx.family === "small", tall = { extraLarge: 38, extraWide: 42, large: 34 }[ctx.family] || 32;
  const calm = (icon, words) => VStack({ spacing: 8, ...FULL }, Icon(icon, { font: 17, color: GRAY }), Text(words, { font: 13, color: GRAY, lineLimit: 2, textAlign: "center" }));
  const rows = !data ? calm("basket", ctx.loadError ? "No list now" : "No list yet")
    : bare(ctx) ? calm("check", "Nothing to buy")
    : List({ id: "next", spacing: 0 },
      !brief && Header({ height: 32, padding: { leading: 4, trailing: 32 } },
        Text(count(data.toBuy) + (due.length ? ", " + due.length + " to use" : ""), { font: 15, weight: "semibold", lineLimit: 1, minScale: 0.7, ...LEAD })),
      due.map(x => line(tall, "pantry/dates", "clock", WARN, x.n, !small && when(ctx, x))),
      data.shop.map(x => line(tall, "shopping", "basket", GREEN, x.n, !small && x.a)));
  return brief ? rows : ZStack({ align: "topTrailing", ...FULL }, rows, reload());
}
// In the small sizes this button swaps the shortcuts for the list and back, always in the same place.
const swap = (ctx, width) => Button({ action: "flip", style: "plain", width, height: 32 },
  HStack({ spacing: 6, width, height: 32, padding: { horizontal: 10 }, background: FIELD, cornerRadius: 12 },
    mark(13), Text(ctx.state.data ? count(ctx.state.data.toBuy) : "List", { font: 13, weight: "semibold", lineLimit: 1, minScale: 0.8, ...LEAD }),
    Icon(ctx.state.open[ctx.family] ? "x" : "caret-right", { font: 17, color: GRAY, label: ctx.state.open[ctx.family] ? "Close the list" : "Open the list" })));

widget = {
  layout: 2,
  settings: {},
  initialState: { data: null, open: {} },
  refreshMinutes: 30,
  async load(ctx) {
    let got = await cells(1, 4);
    if (!got[0]) { ctx.state.data = null; return; }
    const meta = JSON.parse(got[0]);
    // 3 pieces stay well under the size of one answer; 7 answers hold a file of 900,000 characters
    for (let from = 5; from <= meta.parts + 1; from += 3) {
      if (from > 20) throw new Error("Too much data");
      got = got.concat(await cells(from, from + 2));
    }
    const text = got.slice(1, 1 + meta.parts).map(s => s.slice(1)).join("");
    if (text.length !== meta.len) throw new Error("Half written");
    const file = JSON.parse(text);
    if (!file || typeof file.state !== "object") throw new Error("Unexpected data");
    ctx.state.data = { at: Number(meta.at) || ctx.now, ...summary(file.state, ctx.now) };
  },
  timeline: ctx => midnights(ctx.now),
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
    flip(ctx) { ctx.state.open = { ...ctx.state.open, [ctx.family]: !ctx.state.open[ctx.family] }; },
  },
  leftOut: { small: ["refresh"], large: ["flip"], extraLarge: ["flip"] },
  render(ctx) {
    const root = { ...FULL, fullBleed: true, padding: 16, containerBackground: GROUND, color: INK, tint: GREEN };
    const w = ctx.width - 32, h = ctx.height - 32, small = ctx.family === "small";
    const listed = ctx.state.open[ctx.family];
    if (small) return VStack({ spacing: 8, ...root }, swap(ctx, w), listed ? list(ctx, true) : scan(w, h - 40, "Scan", 20));
    if (ctx.family === "medium") {
      const left = w - 170;
      if (listed) return VStack({ spacing: 8, ...root }, HStack({ spacing: 8 }, HStack({ spacing: 8, width: left, height: 32 }, reload(), age(ctx, left - 40)), swap(ctx, 162)), list(ctx, true));
      return HStack({ spacing: 8, ...root }, scan(left, h, "Scan", 17), VStack({ spacing: 8 }, swap(ctx, 162), keys(4, 2, 162, h - 40)));
    }
    if (ctx.family === "extraWide") {
      const half = (w - 32) / 2;
      return HStack({ spacing: 32, ...root }, VStack({ spacing: 8, width: half }, top(ctx), scan(half, h - (bare(ctx) ? 40 : 152), "Scan a barcode", 20), !bare(ctx) && keys(6, 3, half, 112)),
        VStack({ width: half, maxHeight: "infinity" }, bare(ctx) ? wides(ctx, 6, half, h) : list(ctx)));
    }
    const tall = ctx.family === "extraLarge", grid = tall ? 270 : 160;
    if (bare(ctx)) return VStack({ spacing: 8, ...root }, top(ctx), scan(w, h - grid - 48, "Scan a barcode", 17), wides(ctx, tall ? 6 : 4, w, grid));
    return VStack({ spacing: 8, ...root }, top(ctx), scan(w, tall ? 64 : 56, "Scan a barcode", 17, true),
      tall ? keys(6, 3, w, 112) : keys(4, 4, w, 52), list(ctx));
  },
  extraWide: ctx => widget.render(ctx),
};
