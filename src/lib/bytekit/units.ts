import { InputError } from "./input-error";
import { type ReadNumber, readNumber } from "./number";
/** Data size and duration conversion. */

// --- Data size -------------------------------------------------------------------------------

export interface SizeUnit {
  id: string;
  label: string;
  /** Size of one unit in bits. */
  bits: number;
  system: "base" | "si" | "iec" | "si-bit" | "iec-bit";
}

export const SIZE_UNITS: SizeUnit[] = [
  { id: "bit", label: "bits", bits: 1, system: "base" },
  { id: "B", label: "bytes", bits: 8, system: "base" },
  { id: "kB", label: "kilobytes", bits: 8e3, system: "si" },
  { id: "MB", label: "megabytes", bits: 8e6, system: "si" },
  { id: "GB", label: "gigabytes", bits: 8e9, system: "si" },
  { id: "TB", label: "terabytes", bits: 8e12, system: "si" },
  { id: "PB", label: "petabytes", bits: 8e15, system: "si" },
  { id: "KiB", label: "kibibytes", bits: 8 * 2 ** 10, system: "iec" },
  { id: "MiB", label: "mebibytes", bits: 8 * 2 ** 20, system: "iec" },
  { id: "GiB", label: "gibibytes", bits: 8 * 2 ** 30, system: "iec" },
  { id: "TiB", label: "tebibytes", bits: 8 * 2 ** 40, system: "iec" },
  { id: "PiB", label: "pebibytes", bits: 8 * 2 ** 50, system: "iec" },
  { id: "kbit", label: "kilobits", bits: 1e3, system: "si-bit" },
  { id: "Mbit", label: "megabits", bits: 1e6, system: "si-bit" },
  { id: "Gbit", label: "gigabits", bits: 1e9, system: "si-bit" },
  { id: "Kibit", label: "kibibits", bits: 2 ** 10, system: "iec-bit" },
  { id: "Mibit", label: "mebibits", bits: 2 ** 20, system: "iec-bit" },
  { id: "Gibit", label: "gibibits", bits: 2 ** 30, system: "iec-bit" },
];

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

/** Parses "1.5 GiB", "512MB", "100 Mbit" or a bare number (using `defaultUnit`). Returns the size in bits. */
export function parseSize(input: string, defaultUnit = "B"): { bits: number; unit: SizeUnit; value: number; doubt: ReadNumber["doubt"] } {
  const match = /^(.*?\d[.,]?(?:e[+-]?\d+)?)\s*(\p{L}[\p{L}/]*)?$/iu.exec(input.trim());
  const number = match ? readNumber(match[1]) : null;
  if (!match || !number) throw new UnitParseError("Enter a number, optionally followed by a unit such as MB or GiB.");
  if (number.value < 0) throw new UnitParseError("Enter a number that is zero or more.");
  const unit = match[2] ? resolveSizeUnit(match[2]) : sizeUnit(defaultUnit);
  if (!unit) throw new UnitParseError("“{unit}” is not a unit this tool knows.", { unit: match[2] });
  return { bits: number.value * unit.bits, unit, value: number.value, doubt: number.doubt };
}

/** Formats a number with up to `digits` significant digits and no trailing zeros, without scientific notation where practical. */
export function formatNumber(value: number, digits = 6): string {
  if (!Number.isFinite(value)) return "∞";
  if (value === 0) return "0";
  const abs = Math.abs(value);
  if (abs >= 1e21 || abs < 1e-9) return value.toExponential(Math.max(0, digits - 1)).replace(/\.?0+e/, "e");
  if (Number.isInteger(value) && abs < 1e15) return value.toLocaleString("en-US");
  // Never round away whole digits: 4,589,843.75 must not become 4,589,840.
  const intDigits = Math.floor(Math.log10(abs)) + 1;
  const text = Number(value.toPrecision(Math.min(15, Math.max(digits, intDigits))));
  const [int, frac] = text.toString().includes("e") ? text.toFixed(12).replace(/0+$/, "").split(".") : text.toString().split(".");
  const grouped = Number(int).toLocaleString("en-US");
  return frac ? `${int.startsWith("-") && grouped === "0" ? "-" : ""}${grouped}.${frac}` : grouped;
}

export function convertSize(bits: number): { unit: SizeUnit; value: number; text: string }[] {
  return SIZE_UNITS.map((unit) => {
    const value = bits / unit.bits;
    return { unit, value, text: formatNumber(value) };
  });
}

