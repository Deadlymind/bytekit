import { withoutEnd } from "./bytes";
import { type Exact, exact, localText, moved, over, plain, plus, times, toNumber, ZERO } from "./exact";
import { DURATION_UNITS, type DurationUnit, SIZE_UNITS, type SizeUnit } from "./lists";
import { InputError } from "./input-error";
import { readNumber } from "./number";
import { type Say, say } from "./say";
/** Data size and duration conversion. */

// --- Data size -------------------------------------------------------------------------------

export function sizeUnit(id: string): SizeUnit {
  const unit = SIZE_UNITS.find((u) => u.id === id);
  if (!unit) throw new Error(`Unknown unit ${id}`);
  return unit;
}

/** Russian and Ukrainian file managers write МБ and КиБ. There the last letter means bytes in either case, and bits are written out. */
const CYRILLIC = /^([кмгтп])?(и)?(?:б|байт(?:а|ов|и|ів)?|б[иі]т(?:а|ов|и|ів)?)$/i;
/** A letter alone, as in 4.0K and 12M. */
const LETTER = /^[kmgtp]$/i;

/**
 * Resolves what a person typed after a number. Case matters only where convention says so: `Mb` and
 * `Mbps` are megabits, `MB` is megabytes, and an all-lowercase `mb` is taken to mean megabytes.
 * `M` alone is 1024 × 1024 bytes, as in the programs that write and read it. `Mo` is a mégaoctet.
 */
export function resolveSizeUnit(text: string): SizeUnit | null {
  const rate = /bps$/i.test(text.trim());
  // Per second is /s, and the same letter in Cyrillic.
  const t = text.trim().replace(/\/[s\u0441]$/i, "").replace(/ps$/i, "");
  if (t === "") return null;
  const exact = SIZE_UNITS.find((u) => u.id === t);
  if (exact) return exact;
  if (/^(b|bits?)$/.test(t) || (rate && /^b$/i.test(t))) return sizeUnit("bit");
  if (/^(B|bytes?|o|octets?)$/i.test(t)) return sizeUnit("B");
  if (LETTER.test(t)) return sizeUnit(`${t.toUpperCase()}iB`);
  const cyrillic = CYRILLIC.exec(t);
  if (cyrillic) return resolveSizeUnit(`${cyrillic[1] ? "KMGTP"["кмгтп".indexOf(cyrillic[1].toLowerCase())] : ""}${cyrillic[2] ? "i" : ""}${/б[иі]т/i.test(t) ? "bit" : "B"}`);
  const match = /^([kmgtp])(i)?(b|bits?|bytes?|o|octets?)?$/i.exec(t);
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

/** Parses "1.5 GiB", "512MB", "100 Mbit" or a bare number (using `defaultUnit`). Returns the size in bits, `exact` to the last digit, and what could mean two things. */
export function parseSize(input: string, defaultUnit = "B"): { bits: number; exact: Exact; unit: SizeUnit; value: number; doubts: Say[] } {
  const match = /^(.*?\d[.,]?(?:e[+-]?\d+)?)\s*(\p{L}[\p{L}/]*)?$/iu.exec(input.trim());
  const number = match ? readNumber(match[1]) : null;
  if (!match || !number) throw new UnitParseError("Enter a number, optionally followed by a unit such as MB or GiB.");
  if (number.value < 0) throw new UnitParseError("Enter a number that is zero or more.");
  const unit = match[2] ? resolveSizeUnit(match[2]) : sizeUnit(defaultUnit);
  if (!unit) throw new UnitParseError("“{unit}” is not a unit this tool knows.", { unit: match[2] });
  const bits = times(number.exact, BigInt(unit.bits));
  const doubts = number.doubt ? [number.doubt] : [];
  if (match[2] && LETTER.test(match[2])) doubts.push(say("{unit} alone is read in steps of 1024, as ls, nginx, PHP and Java do. Kubernetes counts in steps of 1000.", { unit: match[2] }));
  if (match[2] && /^[KMGTP]i?b$/.test(match[2])) doubts.push(say("{unit} is read as bits, because of its small b. For bytes write {other}.", { unit: match[2], other: `${match[1]} ${match[2].slice(0, -1)}B` }));
  return { bits: toNumber(bits), exact: bits, unit, value: number.value, doubts };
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
  mo: "mo", mon: "mo", mons: "mo", month: "mo", months: "mo",
  y: "y", yr: "y", yrs: "y", year: "y", years: "y",
};

export function durationUnit(id: string): DurationUnit {
  const unit = DURATION_UNITS.find((u) => u.id === id);
  if (!unit) throw new Error(`Unknown unit ${id}`);
  return unit;
}

const inNanoseconds = (amount: Exact, unit: string): Exact => times(amount, BigInt(durationUnit(unit).ns));

/** The parts of a clock time or of an ISO 8601 duration, each with its unit. */
function added(amounts: (string | undefined)[], units: string[], negative: boolean): Exact {
  const total = amounts.reduce((sum, amount, index) => (amount ? plus(sum, inNanoseconds(exact(amount.replace(",", ".")), units[index])) : sum), ZERO);
  return negative ? times(total, -1n) : total;
}

const unitNamed = (word: string): string | undefined => {
  const name = [word, word.toLowerCase()].find((key) => Object.hasOwn(DURATION_ALIASES, key));
  return name && DURATION_ALIASES[name];
};
const BELOW: Record<string, string> = { h: "min", min: "s" };

type Parts = { parts: { amount: Exact; unit: string }[]; doubts: Say[] };

/** Reads "1d 2h 30m", "90 minutes" and "1h30". Null when anything else stands between the parts. */
function readList(text: string): Parts | null {
  // Commas between the parts of a list, not the ones inside a number.
  const body = text.replace(/,(?!\d)|(?<!\d),|\band\b/gi, " ");
  const found = [...body.matchAll(/(?<![\d.,])(\d[\d.,]*|\.\d+)\s*([\p{L}\p{M}]+)(?:\.(?!\d))?/gu)];
  const parts: Parts["parts"] = [];
  const doubts: Say[] = [];
  let [end, small, months] = [0, false, false];
  for (const [index, { 0: whole, 1: digits, 2: word, index: at }] of found.entries()) {
    if (body.slice(end, at).trim()) return null;
    end = at + whole.length;
    let unit = unitNamed(word);
    if (!unit) throw new UnitParseError("“{unit}” is not a time unit this tool knows.", { unit: word });
    // 1M is a month, but 1H 30M and 5M 30S are written with the same letter.
    if (word === "M" && !small && !["s", "ms", "us", "ns"].includes(unitNamed(found[index + 1]?.[2] ?? "") ?? "")) unit = "mo";
    months ||= word === "M" && unit === "mo";
    small ||= !["y", "mo"].includes(unit);
    const number = readNumber(digits);
    if (!number) return null;
    if (number.doubt && !doubts.length) doubts.push(number.doubt);
    parts.push({ amount: number.exact, unit });
  }
  const last = parts.at(-1);
  if (!last) return null;
  // 1h30 leaves out the name of the last unit.
  const rest = body.slice(end).trim();
  if (rest && !(BELOW[last.unit] && /^\d{1,2}$/.test(rest))) return null;
  if (rest) parts.push({ amount: exact(rest), unit: BELOW[last.unit] });
  if (months) doubts.push(say("M is read as months, as systemd and nginx do. A small m stands for minutes."));
  return { parts, doubts };
}

const ISO = /^([+-])?P(?:(\d+(?:[.,]\d+)?)Y)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)W)?(?:(\d+(?:[.,]\d+)?)D)?(?:T(?:(\d+(?:[.,]\d+)?)H)?(?:(\d+(?:[.,]\d+)?)M)?(?:(\d+(?:[.,]\d+)?)S)?)?$/i;
const CLOCK = /^([+-])?(?:(\d+):)?(\d+):(\d+(?:[.,]\d+)?)$/;
/** ps writes 2-03:04:05 for two days and three hours, .NET writes 2.03:04:05. */
const DAYS_AND_CLOCK = /^(-)?(\d+)[-.](\d\d):(\d\d):(\d\d(?:[.,]\d+)?)$/;

