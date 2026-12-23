import { InputError } from "./input-error";
/** Colour conversion between HEX, RGB, HSL and OKLCH (CSS Color 4 maths). Reads the other notations of CSS as well. */

export interface Rgb {
  /** 0–255, may be fractional. */
  r: number;
  g: number;
  b: number;
  /** 0–1 */
  a: number;
}

export interface Hsl {
  /** 0–360 */
  h: number;
  /** 0–100 */
  s: number;
  /** 0–100 */
  l: number;
  a: number;
}

export interface Oklch {
  /** 0–1 */
  l: number;
  /** 0–~0.4 */
  c: number;
  /** 0–360 */
  h: number;
  a: number;
}

/** "other" is one that can be read but is not written: hwb(), lab(), lch(), oklab() and color(). */
export type ColorFormat = "hex" | "rgb" | "hsl" | "oklch" | "named" | "other";

export interface ParsedColor {
  rgb: Rgb;
  format: ColorFormat;
  /** False when a colour lies outside sRGB and had to be changed to fit. */
  inGamut: boolean;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

// --- sRGB <-> linear -------------------------------------------------------------------------

const toLinear = (c: number) => {
  const v = c / 255;
  return Math.abs(v) <= 0.04045 ? v / 12.92 : Math.sign(v) * ((Math.abs(v) + 0.055) / 1.055) ** 2.4;
};

const fromLinear = (v: number) => {
  const abs = Math.abs(v);
  return (abs <= 0.0031308 ? v * 12.92 : Math.sign(v) * (1.055 * abs ** (1 / 2.4) - 0.055)) * 255;
};

// --- OKLab (Björn Ottosson) ------------------------------------------------------------------

function linearToOklab(r: number, g: number, b: number): [number, number, number] {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToLinear(L: number, a: number, b: number): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function rgbToOklch(rgb: Rgb): Oklch {
  const [L, a, b] = linearToOklab(toLinear(rgb.r), toLinear(rgb.g), toLinear(rgb.b));
  const c = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  // Greys have no meaningful hue; report 0 rather than noise.
  return { l: L, c: c < 1e-5 ? 0 : c, h: c < 1e-5 ? 0 : h, a: rgb.a };
}

function oklchToRgbUnclipped(color: Oklch): [number, number, number] {
  const hr = (color.h * Math.PI) / 180;
  const [r, g, b] = oklabToLinear(color.l, color.c * Math.cos(hr), color.c * Math.sin(hr));
  return [fromLinear(r), fromLinear(g), fromLinear(b)];
}

const EPSILON = 1; // in 0–255 units: one 8-bit step, so the rounded OKLCH this tool prints reads back as in gamut

function inSrgb([r, g, b]: [number, number, number]): boolean {
  return r >= -EPSILON && r <= 255 + EPSILON && g >= -EPSILON && g <= 255 + EPSILON && b >= -EPSILON && b <= 255 + EPSILON;
}

/**
 * Converts OKLCH to sRGB. Colours outside the sRGB gamut keep their lightness and hue and have their
 * chroma reduced until they fit, which is how browsers are meant to map them.
 */
export function oklchToRgb(color: Oklch): { rgb: Rgb; inGamut: boolean } {
  const l = clamp(color.l, 0, 1);
  const direct = oklchToRgbUnclipped({ ...color, l });
  if (inSrgb(direct)) {
    return { rgb: { r: clamp(direct[0], 0, 255), g: clamp(direct[1], 0, 255), b: clamp(direct[2], 0, 255), a: color.a }, inGamut: true };
  }
  let low = 0;
  let high = color.c;
  for (let i = 0; i < 32; i++) {
    const mid = (low + high) / 2;
    if (inSrgb(oklchToRgbUnclipped({ ...color, l, c: mid }))) low = mid;
    else high = mid;
  }
  const mapped = oklchToRgbUnclipped({ ...color, l, c: low });
  return { rgb: { r: clamp(mapped[0], 0, 255), g: clamp(mapped[1], 0, 255), b: clamp(mapped[2], 0, 255), a: color.a }, inGamut: false };
}

type Triple = [number, number, number];
const through = (rows: [Triple, Triple, Triple], [x, y, z]: Triple) => rows.map(([a, b, c]) => a * x + b * y + c * z) as Triple;
const polar = (l: number, x: number, y: number, a: number): Oklch => ({ l, c: Math.hypot(x, y), h: (Math.atan2(y, x) * 180) / Math.PI, a });

/** The matrices of CSS Color 4: Lab has the white of D50, everything else here that of D65. */
const D50_TO_D65: [Triple, Triple, Triple] = [
  [0.955473421488075, -0.02309845494876471, 0.06325924320057072],
  [-0.0283697093338637, 1.0099953980813041, 0.021041441191917323],
  [0.012314014864481998, -0.020507649298898964, 1.330365926242124],
];
const XYZ_TO_SRGB: [Triple, Triple, Triple] = [
  [12831 / 3959, -329 / 214, -1974 / 3959],
  [-851781 / 878810, 1648619 / 878810, 36519 / 878810],
  [705 / 12673, -2585 / 12673, 705 / 667],
];
const P3_TO_XYZ: [Triple, Triple, Triple] = [
  [608311 / 1250200, 189793 / 714400, 198249 / 1000160],
  [35783 / 156275, 247089 / 357200, 198249 / 2500400],
  [0, 32229 / 714400, 5220557 / 5000800],
];

function labToLinear(l: number, a: number, b: number): Triple {
  const [e, k] = [216 / 24389, 24389 / 27];
  const y = (l + 16) / 116;
  const [x, z] = [y + a / 500, y - b / 200].map((v) => (v ** 3 > e ? v ** 3 : (116 * v - 16) / k));
  return through(XYZ_TO_SRGB, through(D50_TO_D65, [(x * 0.3457) / 0.3585, l > 8 ? y ** 3 : l / k, (z * 0.2958) / 0.3585]));
}

/** Any colour in linear sRGB, also one that lies outside of it. */
const fitted = (linear: Triple, a: number) => ({ ...oklchToRgb(polar(...linearToOklab(...linear), a)), format: "other" as const });

function hwbToRgb(hue: number, white: number, black: number, a: number): Rgb {
  const [w, k] = [clamp(white, 0, 100), clamp(black, 0, 100)];
  // White and black that make more than 100 % are a grey.
  const whole = Math.max(100, w + k);
  const pure = hslToRgb({ h: hue, s: 100, l: 50, a });
  const mixed = (v: number) => (v * (whole - w - k) + 255 * w) / whole;
  return { r: mixed(pure.r), g: mixed(pure.g), b: mixed(pure.b), a };
}

// --- HSL -------------------------------------------------------------------------------------

export function rgbToHsl(rgb: Rgb): Hsl {
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d > 1e-9) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: s * 100, l: l * 100, a: rgb.a };
}

