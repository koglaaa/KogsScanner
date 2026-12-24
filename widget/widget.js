// Opens the scanner of KogsNutrition in the browser; the camera starts by itself. In medium the Link covers the whole widget, up to 8 pt from its edge.
const SCANNER = "https://koglaaa.github.io/KogsScanner/nutrition/#scan";
// The look of KogsNutrition: white ground, soft green field, one green
const GROUND = { light: "#FFFFFF", dark: "#1B2320" }, INK = { light: "#1C2822", dark: "#EBF1EE" };
const GREEN = { light: "#237F39", dark: "#6FCF7C" }, ON = { light: "#FFFFFF", dark: "#0D1F12" }, FIELD = { light: "#E7F5E9", dark: "#22402A" };
const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
// A real EAN-13 pattern (9001234567896): 95 modules, 1 = black
const CODE = "10100011010100111011001100100110100001010001101010100111010100001000100100100011101001010000101";
const BARS = [...CODE.matchAll(/1+/g)].flatMap(r => {
  const a = r.index / 95, b = (r.index + r[0].length) / 95;
  return [["M", a, 0], ["L", b, 0], ["L", b, 1], ["L", a, 1], ["Z"]];
});
// What the scanner reads. Shown from large on.
const KINDS = [["EAN-13", "13 digits, most products"], ["EAN-8", "8 digits, small packs"], ["UPC-A", "12 digits, US products"]];
const code = (width, height) => ZStack({ align: "center", width, height, background: FIELD, cornerRadius: "concentric" },
  Path({ d: BARS, width: Math.min(width - 32, 210), height: height - 24, fill: GREEN, accentable: true }));
const pill = small => HStack({ spacing: 6, height: small ? 40 : 48, maxWidth: "infinity", background: GREEN, cornerRadius: small ? 20 : 24 },
    small ? null : Icon("camera", { font: 17, color: ON }),
    Text(small ? "Scan barcode" : "Scan a barcode", { font: small ? 15 : 20, weight: "semibold", color: ON, lineLimit: 1 }));
const button = small => Link(SCANNER, { maxWidth: "infinity", label: "Scan a barcode" }, pill(small));
const kinds = () => VStack({ align: "leading", spacing: 12, maxWidth: "infinity", frameAlign: "leading" },
  KINDS.map(([name, says]) => HStack({ spacing: 12, maxWidth: "infinity" },
    Text(name, { font: 17, weight: "semibold", width: 68, frameAlign: "leading", lineLimit: 1 }),
    Text(says, { font: 15, maxWidth: "infinity", frameAlign: "leading", lineLimit: 1 }))));

widget = {
  layout: 2,
  settings: {},
  initialState: {},
  render(ctx) {
    const root = { ...FULL, fullBleed: true, padding: 0, containerBackground: GROUND, color: INK, tint: GREEN };
    const h = ctx.height, small = ctx.family === "small";
    if (ctx.family === "extraWide") return HStack({ spacing: 0, ...root }, VStack({ width: ctx.width / 2, padding: { leading: 16, vertical: 16 } }, code(ctx.width / 2 - 16, h - 32)),
      VStack({ spacing: 24, ...FULL, padding: { leading: 32, trailing: 16, vertical: 16 } }, Spacer(), kinds(), Spacer(), button(false)));
    if (ctx.family === "medium") return ZStack({ align: "center", ...root }, VStack({ spacing: 0, ...FULL, padding: { top: 16 } }, code(ctx.width - 32, h - 92), Spacer()),
      Link(SCANNER, { label: "Scan a barcode", width: ctx.width - 16, height: h - 16 },
        VStack({ spacing: 0, width: ctx.width - 16, height: h - 16, padding: { horizontal: 8, bottom: 8 } }, Spacer(), pill(false))));
    const more = ctx.family === "large" || ctx.family === "extraLarge";
    return VStack({ spacing: 0, ...root }, VStack({ padding: { top: 16 } }, code(ctx.width - 32, h - (more ? 220 : 84))),
      more ? VStack({ height: 132, padding: { horizontal: 20 } }, kinds()) : Spacer({ minLength: 8 }),
      VStack({ padding: { horizontal: 16, bottom: 16 } }, button(small)));
  },
  extraWide: ctx => widget.render(ctx),
};