/**
 * Parses a duration into nanoseconds, to the last digit. Accepts unit lists ("1d 2h 30m", "1.5 hours", "250ms"), clock
 * notation ("1:30:00", "02:05.5"), both together ("1 day, 2:30:00"), ISO 8601 ("PT1H30M", "P2DT12H") and a bare number
 * in `defaultUnit`. What could mean two things is in `doubts`.
 */
export function parseDuration(input: string, defaultUnit = "s"): { length: Exact; doubts: Say[] } {
  const text = input.trim().replace(/\s+/g, " ");
  if (text === "") throw new UnitParseError("Enter a duration.");
  const bare = readNumber(text);
  if (bare) return { length: inNanoseconds(bare.exact, defaultUnit), doubts: bare.doubt ? [bare.doubt] : [] };

  const iso = ISO.exec(text);
  if (iso && !/^[+-]?PT?$/i.test(text)) return { length: added(iso.slice(2), ["y", "mo", "w", "d", "h", "min", "s"], iso[1] === "-"), doubts: [] };
  const days = DAYS_AND_CLOCK.exec(text);
  if (days) return { length: added(days.slice(2), ["d", "h", "min", "s"], days[1] === "-"), doubts: [] };
  const clock = CLOCK.exec(text);
  if (clock) {
    const doubts = clock[2] === undefined && /^\d+$/.test(clock[4]) ? [say("Read as minutes and seconds. For hours and minutes write {other}.", { other: `${text}:00` })] : [];
    return { length: added(clock.slice(2), ["h", "min", "s"], clock[1] === "-"), doubts };
  }

  // Python and PostgreSQL write 1 day, 2:30:00, uptime writes 3 days, 4:05. There a sign counts only for its own part.
  const gap = text.lastIndexOf(" ");
  const behind = gap < 0 ? null : CLOCK.exec(text.slice(gap + 1));
  const front = behind ? withoutEnd(text.slice(0, gap), ",") : text;
  const unsigned = front.replace(/^[+-] ?/, "");
  const list = behind && /^\d+$/.test(unsigned) ? { parts: [{ amount: exact(unsigned), unit: "d" }], doubts: [] } : readList(unsigned);
  if (!list || (behind && list.parts.some(({ unit }) => !["d", "w", "mo", "y"].includes(unit)))) {
    throw new UnitParseError("Could not read that duration. Try “1h 30m”, “90 minutes”, “1:30:00” or “PT1H30M”.");
  }
  const total = list.parts.reduce((sum, { amount, unit }) => plus(sum, inNanoseconds(amount, unit)), ZERO);
  const length = front.startsWith("-") ? times(total, -1n) : total;
  if (!behind) return { length, doubts: list.doubts };
  const [, sign, hours, middle, last] = behind;
  return { length: plus(length, hours === undefined ? added([middle, last], ["h", "min"], sign === "-") : added([hours, middle, last], ["h", "min", "s"], sign === "-")), doubts: list.doubts };
}

/** Seconds that somebody else has counted, in nanoseconds. */
export const ofSeconds = (seconds: number | string): Exact => moved(exact(String(seconds)), 9);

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