export function hslToRgb(hsl: Hsl): Rgb {
  const h = ((hsl.h % 360) + 360) % 360;
  const s = clamp(hsl.s, 0, 100) / 100;
  const l = clamp(hsl.l, 0, 100) / 100;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return { r: f(0) * 255, g: f(8) * 255, b: f(4) * 255, a: hsl.a };
}

// --- Parsing ---------------------------------------------------------------------------------

/** The 148 names of CSS. */
const NAMED = new Map(
  (
    "aliceblue=f0f8ff antiquewhite=faebd7 aqua=00ffff aquamarine=7fffd4 azure=f0ffff beige=f5f5dc bisque=ffe4c4 black=000000 blanchedalmond=ffebcd " +
    "blue=0000ff blueviolet=8a2be2 brown=a52a2a burlywood=deb887 cadetblue=5f9ea0 chartreuse=7fff00 chocolate=d2691e coral=ff7f50 cornflowerblue=6495ed " +
    "cornsilk=fff8dc crimson=dc143c cyan=00ffff darkblue=00008b darkcyan=008b8b darkgoldenrod=b8860b darkgray=a9a9a9 darkgreen=006400 darkgrey=a9a9a9 " +
    "darkkhaki=bdb76b darkmagenta=8b008b darkolivegreen=556b2f darkorange=ff8c00 darkorchid=9932cc darkred=8b0000 darksalmon=e9967a darkseagreen=8fbc8f " +
    "darkslateblue=483d8b darkslategray=2f4f4f darkslategrey=2f4f4f darkturquoise=00ced1 darkviolet=9400d3 deeppink=ff1493 deepskyblue=00bfff " +
    "dimgray=696969 dimgrey=696969 dodgerblue=1e90ff firebrick=b22222 floralwhite=fffaf0 forestgreen=228b22 fuchsia=ff00ff gainsboro=dcdcdc " +
    "ghostwhite=f8f8ff gold=ffd700 goldenrod=daa520 gray=808080 green=008000 greenyellow=adff2f grey=808080 honeydew=f0fff0 hotpink=ff69b4 indianred=cd5c5c " +
    "indigo=4b0082 ivory=fffff0 khaki=f0e68c lavender=e6e6fa lavenderblush=fff0f5 lawngreen=7cfc00 lemonchiffon=fffacd lightblue=add8e6 lightcoral=f08080 " +
    "lightcyan=e0ffff lightgoldenrodyellow=fafad2 lightgray=d3d3d3 lightgreen=90ee90 lightgrey=d3d3d3 lightpink=ffb6c1 lightsalmon=ffa07a " +
    "lightseagreen=20b2aa lightskyblue=87cefa lightslategray=778899 lightslategrey=778899 lightsteelblue=b0c4de lightyellow=ffffe0 lime=00ff00 " +
    "limegreen=32cd32 linen=faf0e6 magenta=ff00ff maroon=800000 mediumaquamarine=66cdaa mediumblue=0000cd mediumorchid=ba55d3 mediumpurple=9370db " +
    "mediumseagreen=3cb371 mediumslateblue=7b68ee mediumspringgreen=00fa9a mediumturquoise=48d1cc mediumvioletred=c71585 midnightblue=191970 " +
    "mintcream=f5fffa mistyrose=ffe4e1 moccasin=ffe4b5 navajowhite=ffdead navy=000080 oldlace=fdf5e6 olive=808000 olivedrab=6b8e23 orange=ffa500 " +
    "orangered=ff4500 orchid=da70d6 palegoldenrod=eee8aa palegreen=98fb98 paleturquoise=afeeee palevioletred=db7093 papayawhip=ffefd5 peachpuff=ffdab9 " +
    "peru=cd853f pink=ffc0cb plum=dda0dd powderblue=b0e0e6 purple=800080 rebeccapurple=663399 red=ff0000 rosybrown=bc8f8f royalblue=4169e1 " +
    "saddlebrown=8b4513 salmon=fa8072 sandybrown=f4a460 seagreen=2e8b57 seashell=fff5ee sienna=a0522d silver=c0c0c0 skyblue=87ceeb slateblue=6a5acd " +
    "slategray=708090 slategrey=708090 snow=fffafa springgreen=00ff7f steelblue=4682b4 tan=d2b48c teal=008080 thistle=d8bfd8 tomato=ff6347 turquoise=40e0d0 " +
    "violet=ee82ee wheat=f5deb3 white=ffffff whitesmoke=f5f5f5 yellow=ffff00 yellowgreen=9acd32"
  )
    .split(" ")
    .map((pair) => pair.split("=") as [string, string]),
);
export const colorNames = (): string[] => [...NAMED.keys()];

