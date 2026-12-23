// Decimal numbers to their last digit. A double keeps about 15 of them, too few
// for 18,446,744,073,709,551,615 bytes or for one nanosecond on top of a year.

/** `digits`, the last `places` of them behind the point. */
export type Exact = { digits: bigint; places: number };

export const ZERO: Exact = { digits: 0n, places: 0 };

const tens = (count: number): bigint => 10n ** BigInt(count);
const size = (value: bigint): bigint => (value < 0n ? -value : value);

/** No double is smaller than 1e-324, so nobody misses what is behind the four hundredth place, and a million pasted digits do not hold up the page. */
const MOST = 400;

/** Reads what JavaScript reads as a number: 12, -0.5 or 1.5e-7. */
export function exact(text: string): Exact {
  const parts = /^([+-]?)(\d*)\.?(\d*)(?:e([+-]?\d+))?$/i.exec(text);
  // Too small for a double is nothing here as well: 1e-999999999 would be a billion zeros.
  if (!parts || !Number(text)) return ZERO;
  const power = Number(parts[4] ?? 0);
  const part = parts[3].slice(0, MOST + Math.max(0, power));
  const digits = BigInt(parts[2] + part) * (parts[1] === "-" ? -1n : 1n);
  const places = part.length - power;
  return places < 0 ? { digits: digits * tens(-places), places: 0 } : { digits, places };
}

export const times = ({ digits, places }: Exact, by: bigint): Exact => ({ digits: digits * by, places });

export function plus(a: Exact, b: Exact): Exact {
  const places = Math.max(a.places, b.places);
  return { digits: a.digits * tens(places - a.places) + b.digits * tens(places - b.places), places };
}

/** The point goes so many places to the right, or to the left with a minus. */
export const moved = ({ digits, places }: Exact, by: number): Exact => (by > places ? { digits: digits * tens(by - places), places: 0 } : { digits, places: places - by });

/** Divided and rounded to so many places, a half goes away from zero. */
export function over({ digits, places }: Exact, by: bigint, keep: number): Exact {
  const [top, bottom] = [size(digits) * tens(keep), by * tens(places)];
  const result = (top * 2n + bottom) / (bottom * 2n);
  return { digits: digits < 0n ? -result : result, places: keep };
}

/** The whole number below, and what is left above it: -0.25 is -1 and 0.75. */
export function parted({ digits, places }: Exact): [bigint, Exact] {
  const one = tens(places);
  const whole = digits < 0n ? (digits + 1n) / one - 1n : digits / one;
  return [whole, { digits: digits - whole * one, places }];
}

/** 1234.5: nothing between the thousands and no zeros at the end. */
export function plain({ digits, places }: Exact): string {
  const text = size(digits).toString().padStart(places + 1, "0");
  const point = text.length - places;
  let end = text.length;
  while (end > point && text[end - 1] === "0") end -= 1;
  return `${digits < 0n ? "-" : ""}${text.slice(0, point)}${end > point ? `.${text.slice(point, end)}` : ""}`;
}

export const toNumber = (value: Exact): number => Number(plain(value));

/** All digits, written the way the language does it. */
export function localText(value: Exact, lang: string, maximumFractionDigits = 20, useGrouping = true): string {
  const text = plain(value);
  // Browsers have written whole numbers of any length for years, texts with a fraction only since 2023.
  return new Intl.NumberFormat(lang, { maximumFractionDigits, useGrouping }).format(text.includes(".") ? (text as `${number}`) : BigInt(text));
}
