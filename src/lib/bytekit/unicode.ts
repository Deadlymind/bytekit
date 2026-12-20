/** Unicode escape sequences: `\uXXXX`, `\u{…}`, `U+XXXX`, UTF-8 bytes and friends. */

import { fromHex, utf8Encode } from "./bytes";

export type UnicodeFormat = "js" | "es6" | "python" | "codepoints" | "css" | "utf8-escape" | "utf8-hex" | "utf16-hex";

export const UNICODE_FORMATS: { id: UnicodeFormat; label: string; example: string }[] = [
  { id: "js", label: "\\uXXXX (JavaScript, JSON, Java, C#)", example: "\\u2713" },
  { id: "es6", label: "\\u{X} (ES2015+, Rust, Swift)", example: "\\u{1F600}" },
  { id: "python", label: "\\uXXXX / \\UXXXXXXXX (Python, C)", example: "\\U0001F600" },
  { id: "codepoints", label: "U+XXXX code points", example: "U+2713" },
  { id: "css", label: "CSS escapes", example: "\\2713 " },
  { id: "utf8-escape", label: "\\xXX UTF-8 bytes", example: "\\xE2\\x9C\\x93" },
  { id: "utf8-hex", label: "UTF-8 bytes as hex", example: "e2 9c 93" },
  { id: "utf16-hex", label: "UTF-16 code units as hex", example: "d83d de00" },
];

const hex = (n: number, width: number, upper = true) => {
  const s = n.toString(16).padStart(width, "0");
  return upper ? s.toUpperCase() : s;
};

export interface UnicodeEncodeOptions {
  /** Leave printable ASCII as it is and escape only the rest. Ignored by the list formats. */
  keepAscii?: boolean;
  lowercase?: boolean;
}

export function unicodeEncode(text: string, format: UnicodeFormat, options: UnicodeEncodeOptions = {}): string {
  const keepAscii = options.keepAscii ?? true;
  const upper = !options.lowercase;
  switch (format) {
    case "codepoints":
      return Array.from(text, (c) => `U+${hex(c.codePointAt(0)!, 4)}`).join(" ");
    case "utf8-hex":
      return Array.from(utf8Encode(text), (b) => hex(b, 2, upper)).join(" ");
    case "utf16-hex": {
      const units: string[] = [];
      for (let i = 0; i < text.length; i++) units.push(hex(text.charCodeAt(i), 4, upper));
      return units.join(" ");
    }
    default:
      break;
  }
  let out = "";
  for (const char of text) {
    const code = char.codePointAt(0)!;
    const printableAscii = code >= 32 && code < 127;
    if (keepAscii && (printableAscii || code === 10 || code === 13 || code === 9) && !(code === 92)) {
      out += char;
      continue;
    }
    if (keepAscii && code === 92) {
      out += format === "css" ? "\\5C " : "\\\\";
      continue;
    }
    switch (format) {
      case "js":
        if (code > 0xffff) out += `\\u${hex(char.charCodeAt(0), 4, upper)}\\u${hex(char.charCodeAt(1), 4, upper)}`;
        else out += `\\u${hex(code, 4, upper)}`;
        break;
      case "es6":
        out += `\\u{${hex(code, 1, upper)}}`;
        break;
      case "python":
        out += code > 0xffff ? `\\U${hex(code, 8, upper)}` : `\\u${hex(code, 4, upper)}`;
        break;
      case "css":
        out += `\\${hex(code, 1, upper)} `;
        break;
      case "utf8-escape":
        for (const byte of utf8Encode(char)) out += `\\x${hex(byte, 2, upper)}`;
        break;
    }
  }
  return out;
}

function decodeBytesLenient(bytes: number[]): string {
  const array = Uint8Array.from(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(array);
  } catch {
    // Not UTF-8: read each \xXX as one character, as JavaScript does.
    let out = "";
    for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.slice(i, i + 8192));
    return out;
  }
}

export interface UnicodeDecodeResult {
  text: string;
  /** Number of escape sequences that were turned into characters. */
  decoded: number;
}

const SIMPLE_ESCAPES: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", "0": "\0", "\\": "\\", "'": "'", '"': '"', "/": "/" };

/**
 * Decodes escape sequences mixed into ordinary text: `\uXXXX` (pairing surrogates), `\u{X}`,
 * `\UXXXXXXXX`, `\xXX` (runs are read as UTF-8 when they form valid UTF-8), `U+XXXX`, and the
 * single-character escapes `\n \r \t \\`.
 */
