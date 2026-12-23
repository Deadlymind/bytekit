import { type Exact, exact, localText, moved, over, plain, plus, times, toNumber, ZERO } from "./exact";
import { DURATION_UNITS, type DurationUnit, SIZE_UNITS, type SizeUnit } from "./lists";
import { InputError } from "./input-error";
import { type ReadNumber, readNumber } from "./number";
/** Data size and duration conversion. */

// --- Data size -------------------------------------------------------------------------------

export function sizeUnit(id: string): SizeUnit {
  const unit = SIZE_UNITS.find((u) => u.id === id);
  if (!unit) throw new Error(`Unknown unit ${id}`);
  return unit;
}

/**
 * Resolves what a person typed after a number. Case matters only where convention says so: `Mb` and
 * `Mbps` are megabits, `MB` is megabytes, and an all-lowercase `mb` is taken to mean megabytes.
 */
export function resolveSizeUnit(text: string): SizeUnit | null {
  const rate = /bps$/i.test(text.trim());
  const t = text.trim().replace(/\/s$/i, "").replace(/ps$/i, "");
  if (t === "") return null;
  const exact = SIZE_UNITS.find((u) => u.id === t);
  if (exact) return exact;
  if (/^(b|bits?)$/.test(t) || (rate && /^b$/i.test(t))) return sizeUnit("bit");
  if (/^(B|bytes?|o)$/i.test(t)) return sizeUnit("B");
  const match = /^([kmgtp])(i)?(b|bits?|bytes?)?$/i.exec(t);
  if (!match) return null;
  const tail = match[3] ?? "B";
  const mixedCaseBits = tail === "b" && match[1] === match[1].toUpperCase();
  // In a rate the case of the B decides: kbps and Mbps are bits, KBps and MBps are bytes.
  const isBits = (rate && tail === "b") || /^bits?$/i.test(tail) || mixedCaseBits;
  const letter = match[1].toUpperCase();
  const prefix = match[2] ? `${letter}i` : letter === "K" ? "k" : letter;
  return SIZE_UNITS.find((u) => u.id === `${prefix}${isBits ? "bit" : "B"}`) ?? null;
}

export class UnitParseError extends InputError {}

/** Parses "1.5 GiB", "512MB", "100 Mbit" or a bare number (using `defaultUnit`). Returns the size in bits, `exact` to the last digit. */
export function parseSize(input: string, defaultUnit = "B"): { bits: number; exact: Exact; unit: SizeUnit; value: number; doubt: ReadNumber["doubt"] } {
  const match = /^(.*?\d[.,]?(?:e[+-]?\d+)?)\s*(\p{L}[\p{L}/]*)?$/iu.exec(input.trim());
  const number = match ? readNumber(match[1]) : null;
  if (!match || !number) throw new UnitParseError("Enter a number, optionally followed by a unit such as MB or GiB.");
  if (number.value < 0) throw new UnitParseError("Enter a number that is zero or more.");
  const unit = match[2] ? resolveSizeUnit(match[2]) : sizeUnit(defaultUnit);
  if (!unit) throw new UnitParseError("“{unit}” is not a unit this tool knows.", { unit: match[2] });
  const bits = times(number.exact, BigInt(unit.bits));
  return { bits: toNumber(bits), exact: bits, unit, value: number.value, doubt: number.doubt };
}

/** An eighth is 0.125, so this one never has to round. */
export const inBytes = ({ digits, places }: Exact): Exact => ({ digits: digits * 125n, places: places + 3 });

/** Formats a number with up to `digits` significant digits and no trailing zeros, without scientific notation where practical. */
export function formatNumber(value: number, digits = 6, lang = "en-US"): string {
  if (!Number.isFinite(value)) return "∞";
  if (value === 0) return "0";
  const abs = Math.abs(value);
  if (abs >= 1e21 || abs < 1e-9) return value.toExponential(Math.max(0, digits - 1)).replace(/\.?0+e/, "e");
  // Never round away whole digits: 4,589,843.75 must not become 4,589,840.
  const intDigits = Math.max(0, Math.floor(Math.log10(abs)) + 1);
  const whole = Number.isInteger(value) && abs < 1e15;
  return value.toLocaleString(lang, { maximumSignificantDigits: whole ? 21 : Math.min(15, Math.max(digits, intDigits)) });
}

