import { moved, parted, plain } from "./exact";
import { InputError } from "./input-error";
import { readNumber } from "./number";
/** Unix timestamps, ISO 8601 and time zones. Zone maths goes through `Intl`, so it follows the browser's tz database. */

export type TimeUnit = "s" | "ms" | "us" | "ns";

export const TIME_UNIT_LABELS: Record<TimeUnit, string> = { s: "seconds", ms: "milliseconds", us: "microseconds", ns: "nanoseconds" };

/** How far the point moves on the way to milliseconds. */
const TO_MS: Record<TimeUnit, number> = { s: 3, ms: 0, us: -3, ns: -6 };

/** Guesses the unit of a Unix timestamp from its size. Seconds stay plausible until the year 5138. */
export function detectUnit(value: number): TimeUnit {
  const abs = Math.abs(value);
  if (abs < 1e11) return "s";
  if (abs < 1e14) return "ms";
  if (abs < 1e17) return "us";
  return "ns";
}

export interface ParsedTime {
  /** Whole milliseconds since the Unix epoch. */
  ms: number;
  /** The digits behind them, as far as there were any: "456789" for 20.123456789 seconds. */
  finer: string;
  kind: "unix" | "date";
  /** The unit that was used, for Unix input. */
  unit?: TimeUnit;
  /** True when the unit was guessed. */
  guessed?: boolean;
}

export class TimeParseError extends InputError {}

const MAX_MS = 8.64e15;

/**
 * Reads a Unix timestamp (in any of four units, optionally with decimals) or a date string. Date strings
 * without an offset are read as UTC when `assumeUtc` is set and as local time otherwise.
 */
export function parseTime(input: string, unit: TimeUnit | "auto" = "auto", assumeUtc = false): ParsedTime {
  // Whoever writes a date with dots begins with the day. Engines take 11.12.2023 for the twelfth of November.
  const text = input.trim().replace(/\s+/g, " ").replace(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?!\d)(?:,? )?/, (_, day: string, month: string, year: string) => `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")} `).trim();
  if (text === "") throw new TimeParseError("Enter a timestamp or a date.");
  const number = readNumber(text.replace(/[_\s]/g, ""));
  if (number) {
    const used = unit === "auto" ? detectUnit(number.value) : unit;
    // 1700000000.123 seconds times 1000 is 1700000000122.9999 for a double, and a millisecond is lost.
    const [whole, rest] = parted(moved(number.exact, TO_MS[used]));
    const ms = Number(whole);
    if (Math.abs(ms) > MAX_MS) throw new TimeParseError("That number is outside the range a date can hold (±275,760 years).");
    return { ms, finer: plain(rest).slice(2), kind: "unix", unit: used, guessed: unit === "auto" };
  }
  let candidate = text;
  let finer = "";
  // Access logs write 14/Nov/2023:22:13:20 +0000.
  const logged = /^\[?(\d{2})\/([a-z]{3})\/(\d{4}):(\d{2}:\d{2}:\d{2})\s*([+-]\d{4})\]?$/i.exec(text);
  if (logged) candidate = logged.slice(1).join(" ");
  // "2024-05-01 12:30:00" is not strictly ISO; make it so. Date-only ISO strings are UTC by definition.
  // Python and Log4j put a comma in front of the milliseconds, Go adds the name of the zone after its offset.
  const isoLike = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?)\s*(?:(Z|UTC|GMT)|([+-]\d{2}:?\d{2})(?: [A-Z]{2,5})?)?$/i.exec(text);
  if (isoLike) {
    const [, day, time, utc, offset] = isoLike;
    const [clock, fraction = ""] = time.split(/[.,]/);
    finer = fraction.slice(3, 23).replace(/0+$/, "");
    const zone = utc || (!offset && assumeUtc) ? "Z" : (offset?.replace(/^(...)(\d\d)$/, "$1:$2") ?? "");
    candidate = `${day}T${clock}${fraction ? `.${fraction.slice(0, 3)}` : ""}${zone}`;
  }
  // Chrome reads 2023-02-29 as 1 March. A day that does not exist is a mistake to report, not to move.
  const ymd = /^(\d{4})-(\d{2})-(\d{2})(?!\d)/.exec(text);
  if (ymd) {
    const [year, month, day] = [Number(ymd[1]), Number(ymd[2]), Number(ymd[3])];
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
    if (days === undefined || day < 1 || day > days) throw new TimeParseError("{date} is not a day that exists.", { date: ymd[0] });
  }
  // They also make up what is missing: “Nov 14” becomes one in 2001, and “Room 7” is the first of July that year.
  const named = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(text);
  const numbers = text.replace(/\d{1,2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?\s*(?:[ap]m)?\s*(?:[+-]\d{2}:?\d{2}\b)?/gi, " ").match(/\d+/g) ?? [];
  const complete = numbers.some((digits) => digits.length > 2) || numbers.length > (named ? 1 : 2);
  if (!complete && named && numbers.length) throw new TimeParseError("There is no year in that date. Write it like 2023-11-14.");
  let ms = complete ? Date.parse(candidate) : Number.NaN;
  // "14 Nov 2023 22:13" has no zone, so the engine reads it as local time. Honour "read as UTC" for it too.
  const hasZone = /(?:\b(?:Z|UTC|GMT|[ECMP][SD]T)\b|\d:\d{2}(?::\d{2}(?:\.\d+)?)?\s*(?:[ap]m)?\s*[+-]\d{2}:?\d{2}\b)/i.test(text);
  if (!isoLike && assumeUtc && !Number.isNaN(ms) && !hasZone && !/^\d{4}(?:-\d{2}){0,2}$/.test(text)) {
    const d = new Date(ms);
    ms = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds());
  }
  if (Number.isNaN(ms)) throw new TimeParseError("Could not read that as a date. Try ISO 8601, such as 2025-03-14T09:26:53Z, or a Unix timestamp.");
  return { ms, finer, kind: "date" };
}

