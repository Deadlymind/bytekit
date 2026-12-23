import { InputError, visible } from "./input-error";
/** Byte helpers shared by the encoders, hashes and decoders. Pure functions, no DOM. */

const encoder = new TextEncoder();

export function utf8Encode(text: string): Uint8Array {
  return encoder.encode(text);
}

/** Decodes UTF-8. With `fatal`, malformed input throws instead of producing U+FFFD. */
export function utf8Decode(bytes: Uint8Array, fatal = false): string {
  return new TextDecoder("utf-8", { fatal, ignoreBOM: true }).decode(bytes);
}

export function isValidUtf8(bytes: Uint8Array): boolean {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

const HEX = "0123456789abcdef";

export function toHex(bytes: Uint8Array, upper = false): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += HEX[bytes[i] >> 4] + HEX[bytes[i] & 15];
  return upper ? out.toUpperCase() : out;
}

/** Parses hex, ignoring whitespace, `0x` prefixes, colons, commas and dashes. Returns null if it is not hex. */
export function fromHex(input: string): Uint8Array | null {
  const clean = input.replace(/0x/gi, "").replace(/[\s:,\-_]/g, "");
  if (clean.length % 2 !== 0 || /[^0-9a-f]/i.test(clean)) return null;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

const B64_STD = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64_URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export interface Base64Options {
  /** Use the URL-safe alphabet (`-` and `_`) from RFC 4648 section 5. */
  urlSafe?: boolean;
  /** Emit `=` padding. Defaults to true for the standard alphabet and false for URL-safe. */
  padding?: boolean;
  /** Insert a line break every N characters (76 for MIME, 64 for PEM). 0 disables wrapping. */
  wrap?: number;
}

export function base64Encode(bytes: Uint8Array, options: Base64Options = {}): string {
  const alphabet = options.urlSafe ? B64_URL : B64_STD;
  const padding = options.padding ?? !options.urlSafe;
  const parts: string[] = [];
  let chunk = "";
  const n = bytes.length;
  for (let i = 0; i < n; i += 3) {
    const a = bytes[i];
    const b = i + 1 < n ? bytes[i + 1] : 0;
    const c = i + 2 < n ? bytes[i + 2] : 0;
    chunk += alphabet[a >> 2] + alphabet[((a & 3) << 4) | (b >> 4)];
    if (i + 1 < n) chunk += alphabet[((b & 15) << 2) | (c >> 6)];
    else if (padding) chunk += "=";
    if (i + 2 < n) chunk += alphabet[c & 63];
    else if (padding) chunk += "=";
    if (chunk.length >= 8192) {
      parts.push(chunk);
      chunk = "";
    }
  }
  parts.push(chunk);
  const joined = parts.join("");
  const wrap = options.wrap ?? 0;
  if (wrap <= 0 || joined.length <= wrap) return joined;
  const lines: string[] = [];
  for (let i = 0; i < joined.length; i += wrap) lines.push(joined.slice(i, i + wrap));
  return lines.join("\n");
}

const B64_LOOKUP = (() => {
  const table = new Uint8Array(128);
  for (let i = 0; i < 64; i++) {
    table[B64_STD.charCodeAt(i)] = i;
    table[B64_URL.charCodeAt(i)] = i;
  }
  return table;
})();

export class Base64Error extends InputError {}

/** Points at a character. It was counted without white space, but people see the whole text. */
function wrongCharacter(input: string, index: number): Base64Error {
  let at = -1;
  for (let left = index; left >= 0; left--) {
    do at++;
    while (/\s/.test(input[at]));
  }
  return new Base64Error("\"{char}\" at position {position} is not a Base64 character.", { char: visible(String.fromCodePoint(input.codePointAt(at)!)), position: at + 1 });
}

/**
 * Decodes standard or URL-safe Base64 (the two alphabets may even be mixed). Whitespace is ignored and
 * padding is optional, but anything else that is not Base64 throws a {@link Base64Error}.
 */
export function base64Decode(input: string): Uint8Array {
  let text = input.replace(/\s+/g, "");
  const dataUrl = /^data:[^,]*;base64,/i.exec(text);
  if (dataUrl) text = text.slice(dataUrl[0].length);
  const firstPad = text.indexOf("=");
  if (firstPad !== -1) {
    const pad = text.slice(firstPad);
    if (!/^={1,2}$/.test(pad)) throw new Base64Error("Padding (=) is only allowed at the end.");
    text = text.slice(0, firstPad);
  }
  // A stray character also makes the length wrong, so it is looked for first.
  const wrong = /[^\w+/-]/.exec(text);
  if (wrong) throw wrongCharacter(input, (dataUrl?.[0].length ?? 0) + wrong.index);
  if (text.length % 4 === 1) throw new Base64Error("The length is not valid for Base64 (one character is missing or extra).");
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let o = 0;
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < text.length; i++) {
    buffer = (buffer << 6) | B64_LOOKUP[text.charCodeAt(i)];
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (buffer >> bits) & 255;
    }
  }
  return out;
}

