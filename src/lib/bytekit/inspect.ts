/** Line-ending and encoding inspector: BOMs, CRLF versus LF, invisible characters. */

import { isValidUtf8 } from "./bytes";
import { categorize } from "./unicode";

export type Encoding = "ascii" | "utf-8" | "utf-16le" | "utf-16be" | "utf-32le" | "utf-32be" | "windows-1252" | "binary";

export const ENCODING_LABELS: Record<Encoding, string> = {
  ascii: "ASCII (also valid UTF-8)",
  "utf-8": "UTF-8",
  "utf-16le": "UTF-16 LE",
  "utf-16be": "UTF-16 BE",
  "utf-32le": "UTF-32 LE",
  "utf-32be": "UTF-32 BE",
  "windows-1252": "Not UTF-8: probably Windows-1252 / Latin-1",
  binary: "Binary data, not text",
};

export interface ByteInspection {
  encoding: Encoding;
  /** The byte order mark found at the start, if any. */
  bom: { name: string; bytes: string } | null;
  /** How sure the guess is. A BOM or valid multi-byte UTF-8 is strong evidence; the rest is a guess. */
  confidence: "certain" | "likely" | "guess";
  text: string;
  size: number;
}

const BOMS: { name: string; encoding: Encoding; bytes: number[] }[] = [
  // UTF-32 LE must be tested before UTF-16 LE, which it starts with.
  { name: "UTF-32 LE", encoding: "utf-32le", bytes: [0xff, 0xfe, 0x00, 0x00] },
  { name: "UTF-32 BE", encoding: "utf-32be", bytes: [0x00, 0x00, 0xfe, 0xff] },
  { name: "UTF-8", encoding: "utf-8", bytes: [0xef, 0xbb, 0xbf] },
  { name: "UTF-16 LE", encoding: "utf-16le", bytes: [0xff, 0xfe] },
  { name: "UTF-16 BE", encoding: "utf-16be", bytes: [0xfe, 0xff] },
];

function decodeUtf32(bytes: Uint8Array, littleEndian: boolean): string {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let out = "";
  for (let i = 0; i + 4 <= bytes.length; i += 4) {
    const code = view.getUint32(i, littleEndian);
    out += code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "\uFFFD";
  }
  return out;
}

function decode(bytes: Uint8Array, encoding: Encoding): string {
  switch (encoding) {
    case "utf-32le":
      return decodeUtf32(bytes, true);
    case "utf-32be":
      return decodeUtf32(bytes, false);
    case "utf-16le":
    case "utf-16be":
    case "windows-1252":
      return new TextDecoder(encoding, { ignoreBOM: true }).decode(bytes);
    default:
      return new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
  }
}

/** Guesses the encoding of a file from its bytes and decodes it. The BOM is kept in the text so it can be shown. */
export function inspectBytes(bytes: Uint8Array): ByteInspection {
  for (const bom of BOMS) {
    if (bytes.length >= bom.bytes.length && bom.bytes.every((b, i) => bytes[i] === b)) {
      return {
        encoding: bom.encoding,
        bom: { name: bom.name, bytes: bom.bytes.map((b) => b.toString(16).padStart(2, "0").toUpperCase()).join(" ") },
        confidence: "certain",
        text: decode(bytes, bom.encoding),
        size: bytes.length,
      };
    }
  }
  const sample = bytes.subarray(0, 65536);
  let nulEven = 0;
  let nulOdd = 0;
  let high = 0;
  let control = 0;
  for (let i = 0; i < sample.length; i++) {
    const b = sample[i];
    if (b === 0) {
      if (i % 2 === 0) nulEven++;
      else nulOdd++;
    } else if (b >= 0x80) high++;
    else if (b < 9 || (b > 13 && b < 32 && b !== 27)) control++;
  }
  const pairs = Math.max(1, Math.floor(sample.length / 2));
  // Mostly-Latin text in UTF-16 has a zero in every other byte.
  if (sample.length >= 4 && nulOdd / pairs > 0.4 && nulEven / pairs < 0.05) {
    return { encoding: "utf-16le", bom: null, confidence: "likely", text: decode(bytes, "utf-16le"), size: bytes.length };
  }
  if (sample.length >= 4 && nulEven / pairs > 0.4 && nulOdd / pairs < 0.05) {
    return { encoding: "utf-16be", bom: null, confidence: "likely", text: decode(bytes, "utf-16be"), size: bytes.length };
  }
  if (nulEven + nulOdd > 0 || control > sample.length * 0.02) {
    return { encoding: "binary", bom: null, confidence: "likely", text: decode(bytes, "utf-8"), size: bytes.length };
  }
  if (high === 0 && !bytes.subarray(sample.length).some((b) => b >= 0x80)) return { encoding: "ascii", bom: null, confidence: "certain", text: decode(bytes, "utf-8"), size: bytes.length };
  if (isValidUtf8(bytes)) return { encoding: "utf-8", bom: null, confidence: "likely", text: decode(bytes, "utf-8"), size: bytes.length };
  return { encoding: "windows-1252", bom: null, confidence: "guess", text: decode(bytes, "windows-1252"), size: bytes.length };
}