/** A number out of a result with all its digits: those that are too long for a double come as a text. */
export const numberText = (value: number | string, lang: string): string => (typeof value === "number" ? formatNumber(value, 15, lang) : localText(exact(value), lang));

/** An amount in another unit: six digits, or more when a whole number has more. */
function inUnit(amount: Exact, unit: number, lang: string): { text: string; copies: string } {
  const near = Math.abs(toNumber(amount) / unit);
  if (near >= 1e30 || near < 1e-9) {
    const text = formatNumber(toNumber(amount) / unit, 6, lang);
    return { text, copies: text };
  }
  const value = over(amount, BigInt(unit), Math.max(0, 5 - Math.floor(Math.log10(near))));
  return { text: localText(value, lang), copies: plain(value) };
}

export function convertSize(bits: Exact, lang = "en-US"): { unit: SizeUnit; text: string; copies: string }[] {
  return SIZE_UNITS.map((unit) => ({ unit, ...inUnit(bits, unit.bits, lang) }));
}

/** Picks the largest unit that keeps the number at 1 or more: "1.5 GB" (SI) or "1.4 GiB" (IEC). */
export function humanSize(bits: number, system: "si" | "iec", lang?: string): string {
  const bytes = bits / 8;
  const base = system === "si" ? 1000 : 1024;
  const names = system === "si" ? ["B", "kB", "MB", "GB", "TB", "PB", "EB"] : ["B", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB"];
  let value = bytes;
  let i = 0;
  // 999.999 kB is written with four digits as well, and then it is 1 MB.
  while (i < names.length - 1 && Number((value / base).toPrecision(4)) >= 1) {
    value /= base;
    i++;
  }
  return `${formatNumber(value, 4, lang)} ${names[i]}`;
}

// --- Duration --------------------------------------------------------------------------------

const DURATION_ALIASES: Record<string, string> = {
  ns: "ns", nanosecond: "ns", nanoseconds: "ns",
  us: "us", "µs": "us", "μs": "us", microsecond: "us", microseconds: "us",
  ms: "ms", msec: "ms", millisecond: "ms", milliseconds: "ms",
  s: "s", sec: "s", secs: "s", second: "s", seconds: "s",
  m: "min", min: "min", mins: "min", minute: "min", minutes: "min",
  // Keep localized minute examples parseable even after editing or changing the UI language.
  "دقيقة": "min", dakika: "min", minutos: "min", minuten: "min", minuti: "min", minut: "min",
  "минут": "min", "хвилин": "min", "मिनट": "min", "মিনিট": "min", menit: "min", "phút": "min",
  "分": "min", "분": "min", "分钟": "min", "منٹ": "min",
  h: "h", hr: "h", hrs: "h", hour: "h", hours: "h",
  d: "d", day: "d", days: "d",
  w: "w", wk: "w", week: "w", weeks: "w",
  mo: "mo", month: "mo", months: "mo",
  y: "y", yr: "y", yrs: "y", year: "y", years: "y",
};

export function durationUnit(id: string): DurationUnit {
  const unit = DURATION_UNITS.find((u) => u.id === id);
  if (!unit) throw new Error(`Unknown unit ${id}`);
  return unit;
}

/**
 * Parses a duration into nanoseconds, to the last digit. Accepts unit lists ("1d 2h 30m", "1.5 hours", "250ms"), clock
 * notation ("1:30:00", "02:05.5"), ISO 8601 ("PT1H30M", "P2DT12H") and a bare number in `defaultUnit`.
 */
export function parseDuration(input: string, defaultUnit = "s"): Exact {
  const text = input.trim();
  if (text === "") throw new UnitParseError("Enter a duration.");
  const bare = readNumber(text);
  if (bare) return inNanoseconds(bare.exact, defaultUnit);

  const iso = /^([+-])?P(?:(\d+(?:[.,]\d+)?)Y)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)W)?(?:(\d+(?:[.,]\d+)?)D)?(?:T(?:(\d+(?:[.,]\d+)?)H)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)S)?)?$/i.exec(text);
  if (iso && text.length > 1 && !/^[+-]?PT?$/i.test(text)) return added(iso.slice(2), ["y", "mo", "w", "d", "h", "min", "s"], iso[1] === "-");

  const clock = /^(-)?(?:(\d+):)?(\d+):(\d+(?:[.,]\d+)?)$/.exec(text);
  if (clock) return added(clock.slice(2), ["h", "min", "s"], Boolean(clock[1]));

  const negative = text.startsWith("-");
  const pattern = /(?<![\d.,])(\d[\d.,]*|\.\d+)\s*([\p{L}\p{M}]+)/gu;
  let total = ZERO;
  let count = 0;
  let match: RegExpExecArray | null;
  // Commas between the parts of a list, not the ones inside a number.
  const body = text.replace(/^[+-]\s*/, "").replace(/,(?!\d)|(?<!\d),|\band\b/gi, " ");
  while ((match = pattern.exec(body))) {
    const raw = match[2];
    const name = [raw, raw.toLowerCase()].find((word) => Object.hasOwn(DURATION_ALIASES, word));
    if (!name) throw new UnitParseError("“{unit}” is not a time unit this tool knows.", { unit: raw });
    const number = readNumber(match[1]);
    if (!number) break;
    total = plus(total, inNanoseconds(number.exact, DURATION_ALIASES[name]));
    count++;
  }
  if (count === 0 || body.replace(pattern, "").trim() !== "") {
    throw new UnitParseError("Could not read that duration. Try “1h 30m”, “90 minutes”, “1:30:00” or “PT1H30M”.");
  }
  return negative ? times(total, -1n) : total;
}