/** Extracts the media type from a `data:` URL prefix, if the input has one. */
export function dataUrlMediaType(input: string): string | null {
  const match = /^\s*data:([^;,]*)[;,]/i.exec(input);
  return match && match[1] ? match[1].toLowerCase() : null;
}

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i++) if (bytes[offset + i] !== signature[i]) return false;
  return true;
}

export interface SniffedType {
  mime: string;
  label: string;
  extension: string;
  /** True when a browser can show it in an `<img>` element. */
  image: boolean;
}

/** Recognises a handful of common file types from their first bytes. */
export function sniffFileType(bytes: Uint8Array): SniffedType | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { mime: "image/png", label: "PNG image", extension: "png", image: true };
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { mime: "image/jpeg", label: "JPEG image", extension: "jpg", image: true };
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) return { mime: "image/gif", label: "GIF image", extension: "gif", image: true };
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return { mime: "image/webp", label: "WebP image", extension: "webp", image: true };
  if (startsWith(bytes, [0x42, 0x4d]) && bytes.length > 26 && [12, 40, 52, 56, 64, 108, 124].includes(bytes[14]) && startsWith(bytes, [0, 0, 0], 15)) return { mime: "image/bmp", label: "BMP image", extension: "bmp", image: true };
  if (startsWith(bytes, [0x00, 0x00, 0x01, 0x00])) return { mime: "image/x-icon", label: "ICO image", extension: "ico", image: true };
  if (startsWith(bytes, [0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69], 4)) return { mime: "image/avif", label: "AVIF image", extension: "avif", image: true };
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return { mime: "application/pdf", label: "PDF document", extension: "pdf", image: false };
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return { mime: "application/zip", label: "ZIP archive", extension: "zip", image: false };
  if (startsWith(bytes, [0x1f, 0x8b])) return { mime: "application/gzip", label: "gzip data", extension: "gz", image: false };
  if (startsWith(bytes, [0x00, 0x61, 0x73, 0x6d])) return { mime: "application/wasm", label: "WebAssembly module", extension: "wasm", image: false };
  if (startsWith(bytes, [0x77, 0x4f, 0x46, 0x32])) return { mime: "font/woff2", label: "WOFF2 font", extension: "woff2", image: false };
  const head = utf8Decode(bytes.subarray(0, 512)).replace(/^\uFEFF/, "").trimStart().toLowerCase();
  if (head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) return { mime: "image/svg+xml", label: "SVG image", extension: "svg", image: true };
  return null;
}

/** True when the bytes look like text a person could read (valid UTF-8 without stray control characters). */
export function looksLikeText(bytes: Uint8Array): boolean {
  if (!isValidUtf8(bytes)) return false;
  const limit = Math.min(bytes.length, 4096);
  for (let i = 0; i < limit; i++) {
    const b = bytes[i];
    if (b < 9 || (b > 13 && b < 32 && b !== 27)) return false;
  }
  return true;
}

export function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/** Compares two byte arrays without stopping at the first difference. */
export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** In decimal units, the way the tool for data sizes explains them: 1 kB is 1000 bytes. */
export function formatByteCount(n: number): string {
  if (n < 1000) return `${n} ${n === 1 ? "byte" : "bytes"}`;
  const units = ["kB", "MB", "GB", "TB"];
  const written = (value: number) => (value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2));
  let value = n / 1000;
  let u = 0;
  while (Number(written(value)) >= 1000 && u < units.length - 1) {
    value /= 1000;
    u++;
  }
  return `${written(value)} ${units[u]}`;
}

/** Without these characters at its end. A pattern such as /=+$/ starts again at each one of a long row, and 100,000 of them stop the page. */
export function withoutEnd(text: string, those: string): string {
  let end = text.length;
  while (end && those.includes(text[end - 1])) end -= 1;
  return text.slice(0, end);
}