/** Whole ones of a unit. `finer` are the digits below the millisecond. */
export function toUnit(ms: number, unit: TimeUnit, finer = ""): string {
  if (unit === "s") return String(Math.floor(ms / 1000));
  const more = -TO_MS[unit];
  return (BigInt(`${Math.floor(ms)}${"0".repeat(more)}`) + BigInt(finer.slice(0, more).padEnd(more, "0") || 0)).toString();
}

/** ISO 8601 in UTC with all the digits that were given. */
export const isoOf = ({ ms, finer }: ParsedTime): string => new Date(ms).toISOString().replace("Z", `${finer}Z`);

const formatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      era: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

export interface WallTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
}

/** The calendar date and clock time that `ms` shows in `timeZone`. */
export function wallTime(ms: number, timeZone: string): WallTime {
  const parts: Record<string, string> = {};
  for (const part of partsFormatter(timeZone).formatToParts(new Date(ms))) parts[part.type] = part.value;
  let year = Number(parts.year);
  if (parts.era && /^b/i.test(parts.era)) year = 1 - year;
  return {
    year,
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second),
    millisecond: ((Math.floor(ms) % 1000) + 1000) % 1000,
  };
}

function wallAsUtc(w: WallTime): number {
  const date = new Date(0);
  date.setUTCFullYear(w.year, w.month - 1, w.day);
  date.setUTCHours(w.hour, w.minute, w.second, w.millisecond);
  return date.getTime();
}

/** Offset of `timeZone` from UTC at the instant `ms`, in seconds (positive east of Greenwich). */
export function offsetSeconds(ms: number, timeZone: string): number {
  return Math.round((wallAsUtc(wallTime(ms, timeZone)) - Math.floor(ms)) / 1000);
}
/** The same in whole minutes, the way ISO 8601 writes it. */
export const offsetMinutes = (ms: number, timeZone: string): number => Math.round(offsetSeconds(ms, timeZone) / 60);

/** "+01:00", and "-03:30:52" for the zones that were off by seconds until the 1930s. */
export function exactOffset(ms: number, timeZone: string): string {
  const seconds = offsetSeconds(ms, timeZone);
  const rest = Math.abs(seconds) % 60;
  if (!rest) return formatOffset(seconds / 60);
  return `${formatOffset(Math.sign(seconds) * Math.floor(Math.abs(seconds) / 60) || 0)}:${String(rest).padStart(2, "0")}`;
}

export function formatOffset(minutes: number, colon = true): string {
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  return `${sign}${hh}${colon ? ":" : ""}${mm}`;
}

const pad = (n: number, width = 2) => String(Math.abs(n)).padStart(width, "0");

/** ISO 8601 with the zone's own offset, for example `2025-03-14T10:26:53.000+01:00`. */
export function isoInZone(ms: number, timeZone: string, withMillis = true, finer = ""): string {
  const offset = offsetMinutes(ms, timeZone);
  // There is no room for the seconds of an old offset. The text still has to name the right moment.
  const w = offsetSeconds(ms, timeZone) % 60 ? wallTime(ms + offset * 60000, "UTC") : wallTime(ms, timeZone);
  const year = w.year < 0 ? `-${pad(w.year, 6)}` : w.year > 9999 ? `+${pad(w.year, 6)}` : pad(w.year, 4);
  const millis = withMillis ? `.${pad(w.millisecond, 3)}${finer}` : "";
  return `${year}-${pad(w.month)}-${pad(w.day)}T${pad(w.hour)}:${pad(w.minute)}:${pad(w.second)}${millis}${offset === 0 ? "Z" : formatOffset(offset)}`;
}

/**
 * The instant at which clocks in `timeZone` show the given wall time. A time skipped by a daylight
 * saving jump is moved forward by the size of the jump; a repeated time resolves to its first occurrence.
 */
