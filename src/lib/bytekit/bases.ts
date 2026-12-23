import { InputError, visible } from "./input-error";
/** Number base conversion with arbitrary-size integers (BigInt), plus a bit-level view. */

export class BaseParseError extends InputError {}

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

const PREFIXES: Record<string, number> = { "0x": 16, "0b": 2, "0o": 8 };

/**
 * Parses an integer written in `base` (2 to 36). Spaces, underscores and commas between digits are
 * ignored, a leading `-` is allowed, and a `0x` / `0b` / `0o` prefix is accepted when it matches the base.
 */
export function parseInBase(input: string, base: number): bigint {
  if (!Number.isInteger(base) || base < 2 || base > 36) throw new BaseParseError("The base must be between 2 and 36.");
  let text = input.trim().toLowerCase().replace(/[\s_,']/g, "");
  if (text === "") throw new BaseParseError("Enter a number.");
  let negative = false;
  if (text[0] === "-" || text[0] === "+") {
    negative = text[0] === "-";
    text = text.slice(1);
  }
  const prefix = text.slice(0, 2);
  if (PREFIXES[prefix] === base) text = text.slice(2);
  if (text === "") throw new BaseParseError("Enter at least one digit.");
  const bigBase = BigInt(base);
  let value = 0n;
  for (const char of text) {
    const digit = DIGITS.indexOf(char);
    if (digit === -1 || digit >= base) {
      throw new BaseParseError("“{char}” is not a digit in base {base}.", { char: visible(char), base });
    }
    value = value * bigBase + BigInt(digit);
  }
  return negative ? -value : value;
}

export interface FormatBaseOptions {
  uppercase?: boolean;
  /** Group digits from the right with a space: 4 for binary and hex, 3 for decimal and octal. 0 for none. */
  group?: number;
  prefix?: boolean;
}

export function formatInBase(value: bigint, base: number, options: FormatBaseOptions = {}): string {
  const negative = value < 0n;
  let digits = (negative ? -value : value).toString(base);
  if (options.uppercase) digits = digits.toUpperCase();
  const group = options.group ?? 0;
  if (group > 0) {
    const parts: string[] = [];
    for (let end = digits.length; end > 0; end -= group) parts.unshift(digits.slice(Math.max(0, end - group), end));
    digits = parts.join(base === 10 ? "," : " ");
  }
  const prefix = options.prefix ? (base === 16 ? "0x" : base === 2 ? "0b" : base === 8 ? "0o" : "") : "";
  return `${negative ? "-" : ""}${prefix}${digits}`;
}

/** Works out the base from a prefix: `0x1f`, `0b101`, `0o17`. Plain digits are decimal. */
export function detectBase(input: string): number {
  const text = input.trim().toLowerCase().replace(/^[+-]/, "");
  return PREFIXES[text.slice(0, 2)] ?? 10;
}

export const BIT_WIDTHS = [8, 16, 32, 64, 128, 256] as const;

/** Bits needed to write the value as an unsigned number (0 needs 1). */
export function bitLength(value: bigint): number {
  const abs = value < 0n ? -value : value;
  return abs === 0n ? 1 : abs.toString(2).length;
}

/** The smallest standard width that holds the value: unsigned if it is not negative, two's complement otherwise. */
export function fitWidth(value: bigint): number {
  for (const width of BIT_WIDTHS) {
    const w = BigInt(width);
    if (value >= 0n ? value < 1n << w : value >= -(1n << (w - 1n))) return width;
  }
  let width = 512;
  while (!(value >= 0n ? value < 1n << BigInt(width) : value >= -(1n << BigInt(width - 1)))) width *= 2;
  return width;
}

export interface BitView {
  width: number;
  /** Most significant bit first. */
  bits: (0 | 1)[];
  /** The value reduced to `width` bits, read as unsigned. */
  unsigned: bigint;
  /** The same bits read as a two's complement signed number. */
  signed: bigint;
  /** True when the original value did not fit and the high bits were dropped. */
  truncated: boolean;
  setBits: number;
  /** Bytes, most significant first, as two hex digits each. */
  bytes: string[];
}

export function bitView(value: bigint, width: number): BitView {
  const w = BigInt(width);
  const modulus = 1n << w;
  const unsigned = ((value % modulus) + modulus) % modulus;
  const signed = unsigned >= modulus >> 1n ? unsigned - modulus : unsigned;
  const text = unsigned.toString(2).padStart(width, "0");
  const bits = Array.from(text, (c) => (c === "1" ? 1 : 0)) as (0 | 1)[];
  const hex = unsigned.toString(16).padStart(Math.ceil(width / 4), "0").padStart(Math.ceil(width / 8) * 2, "0");
  const bytes: string[] = [];
  for (let i = 0; i < hex.length; i += 2) bytes.push(hex.slice(i, i + 2));
  return {
    width,
    bits,
    unsigned,
    signed,
    truncated: value >= 0n ? value >= modulus : value < -(modulus >> 1n),
    setBits: bits.reduce((sum: number, b) => sum + b, 0),
    bytes,
  };
}

/** Flips one bit (index 0 is the least significant) and keeps what the view of `width` bits does not show. */
export function toggleBit(value: bigint, index: number, width: number): bigint {
  const flipped = value ^ (1n << BigInt(index));
  // The top bit of a negative number is its sign, so the shorter reading is the one that is meant.
  return value < 0n && !bitView(value, width).truncated ? bitView(flipped, width).signed : flipped;
}

/** Shows the value as text when its bytes are printable ASCII, which is handy for magic numbers. */
export function asciiOf(value: bigint): string | null {
  if (value <= 0n) return null;
  let hex = value.toString(16);
  if (hex.length % 2) hex = `0${hex}`;
  if (hex.length > 64) return null;
  let out = "";
  for (let i = 0; i < hex.length; i += 2) {
    const code = parseInt(hex.slice(i, i + 2), 16);
    if (code < 32 || code > 126) return null;
    out += String.fromCharCode(code);
  }
  return out;
}