/** Picks the largest unit that keeps the number at 1 or more: "1.5 GB" (SI) or "1.4 GiB" (IEC). */
export function humanSize(bits: number, system: "si" | "iec"): string {
  const bytes = bits / 8;
  const base = system === "si" ? 1000 : 1024;
  const names = system === "si" ? ["B", "kB", "MB", "GB", "TB", "PB", "EB"] : ["B", "KiB", "MiB", "GiB", "TiB", "PiB", "EiB"];
  let value = bytes;
  let i = 0;
  while (value >= base && i < names.length - 1) {
    value /= base;
    i++;
  }
  return `${formatNumber(value, 4)} ${names[i]}`;
}

// --- Duration --------------------------------------------------------------------------------

export interface DurationUnit {
  id: string;
  label: string;
  /** Length in nanoseconds. */
  ns: number;
}

export const DURATION_UNITS: DurationUnit[] = [
  { id: "ns", label: "nanoseconds", ns: 1 },
  { id: "us", label: "microseconds", ns: 1e3 },
  { id: "ms", label: "milliseconds", ns: 1e6 },
  { id: "s", label: "seconds", ns: 1e9 },
  { id: "min", label: "minutes", ns: 60e9 },
  { id: "h", label: "hours", ns: 3600e9 },
  { id: "d", label: "days", ns: 86400e9 },
  { id: "w", label: "weeks", ns: 604800e9 },
  { id: "mo", label: "months (30.44 days)", ns: 2629746e9 },
  { id: "y", label: "years (365.2425 days)", ns: 31556952e9 },
];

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
 * Parses a duration into nanoseconds. Accepts unit lists ("1d 2h 30m", "1.5 hours", "250ms"), clock
 * notation ("1:30:00", "02:05.5"), ISO 8601 ("PT1H30M", "P2DT12H") and a bare number in `defaultUnit`.
 */
export function parseDuration(input: string, defaultUnit = "s"): number {
  const text = input.trim();
  if (text === "") throw new UnitParseError("Enter a duration.");
  const bare = readNumber(text);
  if (bare) return bare.value * durationUnit(defaultUnit).ns;

  const iso = /^([+-])?P(?:(\d+(?:\.\d+)?)Y)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)W)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:[.,]\d+)?)H)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)S)?)?$/i.exec(text);
  if (iso && text.length > 1 && !/^[+-]?PT?$/i.test(text)) {
    const n = (v: string | undefined) => (v ? Number(v.replace(",", ".")) : 0);
    const total =
      n(iso[2]) * durationUnit("y").ns + n(iso[3]) * durationUnit("mo").ns + n(iso[4]) * durationUnit("w").ns + n(iso[5]) * durationUnit("d").ns +
      n(iso[6]) * 3600e9 + n(iso[7]) * 60e9 + n(iso[8]) * 1e9;
    return iso[1] === "-" ? -total : total;
  }

  const clock = /^(-)?(?:(\d+):)?(\d+):(\d+(?:[.,]\d+)?)$/.exec(text);
  if (clock) {
    const total = (Number(clock[2] ?? 0) * 3600 + Number(clock[3]) * 60 + Number(clock[4].replace(",", "."))) * 1e9;
    return clock[1] ? -total : total;
  }

  const negative = text.startsWith("-");
  const pattern = /(\d[\d.,]*|\.\d+)\s*([\p{L}\p{M}]+)/gu;
  let total = 0;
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
    total += number.value * durationUnit(DURATION_ALIASES[name]).ns;
    count++;
  }
  if (count === 0 || body.replace(pattern, "").trim() !== "") {
    throw new UnitParseError("Could not read that duration. Try “1h 30m”, “90 minutes”, “1:30:00” or “PT1H30M”.");
  }
  return negative ? -total : total;
}

/** The first number in a duration that can be read in two ways, as 1,500 can. */
export function durationDoubt(input: string): ReadNumber["doubt"] {
  const text = input.trim();
  // ISO 8601 knows only decimal marks, and a clock has its own rules.
  if (/^[+-]?P/i.test(text) || text.includes(":")) return null;
  const bare = readNumber(text);
  if (bare) return bare.doubt;
  for (const [, number] of text.matchAll(/(\d[\d.,]*|\.\d+)\s*[\p{L}\p{M}]+/gu)) {
    const doubt = readNumber(number)?.doubt;
    if (doubt) return doubt;
  }
  return null;
}