export function unicodeDecode(input: string): UnicodeDecodeResult {
  let decoded = 0;
  // Code points written as a space-separated list ("U+0048 U+0069") should not keep their separators.
  let text = input;
  if (/^\s*(?:U\+[0-9a-fA-F]{1,6}[\s,;]*)+$/.test(input)) {
    // Short forms such as U+48 are padded so the pattern below reads them.
    text = input.replace(/[\s,;]+/g, "").replace(/U\+([0-9a-fA-F]{1,3})(?![0-9a-fA-F])/g, (_, h: string) => `U+${h.padStart(4, "0")}`);
  }
  const pattern = /((?:\\x[0-9a-fA-F]{2})+)|\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})|\\U([0-9a-fA-F]{8})|U\+([0-9a-fA-F]{4,6})|\\([nrtbfv0\\'"/])/g;
  let out = text.replace(pattern, (match, bytesRun: string, braced: string, four: string, eight: string, plus: string, simple: string) => {
    decoded++;
    if (bytesRun) {
      const bytes: number[] = [];
      for (let i = 0; i < bytesRun.length; i += 4) bytes.push(parseInt(bytesRun.slice(i + 2, i + 4), 16));
      return decodeBytesLenient(bytes);
    }
    if (four) return String.fromCharCode(parseInt(four, 16));
    if (simple) return SIMPLE_ESCAPES[simple];
    const code = parseInt(braced ?? eight ?? plus, 16);
    if (code > 0x10ffff) {
      decoded--;
      return match;
    }
    return String.fromCodePoint(code);
  });
  // Unpaired surrogates left by a truncated pair cannot be shown; make them visible instead.
  if (out.toWellFormed) out = out.toWellFormed();
  return { text: out, decoded };
}

/** Decodes a hex dump of UTF-8 bytes or UTF-16 code units. Returns null when the input is not hex. */
export function decodeHexDump(input: string, encoding: "utf-8" | "utf-16"): string | null {
  if (input.trim() === "") return "";
  if (encoding === "utf-8") {
    const bytes = fromHex(input.replace(/\\x/gi, " "));
    if (!bytes) return null;
    return new TextDecoder("utf-8").decode(bytes);
  }
  const tokens = input.trim().split(/[\s,]+/).map((t) => t.replace(/^(0x|\\u)/i, ""));
  if (tokens.some((t) => !/^[0-9a-fA-F]{1,4}$/.test(t))) return null;
  let text = "";
  for (let i = 0; i < tokens.length; i += 8192) text += String.fromCharCode(...tokens.slice(i, i + 8192).map((t) => parseInt(t, 16)));
  return text.toWellFormed ? text.toWellFormed() : text;
}

export interface CodePointInfo {
  char: string;
  codePoint: number;
  /** `U+XXXX` */
  notation: string;
  utf8: string;
  utf16: string;
  /** Rough class, good enough to explain why a character might be invisible. */
  category: string;
}

export function categorize(code: number): string {
  if (code === 0xfeff) return "Byte order mark / zero-width no-break space";
  if (code === 0x200b) return "Zero-width space";
  if (code === 0x200c) return "Zero-width non-joiner";
  if (code === 0x200d) return "Zero-width joiner";
  if (code === 0x2060) return "Word joiner";
  if (code === 0x00a0) return "No-break space";
  if (code === 0x00ad) return "Soft hyphen";
  if (code === 0x202f) return "Narrow no-break space";
  if (code === 0x3000) return "Ideographic space";
  if (code === 9) return "Tab";
  if (code === 10) return "Line feed (LF)";
  if (code === 13) return "Carriage return (CR)";
  if (code === 32) return "Space";
  if (code < 32 || (code >= 127 && code < 160)) return "Control character";
  if ((code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069) || code === 0x200e || code === 0x200f || code === 0x061c) return "Bidirectional control";
  if (code >= 0x2000 && code <= 0x200a) return "Typographic space";
  if (code === 0x2028) return "Line separator";
  if (code === 0x2029) return "Paragraph separator";
  if (code >= 0xfe00 && code <= 0xfe0f) return "Variation selector";
  if (code >= 0xe0000 && code <= 0xe007f) return "Tag character";
  if (code >= 0xd800 && code <= 0xdfff) return "Lone surrogate";
  if (code >= 0xe000 && code <= 0xf8ff) return "Private use";
  if (code >= 0x300 && code <= 0x36f) return "Combining mark";
  if (code < 127) {
    if (code >= 48 && code <= 57) return "Digit";
    if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) return "Latin letter";
    return "ASCII punctuation";
  }
  if (code >= 0x1f000 && code <= 0x1faff) return "Emoji or pictograph";
  if (code >= 0x2600 && code <= 0x27bf) return "Symbol";
  if (code > 0xffff) return "Supplementary plane";
  return "Character";
}

/** Per-character breakdown for the first `limit` code points. */
export function describeCodePoints(text: string, limit = 200): CodePointInfo[] {
  const out: CodePointInfo[] = [];
  for (const char of text) {
    if (out.length >= limit) break;
    const code = char.codePointAt(0)!;
    const units: string[] = [];
    for (let i = 0; i < char.length; i++) units.push(hex(char.charCodeAt(i), 4));
    out.push({
      char,
      codePoint: code,
      notation: `U+${hex(code, 4)}`,
      utf8: code >= 0xd800 && code <= 0xdfff ? "—" : Array.from(utf8Encode(char), (b) => hex(b, 2)).join(" "),
      utf16: units.join(" "),
      category: categorize(code),
    });
  }
  return out;
}