/** The name CSS has for exactly this colour, if there is one. */
export function nameOfColor(rgb: Rgb): string | null {
  if (rgb.a < 1) return null;
  const hex = formatHex(rgb).slice(1);
  return [...NAMED].find(([, value]) => value === hex)?.[0] ?? null;
}

export class ColorParseError extends InputError {}

function parseNumber(token: string, percentScale: number): number {
  if (token === "none") return 0;
  const value = parseFloat(token);
  if (Number.isNaN(value)) throw new ColorParseError("“{token}” is not a number.", { token });
  return token.trim().endsWith("%") ? (value / 100) * percentScale : value;
}

function parseAlpha(token: string | undefined): number {
  if (token === undefined) return 1;
  return clamp(parseNumber(token, 1), 0, 1);
}

function parseHue(token: string): number {
  if (token === "none") return 0;
  const value = parseFloat(token);
  if (Number.isNaN(value)) throw new ColorParseError("“{token}” is not an angle.", { token });
  const t = token.trim().toLowerCase();
  if (t.endsWith("grad")) return value * 0.9;
  if (t.endsWith("rad")) return (value * 180) / Math.PI;
  if (t.endsWith("turn")) return value * 360;
  return value;
}

function hexToRgb(hex: string): Rgb | null {
  const h = hex.toLowerCase();
  if (!/^[0-9a-f]+$/.test(h)) return null;
  if (h.length === 3 || h.length === 4) {
    const [r, g, b, a] = Array.from(h, (c) => parseInt(c + c, 16));
    return { r, g, b, a: a === undefined ? 1 : a / 255 };
  }
  if (h.length === 6 || h.length === 8) {
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
    };
  }
  return null;
}