export function convertDuration(ns: number): { unit: DurationUnit; value: number; text: string }[] {
  return DURATION_UNITS.map((unit) => ({ unit, value: ns / unit.ns, text: formatNumber(ns / unit.ns) }));
}

interface DurationParts {
  negative: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  /** Fraction of a second, in nanoseconds. */
  nanos: number;
}

export function splitDuration(ns: number): DurationParts {
  const negative = ns < 0;
  let rest = Math.round(Math.abs(ns));
  // Past 2^53 ns (about 104 days) a double no longer holds single nanoseconds; drop the noise digits.
  if (rest > Number.MAX_SAFE_INTEGER) rest = Number(rest.toPrecision(15));
  const days = Math.floor(rest / 86400e9);
  rest -= days * 86400e9;
  const hours = Math.floor(rest / 3600e9);
  rest -= hours * 3600e9;
  const minutes = Math.floor(rest / 60e9);
  rest -= minutes * 60e9;
  const seconds = Math.floor(rest / 1e9);
  rest -= seconds * 1e9;
  return { negative, days, hours, minutes, seconds, nanos: rest };
}

function fractionalSeconds(seconds: number, nanos: number): string {
  if (nanos === 0) return String(seconds);
  return `${seconds}.${String(nanos).padStart(9, "0").replace(/0+$/, "")}`;
}

/** "1 day, 2 hours, 30 minutes" */
export function humanDuration(ns: number): string {
  const p = splitDuration(ns);
  const parts: string[] = [];
  const add = (n: number, word: string) => {
    if (n > 0) parts.push(`${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`);
  };
  add(p.days, "day");
  add(p.hours, "hour");
  add(p.minutes, "minute");
  if (p.seconds > 0 || p.nanos > 0) {
    if (p.days === 0 && p.hours === 0 && p.minutes === 0 && p.seconds === 0) {
      if (p.nanos >= 1e6) parts.push(`${formatNumber(p.nanos / 1e6)} milliseconds`);
      else if (p.nanos >= 1e3) parts.push(`${formatNumber(p.nanos / 1e3)} microseconds`);
      else parts.push(`${p.nanos} nanoseconds`);
    } else {
      const s = fractionalSeconds(p.seconds, p.nanos);
      parts.push(`${s} second${s === "1" ? "" : "s"}`);
    }
  }
  if (parts.length === 0) return "0 seconds";
  return `${p.negative ? "minus " : ""}${parts.join(", ")}`;
}

/** "1d 2h 30m" */
export function compactDuration(ns: number): string {
  const p = splitDuration(ns);
  const parts: string[] = [];
  if (p.days) parts.push(`${p.days}d`);
  if (p.hours) parts.push(`${p.hours}h`);
  if (p.minutes) parts.push(`${p.minutes}m`);
  if (p.seconds || p.nanos) {
    if (!p.days && !p.hours && !p.minutes && !p.seconds) {
      if (p.nanos >= 1e6) parts.push(`${formatNumber(p.nanos / 1e6)}ms`);
      else if (p.nanos >= 1e3) parts.push(`${formatNumber(p.nanos / 1e3)}µs`);
      else parts.push(`${p.nanos}ns`);
    } else {
      parts.push(`${fractionalSeconds(p.seconds, p.nanos)}s`);
    }
  }
  if (parts.length === 0) return "0s";
  return `${p.negative ? "-" : ""}${parts.join(" ")}`;
}

/** ISO 8601 duration using days and smaller, for example `P1DT2H30M`. */
export function isoDuration(ns: number): string {
  const p = splitDuration(ns);
  let out = "P";
  if (p.days) out += `${p.days}D`;
  let time = "";
  if (p.hours) time += `${p.hours}H`;
  if (p.minutes) time += `${p.minutes}M`;
  if (p.seconds || p.nanos) time += `${fractionalSeconds(p.seconds, p.nanos)}S`;
  if (time) out += `T${time}`;
  if (out === "P") out = "PT0S";
  return `${p.negative ? "-" : ""}${out}`;
}

/** `HH:MM:SS` with hours running past 24, for example `26:30:00`. */
export function clockDuration(ns: number): string {
  const p = splitDuration(ns);
  const hours = p.days * 24 + p.hours;
  const two = (n: number) => String(n).padStart(2, "0");
  const fraction = p.nanos ? `.${String(p.nanos).padStart(9, "0").replace(/0+$/, "")}` : "";
  return `${p.negative ? "-" : ""}${two(hours)}:${two(p.minutes)}:${two(p.seconds)}${fraction}`;
}