export function zonedTimeToUtc(wall: WallTime, timeZone: string): number {
  const target = wallAsUtc(wall);
  let guess = target - offsetSeconds(target, timeZone) * 1000;
  const second = target - offsetSeconds(guess, timeZone) * 1000;
  if (second !== guess) {
    // Near a transition the two estimates differ; prefer the one that reproduces the wall time, else the earlier.
    const firstOk = wallAsUtc(wallTime(guess, timeZone)) === target;
    const secondOk = wallAsUtc(wallTime(second, timeZone)) === target;
    if (firstOk && secondOk) guess = Math.min(guess, second);
    else if (secondOk) guess = second;
    else if (!firstOk) guess = Math.max(guess, second);
  }
  return guess;
}

/** Parses the value of an `<input type="datetime-local">` (`YYYY-MM-DDTHH:mm[:ss[.SSS]]`). */
export function parseWallTime(text: string): WallTime | null {
  const m = /^([+-]?\d{4,6})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(text.trim());
  if (!m) return null;
  const wall: WallTime = {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
    hour: Number(m[4]),
    minute: Number(m[5]),
    second: Number(m[6] ?? 0),
    millisecond: Number((m[7] ?? "0").padEnd(3, "0")),
  };
  if (wall.month < 1 || wall.month > 12 || wall.day < 1 || wall.day > 31 || wall.hour > 23 || wall.minute > 59 || wall.second > 59) return null;
  return wall;
}

export function wallTimeToInput(w: WallTime, withSeconds = true): string {
  return `${pad(w.year, 4)}-${pad(w.month)}-${pad(w.day)}T${pad(w.hour)}:${pad(w.minute)}${withSeconds ? `:${pad(w.second)}` : ""}`;
}

const RELATIVE_STEPS: [number, Intl.RelativeTimeFormatUnit][] = [
  [60, "second"],
  [60, "minute"],
  [24, "hour"],
  [7, "day"],
];

/** Whole months between two moments, by the calendar: from the 14th to the 14th, whatever lies between. */
function monthsBetween(from: number, to: number): number {
  const [start, end] = [new Date(Math.min(from, to)), new Date(Math.max(from, to))];
  const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  start.setUTCMonth(start.getUTCMonth() + months);
  return start > end ? months - 1 : months;
}

/** "3 hours ago", "in 2 days", "now". */
export function relativeTime(ms: number, now: number, locale = "en"): string {
  let value = (ms - now) / 1000;
  if (Math.abs(value) < 1) return locale === "en" ? "now" : new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(0, "second");
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "always" });
  const months = monthsBetween(ms, now);
  if (months) return formatter.format(Math.sign(value) * (months < 12 ? months : Math.floor(months / 12)), months < 12 ? "month" : "year");
  for (const [size, unit] of RELATIVE_STEPS) {
    if (Math.abs(value) < size) return formatter.format(Math.trunc(value), unit);
    value /= size;
  }
  return formatter.format(Math.trunc(value), "week");
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export interface CalendarFacts {
  weekday: string;
  dayOfYear: number;
  /** ISO 8601 week number and the year it belongs to. */
  isoWeek: number;
  isoWeekYear: number;
  leapYear: boolean;
  quarter: number;
}

export function calendarFacts(ms: number, timeZone: string): CalendarFacts {
  const w = wallTime(ms, timeZone);
  const date = new Date(0);
  date.setUTCFullYear(w.year, w.month - 1, w.day);
  const midnight = date.getTime();
  const weekdayIndex = date.getUTCDay();
  const yearStart = new Date(0);
  yearStart.setUTCFullYear(w.year, 0, 1);
  const dayOfYear = Math.round((midnight - yearStart.getTime()) / 86_400_000) + 1;
  // ISO week: the week with the year's first Thursday is week 1.
  const thursday = new Date(midnight);
  thursday.setUTCDate(thursday.getUTCDate() + 3 - ((weekdayIndex + 6) % 7));
  const isoWeekYear = thursday.getUTCFullYear();
  const firstThursday = new Date(0);
  firstThursday.setUTCFullYear(isoWeekYear, 0, 4);
  const isoWeek = 1 + Math.round((thursday.getTime() - firstThursday.getTime()) / 86_400_000 / 7 - (3 - ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return {
    weekday: DAY_NAMES[weekdayIndex],
    dayOfYear,
    isoWeek,
    isoWeekYear,
    leapYear: (w.year % 4 === 0 && w.year % 100 !== 0) || w.year % 400 === 0,
    quarter: Math.floor((w.month - 1) / 3) + 1,
  };
}

/** RFC 2822 / RFC 7231 style date in UTC: `Fri, 14 Mar 2025 09:26:53 GMT`. */
export function httpDate(ms: number): string {
  return new Date(ms).toUTCString();
}

/** A short human-readable date in the zone, with the zone's abbreviation. */
export function humanInZone(ms: number, timeZone: string, locale = "en-GB"): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  }).format(new Date(ms));
}