const inNanoseconds = (amount: Exact, unit: string): Exact => times(amount, BigInt(durationUnit(unit).ns));

/** The parts of a clock time or of an ISO 8601 duration, each with its unit. */
function added(amounts: (string | undefined)[], units: string[], negative: boolean): Exact {
  const total = amounts.reduce((sum, amount, index) => (amount ? plus(sum, inNanoseconds(exact(amount.replace(",", ".")), units[index])) : sum), ZERO);
  return negative ? times(total, -1n) : total;
}

/** Seconds that somebody else has counted, in nanoseconds. */
export const ofSeconds = (seconds: number | string): Exact => moved(exact(String(seconds)), 9);

/** The first number in a duration that can be read in two ways, as 1,500 can. */
export function durationDoubt(input: string): ReadNumber["doubt"] {
  const text = input.trim();
  // ISO 8601 knows only decimal marks, and a clock has its own rules.
  if (/^[+-]?P/i.test(text) || text.includes(":")) return null;
  const bare = readNumber(text);
  if (bare) return bare.doubt;
  for (const [, number] of text.matchAll(/(?<![\d.,])(\d[\d.,]*|\.\d+)\s*[\p{L}\p{M}]+/gu)) {
    const doubt = readNumber(number)?.doubt;
    if (doubt) return doubt;
  }
  return null;
}

export function convertDuration(length: Exact, lang = "en-US"): { unit: DurationUnit; text: string; copies: string }[] {
  return DURATION_UNITS.map((unit) => ({ unit, ...inUnit(length, unit.ns, lang) }));
}

const SMALL = [
  { unit: "ms", word: "millisecond", places: 3 },
  { unit: "µs", word: "microsecond", places: 6 },
  { unit: "ns", word: "nanosecond", places: 9 },
] as const;

export type DurationParts = {
  negative: boolean;
  days: bigint;
  hours: bigint;
  minutes: bigint;
  /** With what is left of a second behind the point. */
  seconds: Exact;
  /** Less than a second is counted in the largest unit that has a whole one of it. */
  small: { unit: string; word: (typeof SMALL)[number]["word"]; amount: Exact } | null;
};