/** Splits `fn(a, b, c / d)` or `fn(a b c / d)` into its arguments and optional alpha. */
function functionArgs(body: string): { args: string[]; alpha?: string } {
  const [main, alphaPart] = body.split("/");
  const args = main.trim().split(/[\s,]+/).filter(Boolean);
  if (alphaPart !== undefined) return { args, alpha: alphaPart.trim() };
  if (args.length === 4) return { args: args.slice(0, 3), alpha: args[3] };
  return { args };
}

/** Parses any of: `#rgb`, `#rrggbb[aa]`, `rgb()`, `hsl()`, `hwb()`, `oklch()`, `oklab()`, `lab()`, `lch()`, `color()`, bare `r, g, b`, or a CSS colour name. */
export function parseColor(input: string): ParsedColor {
  const text = input.trim().toLowerCase().replace(/;$/, "");
  if (text === "") throw new ColorParseError("Enter a colour.");
  if (text === "transparent") return { rgb: { r: 0, g: 0, b: 0, a: 0 }, format: "named", inGamut: true };
  const named = hexToRgb(NAMED.get(text) ?? "");
  if (named) return { rgb: named, format: "named", inGamut: true };
  const hexMatch = /^(?:#|0x)?([0-9a-f]{3,8})$/.exec(text);
  if (hexMatch && (text.startsWith("#") || text.startsWith("0x") || [3, 6, 8].includes(hexMatch[1].length))) {
    const rgb = hexToRgb(hexMatch[1]);
    if (!rgb) throw new ColorParseError("A hex colour has 3, 4, 6 or 8 digits.");
    return { rgb, format: "hex", inGamut: true };
  }
  const fn = /^([a-z]+)\((.*)\)$/.exec(text);
  if (fn) {
    const [first, space] = (fn[1] === "color" && /^\s*([a-z][a-z\d-]*)\s/.exec(fn[2])) || ["", ""];
    const { args, alpha } = functionArgs(fn[2].slice(first.length));
    if (args.length !== 3) throw new ColorParseError("{fn}() needs three values, plus an optional alpha.", { fn: fn[1] });
    const a = parseAlpha(alpha);
    switch (fn[1]) {
      case "rgb":
      case "rgba":
        return {
          rgb: { r: clamp(parseNumber(args[0], 255), 0, 255), g: clamp(parseNumber(args[1], 255), 0, 255), b: clamp(parseNumber(args[2], 255), 0, 255), a },
          format: "rgb",
          inGamut: true,
        };
      case "hsl":
      case "hsla":
        return { rgb: hslToRgb({ h: parseHue(args[0]), s: parseNumber(args[1], 100), l: parseNumber(args[2], 100), a }), format: "hsl", inGamut: true };
      case "oklch": {
        const l = clamp(parseNumber(args[0], 1), 0, 1);
        const c = Math.max(0, parseNumber(args[1], 0.4));
        const { rgb, inGamut } = oklchToRgb({ l, c, h: parseHue(args[2]), a });
        return { rgb, format: "oklch", inGamut };
      }
      case "hwb":
        return { rgb: hwbToRgb(parseHue(args[0]), parseNumber(args[1], 100), parseNumber(args[2], 100), a), format: "other", inGamut: true };
      case "oklab":
        return { ...oklchToRgb(polar(clamp(parseNumber(args[0], 1), 0, 1), parseNumber(args[1], 0.4), parseNumber(args[2], 0.4), a)), format: "other" };
      case "lab":
        return fitted(labToLinear(clamp(parseNumber(args[0], 100), 0, 100), parseNumber(args[1], 125), parseNumber(args[2], 125)), a);
      case "lch": {
        const [c, h] = [Math.max(0, parseNumber(args[1], 150)), (parseHue(args[2]) * Math.PI) / 180];
        return fitted(labToLinear(clamp(parseNumber(args[0], 100), 0, 100), c * Math.cos(h), c * Math.sin(h)), a);
      }
      case "color": {
        const values = args.map((arg) => parseNumber(arg, 1)) as Triple;
        if (space === "srgb-linear") return fitted(values, a);
        const linear = values.map((value) => Math.sign(value) * toLinear(Math.abs(value) * 255)) as Triple;
        if (space === "srgb") return fitted(linear, a);
        if (space === "display-p3") return fitted(through(XYZ_TO_SRGB, through(P3_TO_XYZ, linear)), a);
        throw new ColorParseError("Of the colour spaces for color() this tool reads srgb, srgb-linear and display-p3.");
      }
      default:
        throw new ColorParseError("{fn}() is not supported. Use hex, rgb(), hsl() or oklch().", { fn: fn[1] });
    }
  }
  const bare = text.split(/[\s,]+/).filter(Boolean);
  if (bare.length === 3 && bare.every((t) => /^\d+(\.\d+)?$/.test(t))) {
    const [r, g, b] = bare.map(Number);
    if (r <= 255 && g <= 255 && b <= 255) return { rgb: { r, g, b, a: 1 }, format: "rgb", inGamut: true };
  }
  throw new ColorParseError("Could not read that colour. Try #1e90ff, rgb(30 144 255), hsl(210 100% 56%) or oklch(0.65 0.19 252).");
}

// --- Formatting ------------------------------------------------------------------------------

const round = (v: number, places: number) => {
  const f = 10 ** places;
  const r = Math.round(v * f) / f;
  return Object.is(r, -0) ? 0 : r;
};

/** To whole steps of a channel. A half that comes out of a calculation as 25.4999999999 is still a half. */
const step = (v: number) => Math.round(clamp(v, 0, 255) + 1e-9);
const byteHex = (v: number) => step(v).toString(16).padStart(2, "0");

export function formatHex(rgb: Rgb, uppercase = false): string {
  let out = `#${byteHex(rgb.r)}${byteHex(rgb.g)}${byteHex(rgb.b)}`;
  if (rgb.a < 1) out += byteHex(rgb.a * 255);
  return uppercase ? out.toUpperCase() : out;
}

const alphaSuffix = (a: number) => (a < 1 ? ` / ${round(a, 3)}` : "");

export function formatRgb(rgb: Rgb, legacy = false): string {
  const [r, g, b] = [rgb.r, rgb.g, rgb.b].map(step);
  if (legacy) return rgb.a < 1 ? `rgba(${r}, ${g}, ${b}, ${round(rgb.a, 3)})` : `rgb(${r}, ${g}, ${b})`;
  return `rgb(${r} ${g} ${b}${alphaSuffix(rgb.a)})`;
}

export function formatHsl(hsl: Hsl, legacy = false): string {
  const h = round(hsl.h, 1) % 360;
  const s = round(hsl.s, 1);
  const l = round(hsl.l, 1);
  if (legacy) return hsl.a < 1 ? `hsla(${h}, ${s}%, ${l}%, ${round(hsl.a, 3)})` : `hsl(${h}, ${s}%, ${l}%)`;
  return `hsl(${h} ${s}% ${l}%${alphaSuffix(hsl.a)})`;
}

export function formatOklch(color: Oklch, digits = 4): string {
  return `oklch(${round(color.l, digits)} ${round(color.c, digits)} ${round(color.h, digits - 2) % 360}${alphaSuffix(color.a)})`;
}
/** Four digits are enough for nearly every colour. The few that would come back as a neighbour get more. */
function exactOklch(rgb: Rgb, color: Oklch): string {
  const wanted = formatHex(rgb);
  const digits = [4, 5, 6].find((count) => formatHex(oklchToRgb({ l: round(color.l, count), c: round(color.c, count), h: round(color.h, count - 2), a: color.a }).rgb) === wanted);
  return formatOklch(color, digits);
}

/** WCAG 2 relative luminance of an opaque colour. */
export function luminance(rgb: Rgb): number {
  return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
}

/** WCAG 2 contrast ratio, from 1 to 21. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export interface ColorSummary {
  rgb: Rgb;
  hsl: Hsl;
  oklch: Oklch;
  hex: string;
  rgbText: string;
  hslText: string;
  oklchText: string;
  contrastOnWhite: number;
  contrastOnBlack: number;
}

export function summarizeColor(rgb: Rgb): ColorSummary {
  const hsl = rgbToHsl(rgb);
  const oklch = rgbToOklch(rgb);
  const opaque = { ...rgb, a: 1 };
  return {
    rgb,
    hsl,
    oklch,
    hex: formatHex(rgb),
    rgbText: formatRgb(rgb),
    hslText: formatHsl(hsl),
    oklchText: exactOklch(rgb, oklch),
    contrastOnWhite: contrastRatio(opaque, { r: 255, g: 255, b: 255, a: 1 }),
    contrastOnBlack: contrastRatio(opaque, { r: 0, g: 0, b: 0, a: 1 }),
  };
}
