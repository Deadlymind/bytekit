/** UUID v4 and v7, ULID and NanoID generators, and a UUID / ULID inspector. */

import { fromHex, toHex } from "./bytes";

/** Returns `n` random bytes. In the app this is `crypto.getRandomValues`; tests pass a fixed source. */
export type RandomSource = (n: number) => Uint8Array;

export const cryptoRandom: RandomSource = (n) => {
  const out = new Uint8Array(n);
  // getRandomValues fills at most 65,536 bytes per call.
  for (let i = 0; i < n; i += 65536) globalThis.crypto.getRandomValues(out.subarray(i, Math.min(n, i + 65536)));
  return out;
};

export function formatUuid(bytes: Uint8Array): string {
  const h = toHex(bytes);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Random UUID (version 4, RFC 9562): 122 random bits. */
export function uuidV4(random: RandomSource = cryptoRandom): string {
  const bytes = random(16).slice();
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return formatUuid(bytes);
}

function writeTimestamp48(bytes: Uint8Array, ms: number) {
  const high = Math.floor(ms / 4294967296);
  const low = ms >>> 0;
  bytes[0] = (high >>> 8) & 255;
  bytes[1] = high & 255;
  bytes[2] = low >>> 24;
  bytes[3] = (low >>> 16) & 255;
  bytes[4] = (low >>> 8) & 255;
  bytes[5] = low & 255;
}

/**
 * Time-ordered UUIDs (version 7, RFC 9562): a 48-bit Unix millisecond timestamp followed by random bits.
 * IDs made within the same millisecond use the 12 bits after the version as a counter (method 1 in the
 * RFC, seeded randomly), so a batch always sorts in the order it was generated.
 */
export function createUuidV7Generator(random: RandomSource = cryptoRandom, now: () => number = Date.now): () => string {
  let lastMs = -1;
  let counter = 0;
  return () => {
    const bytes = random(16).slice();
    let ms = Math.max(0, Math.floor(now()));
    if (ms <= lastMs) {
      ms = lastMs;
      counter++;
      if (counter > 0xfff) {
        // Counter used up: borrow the next millisecond rather than repeat or go backwards.
        ms = lastMs + 1;
        counter = ((bytes[6] & 0x07) << 8) | bytes[7];
      }
    } else {
      // Start in the lower half so there is always room to count upwards.
      counter = ((bytes[6] & 0x07) << 8) | bytes[7];
    }
    lastMs = ms;
    writeTimestamp48(bytes, ms);
    bytes[6] = 0x70 | (counter >>> 8);
    bytes[7] = counter & 255;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    return formatUuid(bytes);
  };
}

export function uuidV7(random: RandomSource = cryptoRandom, now: () => number = Date.now): string {
  return createUuidV7Generator(random, now)();
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

function encodeUlidTime(ms: number): string {
  let out = "";
  let value = ms;
  for (let i = 0; i < 10; i++) {
    out = CROCKFORD[value % 32] + out;
    value = Math.floor(value / 32);
  }
  return out;
}

/**
 * ULID: 48 bits of millisecond time and 80 random bits, as 26 Crockford Base32 characters. Within one
 * millisecond the random part is incremented, as the ULID spec describes, so a batch stays sorted.
 */
export function createUlidGenerator(random: RandomSource = cryptoRandom, now: () => number = Date.now): () => string {
  let lastMs = -1;
  let lastRandom: number[] = [];
  return () => {
    let ms = Math.max(0, Math.floor(now()));
    let digits: number[];
    if (ms <= lastMs) {
      ms = lastMs;
      digits = lastRandom.slice();
      let i = digits.length - 1;
      while (i >= 0 && digits[i] === 31) digits[i--] = 0;
      if (i >= 0) digits[i]++;
      else ms = lastMs + 1;
    } else {
      // 16 characters of 5 bits each from 10 random bytes.
      const bytes = random(10);
      digits = [];
      let buffer = 0;
      let bits = 0;
      for (const byte of bytes) {
        buffer = (buffer << 8) | byte;
        bits += 8;
        while (bits >= 5) {
          bits -= 5;
          digits.push((buffer >>> bits) & 31);
        }
        buffer &= (1 << bits) - 1;
      }
    }
    lastMs = ms;
    lastRandom = digits;
    return encodeUlidTime(ms) + digits.map((d) => CROCKFORD[d]).join("");
  };
}

export function ulid(random: RandomSource = cryptoRandom, now: () => number = Date.now): string {
  return createUlidGenerator(random, now)();
}

export const NANOID_ALPHABET = "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict";

export const NANOID_PRESETS: { id: string; label: string; alphabet: string }[] = [
  { id: "default", label: "URL-safe (A–Z a–z 0–9 _ -)", alphabet: NANOID_ALPHABET },
  { id: "alphanumeric", label: "Letters and digits", alphabet: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz" },
  { id: "lowercase", label: "Lowercase and digits", alphabet: "0123456789abcdefghijklmnopqrstuvwxyz" },
  { id: "nolookalikes", label: "No lookalikes", alphabet: "346789ABCDEFGHJKLMNPQRTUVWXYabcdefghijkmnpqrtwxyz" },
  { id: "hex", label: "Hex", alphabet: "0123456789abcdef" },
  { id: "digits", label: "Digits", alphabet: "0123456789" },
];

/**
 * NanoID: `size` characters picked uniformly from `alphabet`. Random bytes are masked to the smallest
 * power of two that covers the alphabet and values beyond it are thrown away, which avoids modulo bias.
 */
export function nanoid(size = 21, alphabet: string = NANOID_ALPHABET, random: RandomSource = cryptoRandom): string {
  const symbols = Array.from(new Set(Array.from(alphabet)));
  if (symbols.length < 2) throw new Error("The alphabet needs at least two different characters.");
  if (symbols.length > 256) throw new Error("The alphabet can have at most 256 characters.");
  if (!Number.isInteger(size) || size < 1) throw new Error("The length must be a whole number above zero.");
  const mask = (2 << Math.floor(Math.log2(symbols.length - 1))) - 1;
  const step = Math.ceil((1.6 * mask * size) / symbols.length);
  let out = "";
  let count = 0;
  for (;;) {
    const bytes = random(step);
    for (let i = 0; i < bytes.length; i++) {
      const index = bytes[i] & mask;
      if (index < symbols.length) {
        out += symbols[index];
        if (++count === size) return out;
      }
    }
  }
}

/** Bits of randomness in a NanoID of this size and alphabet. */
export function nanoidEntropy(size: number, alphabet: string): number {
  return size * Math.log2(new Set(Array.from(alphabet)).size);
}

export type UuidStyle = "lower" | "upper" | "nodash" | "braces" | "urn";

export function styleUuid(uuid: string, style: UuidStyle): string {
  switch (style) {
    case "upper":
      return uuid.toUpperCase();
    case "nodash":
      return uuid.replace(/-/g, "");
    case "braces":
      return `{${uuid}}`;
    case "urn":
      return `urn:uuid:${uuid}`;
    default:
      return uuid;
  }
}

export interface IdField {
  label: string;
  value: string;
}

export interface IdInspection {
  kind: "uuid" | "ulid";
  /** Canonical form. */
  canonical: string;
  summary: string;
  /** UUID version, when it is an RFC variant UUID. */
  version: number | null;
  variant: string;
  /** Timestamp embedded in the ID, in milliseconds since the Unix epoch. */
  timestamp: number | null;
  fields: IdField[];
}

const VERSION_NAMES: Record<number, string> = {
  1: "Version 1: time and node (MAC address)",
  2: "Version 2: DCE security",
  3: "Version 3: name-based, MD5",
  4: "Version 4: random",
  5: "Version 5: name-based, SHA-1",
  6: "Version 6: reordered time (sortable version 1)",
  7: "Version 7: Unix time in milliseconds plus random",
  8: "Version 8: custom, vendor-defined",
};

/** 100-nanosecond intervals between the Gregorian epoch (1582-10-15) and the Unix epoch. */
const GREGORIAN_OFFSET = 122192928000000000n;

function parseUuid(input: string): Uint8Array | null {
  let text = input.trim().toLowerCase();
  text = text.replace(/^urn:uuid:/, "").replace(/^\{|\}$/g, "").replace(/^["']|["']$/g, "");
  if (!/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/.test(text)) return null;
  return fromHex(text.replace(/-/g, ""));
}

function isoOrNull(ms: number): string {
  const date = new Date(ms);
  return Number.isNaN(date.getTime()) ? "out of range" : date.toISOString();
}

type TranslateId = (key: string, args?: Record<string, string | number>) => string;

function inspectUuid(bytes: Uint8Array, translate?: TranslateId): IdInspection {
  const canonical = formatUuid(bytes);
  const hex = toHex(bytes);
  const fields: IdField[] = [];
  if (/^0+$/.test(hex)) {
    return { kind: "uuid", canonical, summary: "Nil UUID (all zeros)", version: null, variant: "Nil", timestamp: null, fields: [{ label: "Meaning", value: "The special “no value” UUID." }] };
  }
  if (/^f+$/.test(hex)) {
    return { kind: "uuid", canonical, summary: "Max UUID (all ones)", version: null, variant: "Max", timestamp: null, fields: [{ label: "Meaning", value: "The special “maximum” UUID, used as a sentinel." }] };
  }
  const variantBits = bytes[8] >> 4;
  let variant: string;
  if ((variantBits & 0b1000) === 0) variant = "NCS (reserved, pre-RFC)";
  else if ((variantBits & 0b1100) === 0b1000) variant = "RFC 9562 (the standard variant)";
  else if ((variantBits & 0b1110) === 0b1100) variant = "Microsoft GUID (legacy)";
  else variant = "Reserved for the future";
  const rfc = (variantBits & 0b1100) === 0b1000;
  const version = rfc ? bytes[6] >> 4 : null;
  let timestamp: number | null = null;
  let summary = translate
    ? version !== null
      ? (VERSION_NAMES[version] ? translate(VERSION_NAMES[version]) : translate("Version {version}: not defined by the RFC", { version }))
      : translate("Not an RFC UUID: {variant}", { variant: translate(variant) })
    : rfc ? (VERSION_NAMES[version!] ?? `Version ${version}: not defined by the RFC`) : `Not an RFC UUID: ${variant}`;
  if (rfc && (version === 1 || version === 6)) {
    const big = (i: number) => BigInt(bytes[i]);
    let ticks: bigint;
    if (version === 1) {
      const timeLow = (big(0) << 24n) | (big(1) << 16n) | (big(2) << 8n) | big(3);
      const timeMid = (big(4) << 8n) | big(5);
      const timeHigh = ((big(6) & 0x0fn) << 8n) | big(7);
      ticks = (timeHigh << 48n) | (timeMid << 32n) | timeLow;
    } else {
      const high = (big(0) << 40n) | (big(1) << 32n) | (big(2) << 24n) | (big(3) << 16n) | (big(4) << 8n) | big(5);
      ticks = (high << 12n) | ((big(6) & 0x0fn) << 8n) | big(7);
    }
    timestamp = Number((ticks - GREGORIAN_OFFSET) / 10000n);
    const clockSeq = ((bytes[8] & 0x3f) << 8) | bytes[9];
    const node = Array.from(bytes.subarray(10), (b) => b.toString(16).padStart(2, "0")).join(":");
    fields.push({ label: "Timestamp", value: isoOrNull(timestamp) });
    fields.push({ label: "100 ns ticks since 1582-10-15", value: ticks.toString() });
    fields.push({ label: "Clock sequence", value: String(clockSeq) });
    fields.push({ label: "Node", value: node + " " + (translate ?? String)(bytes[10] & 1 ? "(random, multicast bit set)" : "(may be a MAC address)") });
  } else if (rfc && version === 7) {
    timestamp = bytes[0] * 2 ** 40 + bytes[1] * 2 ** 32 + bytes[2] * 2 ** 24 + bytes[3] * 2 ** 16 + bytes[4] * 2 ** 8 + bytes[5];
    fields.push({ label: "Timestamp", value: isoOrNull(timestamp) });
    fields.push({ label: "Unix milliseconds", value: String(timestamp) });
    fields.push({ label: "Random bits", value: "74 (12 after the version, 62 after the variant)" });
  } else if (rfc && version === 4) {
    fields.push({ label: "Random bits", value: "122" });
    summary += translate ? translate(". It carries no timestamp.") : ". It carries no timestamp.";
  } else if (rfc && (version === 3 || version === 5)) {
    fields.push({ label: "Derived from", value: translate ? translate("A namespace UUID and a name, hashed with {hash}. The same input always gives the same UUID.", { hash: version === 3 ? "MD5" : "SHA-1" }) : `A namespace UUID and a name, hashed with ${version === 3 ? "MD5" : "SHA-1"}. The same input always gives the same UUID.` });
  }
  fields.unshift({ label: "Variant", value: variant });
  fields.push({ label: "Hex", value: hex });
  fields.push({ label: "As a 128-bit integer", value: BigInt(`0x${hex}`).toString() });
  return { kind: "uuid", canonical, summary, version, variant, timestamp, fields };
}

function inspectUlid(text: string): IdInspection | null {
  const upper = text.trim().toUpperCase().replace(/[IL]/g, "1").replace(/O/g, "0");
  if (!/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(upper)) return null;
  let ms = 0;
  for (let i = 0; i < 10; i++) ms = ms * 32 + CROCKFORD.indexOf(upper[i]);
  let value = 0n;
  for (const char of upper) value = value * 32n + BigInt(CROCKFORD.indexOf(char));
  const hex = value.toString(16).padStart(32, "0");
  return {
    kind: "ulid",
    canonical: upper,
    summary: "ULID: 48-bit millisecond timestamp plus 80 random bits",
    version: null,
    variant: "ULID",
    timestamp: ms,
    fields: [
      { label: "Timestamp", value: isoOrNull(ms) },
      { label: "Unix milliseconds", value: String(ms) },
      { label: "Time part", value: upper.slice(0, 10) },
      { label: "Random part", value: upper.slice(10) },
      { label: "As a UUID", value: formatUuid(fromHex(hex)!) },
    ],
  };
}

/** Works out what an ID is and what it contains. Returns null if it is neither a UUID nor a ULID. */
export function inspectId(input: string, translate?: TranslateId): IdInspection | null {
  const bytes = parseUuid(input);
  if (bytes) return inspectUuid(bytes, translate);
  return inspectUlid(input);
}