export type LineEnding = "lf" | "crlf" | "cr";

export const LINE_ENDING_LABELS: Record<LineEnding, string> = {
  lf: "LF (Unix, macOS, Linux)",
  crlf: "CRLF (Windows)",
  cr: "CR (classic Mac OS)",
};

export interface HiddenCharacter {
  codePoint: number;
  notation: string;
  name: string;
  count: number;
  /** 1-based line and column of the first occurrence. */
  line: number;
  column: number;
}

export interface TextInspection {
  characters: number;
  utf8Bytes: number;
  lines: number;
  lf: number;
  crlf: number;
  cr: number;
  /** The single style in use, "mixed", or "none" when there are no line breaks. */
  lineEnding: LineEnding | "mixed" | "none";
  endsWithNewline: boolean;
  hasBom: boolean;
  trailingWhitespaceLines: number;
  tabIndentedLines: number;
  spaceIndentedLines: number;
  mixedIndentLines: number;
  longestLine: number;
  nonAscii: number;
  hidden: HiddenCharacter[];
}

/** Characters that are easy to miss and often cause trouble. Ordinary spaces, tabs and line breaks are not listed. */
function isHidden(code: number): boolean {
  if (code === 9 || code === 10 || code === 13 || code === 32) return false;
  if (code < 32 || (code >= 127 && code < 160)) return true;
  if (code === 0xa0 || code === 0xad || code === 0x034f || code === 0x061c || code === 0x180e) return true;
  if (code >= 0x2000 && code <= 0x200f) return true;
  if (code >= 0x2028 && code <= 0x202f) return true;
  if (code >= 0x205f && code <= 0x206f) return true;
  if (code === 0x3000 || code === 0xfeff || code === 0xfffc || code === 0xfffd) return true;
  if (code >= 0xfe00 && code <= 0xfe0f) return false; // variation selectors are normal in emoji
  if (code >= 0xe0000 && code <= 0xe007f) return true;
  return false;
}

const joining = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Nko}\p{Script=Mongolian}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}\p{Script=Khmer}\p{Script=Tibetan}]/u;
const beforeInEmoji = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f\u{e007f}]/u;

/** The code point that ends at `end`, so that half of a pair is never looked at. */
function characterBefore(text: string, end: number): string {
  const low = text.charCodeAt(end - 1);
  return low >= 0xdc00 && low <= 0xdfff ? text.slice(Math.max(0, end - 2), end) : text.slice(Math.max(0, end - 1), end);
}
const characterAt = (text: string, at: number): string => (at < text.length ? String.fromCodePoint(text.codePointAt(at) ?? 0) : "");

/** Invisible characters that do real work: joiners inside emoji and inside words, and the letters of a flag. */
function isNeeded(code: number, text: string, at: number): boolean {
  if (code === 0x200c || code === 0x200d) {
    const [before, after] = [characterBefore(text, at), characterAt(text, at + 1)];
    if (code === 0x200d && beforeInEmoji.test(before) && /\p{Extended_Pictographic}/u.test(after)) return true;
    return joining.test(before) && (code === 0x200d || joining.test(after));
  }
  if (code >= 0xe0020 && code <= 0xe007f) {
    // England, Scotland and Wales: a black flag followed by letters nobody sees.
    let start = at;
    while (start >= 2 && (text.codePointAt(start - 2) ?? 0) >= 0xe0020 && (text.codePointAt(start - 2) ?? 0) <= 0xe007f) start -= 2;
    return characterBefore(text, start) === "\u{1f3f4}";
  }
  return false;
}

export function inspectText(text: string): TextInspection {
  let lf = 0;
  let crlf = 0;
  let cr = 0;
  let nonAscii = 0;
  let characters = 0;
  let utf8Bytes = 0;
  let line = 1;
  let column = 0;
  const hidden = new Map<number, HiddenCharacter>();
  for (let i = 0; i < text.length; i++) {
    const code = text.codePointAt(i)!;
    if (code > 0xffff) i++;
    characters++;
    utf8Bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (code > 126) nonAscii++;
    column++;
    if (code === 13) {
      if (text.charCodeAt(i + 1) === 10) {
        crlf++;
        i++;
        characters++;
        utf8Bytes++;
      } else cr++;
      line++;
      column = 0;
      continue;
    }
    if (code === 10) {
      lf++;
      line++;
      column = 0;
      continue;
    }
    if (isHidden(code) && !isNeeded(code, text, code > 0xffff ? i - 1 : i)) {
      const entry = hidden.get(code);
      if (entry) entry.count++;
      else {
        hidden.set(code, {
          codePoint: code,
          notation: `U+${code.toString(16).toUpperCase().padStart(4, "0")}`,
          name: code === 0xfffd ? "Replacement character (a byte that could not be decoded)" : categorize(code),
          count: 1,
          line,
          column,
        });
      }
    }
  }
  const styles = [lf > 0, crlf > 0, cr > 0].filter(Boolean).length;
  const lines = text.split(/\r\n|\r|\n/);
  let trailingWhitespaceLines = 0;
  let tabIndentedLines = 0;
  let spaceIndentedLines = 0;
  let mixedIndentLines = 0;
  let longestLine = 0;
  for (const content of lines) {
    if (/[ \t]$/.test(content)) trailingWhitespaceLines++;
    const indent = /^[ \t]+/.exec(content)?.[0] ?? "";
    if (indent.includes("\t") && indent.includes(" ")) mixedIndentLines++;
    else if (indent.includes("\t")) tabIndentedLines++;
    else if (indent.length > 0) spaceIndentedLines++;
    const length = Array.from(content).length;
    if (length > longestLine) longestLine = length;
  }
  return {
    characters,
    utf8Bytes,
    lines: text === "" ? 0 : lines.length - (/(\r\n|\r|\n)$/.test(text) ? 1 : 0),
    lf,
    crlf,
    cr,
    lineEnding: styles === 0 ? "none" : styles > 1 ? "mixed" : lf > 0 ? "lf" : crlf > 0 ? "crlf" : "cr",
    endsWithNewline: /(\r\n|\r|\n)$/.test(text),
    hasBom: text.charCodeAt(0) === 0xfeff,
    trailingWhitespaceLines,
    tabIndentedLines,
    spaceIndentedLines,
    mixedIndentLines,
    longestLine,
    nonAscii,
    hidden: [...hidden.values()].sort((a, b) => b.count - a.count),
  };
}