/** To the nanosecond. What is shorter than a second keeps nine digits, also behind a nanosecond. */
export function splitDuration(length: Exact): DurationParts {
  const negative = length.digits < 0n;
  const all = negative ? times(length, -1n) : length;
  const near = toNumber(all);
  const { digits, places } = moved(over(all, 1n, near && near < 1e8 ? 8 - Math.floor(Math.log10(near)) : 0), -9);
  const second = 10n ** BigInt(places);
  const whole = digits / second;
  const seconds = { digits: digits - (whole / 60n) * 60n * second, places };
  const smaller = SMALL.map(({ unit, word, places: by }) => ({ unit, word, amount: moved(seconds, by) }));
  return {
    negative,
    days: whole / 86_400n,
    hours: (whole / 3600n) % 24n,
    minutes: (whole / 60n) % 60n,
    seconds,
    small: digits && !whole ? (smaller.find(({ amount }) => toNumber(amount) >= 1) ?? smaller[2]) : null,
  };
}

/** "1d 2h 30m" */
export function compactDuration(length: Exact): string {
  const { negative, days, hours, minutes, seconds, small } = splitDuration(length);
  const parts = small ? [`${plain(small.amount)}${small.unit}`] : [days && `${days}d`, hours && `${hours}h`, minutes && `${minutes}m`, seconds.digits && `${plain(seconds)}s`].filter(Boolean);
  return `${negative ? "-" : ""}${parts.join(" ") || "0s"}`;
}

/**
 * Who reads the compact form. nginx takes whole numbers down to milliseconds. systemd also takes decimals, drops what is
 * finer than a microsecond, and has 64 bits for the microseconds. Neither of them knows a minus.
 */
export function compactReaders(length: Exact): "both" | "systemd" | null {
  const microseconds = plain(moved(length, -3));
  if (/[-.]/.test(microseconds) || BigInt(microseconds) >= 2n ** 64n - 1n) return null;
  return /^(\d+([dhms]|ms) ?)+$/.test(compactDuration(length)) ? "both" : "systemd";
}

/** What Go writes for a time.Duration and also reads: "26h30m0s", no days and no spaces. Null for what does not fit into its 64 bits. */
export function goDuration(length: Exact): string | null {
  const { negative, days, hours, minutes, seconds, small } = splitDuration(length);
  const nanoseconds = small ? moved(seconds, 9) : over(length, 1n, 0);
  if (plain(nanoseconds).includes(".") || BigInt.asIntN(64, nanoseconds.digits) !== nanoseconds.digits) return null;
  const sign = negative ? "-" : "";
  if (small) return `${sign}${plain(small.amount)}${small.unit}`;
  const inHours = days * 24n + hours;
  // An empty place is written as soon as there is something in front of it: 26h0m0s.
  return `${sign}${inHours ? `${inHours}h` : ""}${inHours || minutes ? `${minutes}m` : ""}${plain(seconds)}s`;
}

/** ISO 8601 duration using days and smaller, for example `P1DT2H30M`. */
export function isoDuration(length: Exact): string {
  const { negative, days, hours, minutes, seconds } = splitDuration(length);
  const time = `${hours ? `${hours}H` : ""}${minutes ? `${minutes}M` : ""}${seconds.digits ? `${plain(seconds)}S` : ""}`;
  return `${negative ? "-" : ""}P${days ? `${days}D` : ""}${time ? `T${time}` : days ? "" : "T0S"}`;
}

/** `HH:MM:SS` with hours running past 24, for example `26:30:00`. */
export function clockDuration(length: Exact): string {
  const { negative, days, hours, minutes, seconds } = splitDuration(length);
  const [whole, part] = plain(seconds).split(".");
  const two = (value: bigint | string) => String(value).padStart(2, "0");
  return `${negative ? "-" : ""}${two(days * 24n + hours)}:${two(minutes)}:${two(whole)}${part ? `.${part}` : ""}`;
}