export type VisibleToken = { type: "text"; value: string } | { type: "mark"; label: string; kind: "space" | "tab" | "eol" | "hidden"; title: string };

const MARK_LABELS: Record<number, string> = {
  0xfeff: "BOM",
  0x200b: "ZWSP",
  0x200c: "ZWNJ",
  0x200d: "ZWJ",
  0x2060: "WJ",
  0xa0: "NBSP",
  0xad: "SHY",
  0x202f: "NNBSP",
  0x3000: "IDSP",
  0x200e: "LRM",
  0x200f: "RLM",
  0x202a: "LRE",
  0x202b: "RLE",
  0x202c: "PDF",
  0x202d: "LRO",
  0x202e: "RLO",
  0x2028: "LS",
  0x2029: "PS",
  0x7f: "DEL",
  0x1b: "ESC",
  0x00: "NUL",
};

/**
 * Splits text into lines of tokens in which every whitespace and invisible character is an explicit mark; a row of
 * spaces or tabs is one. Only so many characters and marks are taken, to keep drawing quick: `shown` says how far that is.
 */
export function visualize(text: string, maxChars = 20_000, maxMarks = 5_000): { lines: VisibleToken[][]; shown: number } {
  const lines: VisibleToken[][] = [[]];
  let marks = 0;
  const add = (token: VisibleToken) => {
    const line = lines[lines.length - 1];
    const last = line.at(-1);
    if (last?.type === "text" && token.type === "text") last.value += token.value;
    else if (last?.type === "mark" && token.type === "mark" && last.kind === token.kind && /^(space|tab)$/.test(token.kind)) last.label += token.label;
    else {
      line.push(token);
      if (token.type === "mark") marks++;
      if (token.type === "mark" && token.kind === "eol") lines.push([]);
    }
  };
  const mark = (label: string, kind: "space" | "tab" | "eol" | "hidden", title: string) => add({ type: "mark", label, kind, title });
  let at = 0;
  while (at < Math.min(text.length, maxChars) && marks < maxMarks) {
    const code = text.codePointAt(at)!;
    const char = String.fromCodePoint(code);
    if (text.startsWith("\r\n", at)) {
      mark("CRLF", "eol", "Carriage return + line feed (Windows)");
      at++;
    } else if (code === 13) mark("CR", "eol", "Carriage return (classic Mac OS)");
    else if (code === 10) mark("LF", "eol", "Line feed (Unix)");
    else if (code === 32) mark("·", "space", "Space");
    else if (code === 9) mark("→", "tab", "Tab");
    else if (isHidden(code) && !isNeeded(code, text, at)) {
      const notation = `U+${code.toString(16).toUpperCase().padStart(4, "0")}`;
      mark(MARK_LABELS[code] ?? notation, "hidden", `${notation} ${categorize(code)}`);
    } else add({ type: "text", value: char });
    at += char.length;
  }
  return { lines, shown: at };
}

export function convertLineEndings(text: string, to: LineEnding): string {
  const eol = to === "lf" ? "\n" : to === "crlf" ? "\r\n" : "\r";
  return text.replace(/\r\n|\r|\n/g, eol);
}

/** Removes invisible characters. No-break spaces become ordinary spaces; tabs, spaces and line breaks stay. */
export function stripHidden(text: string): string {
  let out = "";
  let at = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code === 0xa0 || code === 0x202f || code === 0x3000 || (code >= 0x2000 && code <= 0x200a)) out += " ";
    else if (!isHidden(code) || isNeeded(code, text, at)) out += char;
    at += char.length;
  }
  return out;
}

export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

export function trimTrailingWhitespace(text: string): string {
  // The look behind keeps it from starting again at each space of a long row.
  return text.replace(/(?<![ \t])[ \t]+(?=\r\n|\r|\n|$)/g, "");
}
