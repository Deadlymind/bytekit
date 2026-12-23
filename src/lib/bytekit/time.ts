import { moved, parted, plain } from "./exact";
import { InputError } from "./input-error";
import { readNumber } from "./number";
import { type Say, say } from "./say";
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

/** What the parts of a date stand in order of: "count" is a week or the number of a day, "bare" are digits without anything between them. */
export type DateOrder = "year" | "day" | "month" | "name" | "count" | "bare";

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
  /** How a date was written. */
  date?: { order: DateOrder; timed: boolean; zoned: boolean };
  /** What to know when the text could also mean another time. */
  notes: { level: "info" | "warn"; says: Say }[];
}

export class TimeParseError extends InputError {}

const MAX_MS = 8.64e15;

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** What the names of zones stand for. IST and BST have several meanings and are left out; CST has two, and that is said. */
const ZONES: Record<string, string> = {
  ...{ Z: "Z", UTC: "Z", GMT: "Z", UT: "Z", WET: "+00:00", WEST: "+01:00", CET: "+01:00", CEST: "+02:00", EET: "+02:00", EEST: "+03:00", MSK: "+03:00" },
  ...{ EST: "-05:00", EDT: "-04:00", CST: "-06:00", CDT: "-05:00", MST: "-07:00", MDT: "-06:00", PST: "-08:00", PDT: "-07:00" },
  ...{ HKT: "+08:00", JST: "+09:00", KST: "+09:00", AEST: "+10:00", AEDT: "+11:00", NZST: "+12:00", NZDT: "+13:00" },
};

const BARE = /^(\d{4})(\d\d)(\d\d)(?:(\d\d)(\d\d)(\d\d))?$/;
const PACKED = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)?(?!\d)(.*)$/i;
const NUMBERS = /^(\d{1,4})([-/.])(\d{1,2})\2(\d{4}|\d{1,2})(?!\d)(.*)$/;
/** Years beyond 9999 have a sign and six digits. */
const FAR = /^([+-]\d{6})-(\d\d)-(\d\d)(.*)$/;
const MONTH = /^(\d{4})-(\d\d)$/;
/** 2023-W46-2 is a week and a day in it, 2023-318 the number of a day. */
const COUNTED = /^(\d{4})-(?:W(\d\d)(?:-([1-7]))?|(\d{3}))$/i;

const lettered = (pattern: string) => new RegExp(`^${pattern.replace("NAME", `(${MONTHS.join("|")})[a-z]*\\.?`)}$`, "i");
/** Dates with the month in letters, and the groups that hold the year, the month, the day and the rest. */
const LETTERED: [shape: RegExp, year: number, month: number, day: number, rest: number][] = [
  [lettered(String.raw`(\d{1,2})(?:st|nd|rd|th)?([ /-])NAME,?\2(\d{4}(?!\d)|\d\d(?![\d:]))(.*)`), 4, 3, 1, 5],
  [lettered(String.raw`NAME (\d{1,2})(?:st|nd|rd|th)?,? (\d{4}(?!\d)|\d\d(?![\d:]))(.*)`), 3, 1, 2, 4],
  // The program date writes the year last: Nov 14 22:13:20 CET 2023.
  [lettered(String.raw`NAME (\d{1,2})( \d{1,2}:.*) (\d{4})`), 4, 1, 2, 3],
  [lettered(String.raw`(\d{1,2}) NAME( \d{1,2}:.*) (\d{4})`), 4, 2, 1, 3],
  [lettered(String.raw`(\d{4})([ -])NAME\2(\d{1,2})(?!\d)(.*)`), 1, 3, 4, 5],
  [lettered(String.raw`NAME (\d{4})`), 2, 1, 0, 0],
];

type Day = { order: DateOrder; year: string; month: string; day: string; rest: string; doubt?: Say };

const two = (digits: string | number) => String(digits).padStart(2, "0");
/** 23 is 2023 and 69 is 1969, as C and Python count. */
const century = (year: string) => (year.length === 2 ? String(Number(year) + (Number(year) < 69 ? 2000 : 1900)) : year);

function countedDay(year: number, week: string | undefined, weekday = "1", number = "0"): Day | null {
  const january = Date.UTC(year, 0, 1);
  // The week with 4 January in it is the first one.
  const fourth = new Date(january + 3 * DAY).getUTCDay() || 7;
  const nth = week ? (Number(week) - 1) * 7 + Number(weekday) + 4 - fourth : Number(number);
  const at = new Date(january + (nth - 1) * DAY);
  if (week ? calendarFacts(at.getTime(), "UTC").isoWeek !== Number(week) : at.getUTCFullYear() !== year) return null;
  return { order: "count", year: String(at.getUTCFullYear()), month: two(at.getUTCMonth() + 1), day: two(at.getUTCDate()), rest: "" };
}

/** Finds the day at the start of a text, whatever order it is written in. The rest is the time of day. */
function readDay(text: string, bare: boolean): Day | null {
  const digits = (bare ? BARE : PACKED).exec(text);
  if (digits) {
    const [, year, month, day, hour, minute = "00", second = "00", rest = ""] = digits;
    return { order: bare ? "bare" : "year", year, month, day, rest: hour ? `T${hour}:${minute}:${second}${rest}` : "" };
  }
  const far = FAR.exec(text);
  if (far) return { order: "year", year: far[1], month: far[2], day: far[3], rest: far[4] };
  const whole = MONTH.exec(text);
  if (whole) return { order: "year", year: whole[1], month: whole[2], day: "01", rest: "" };
  const counted = COUNTED.exec(text);
  if (counted) return countedDay(Number(counted[1]), counted[2], counted[3], counted[4]);

  const numbers = NUMBERS.exec(text);
  if (numbers) {
    const [, first, between, second, last, rest] = numbers;
    if (first.length === 4) return last.length === 4 ? null : { order: "year", year: first, month: two(second), day: two(last), rest };
    if (first.length === 3 || last.length === 1 || (last.length === 2 && between === "-")) return null;
    const year = century(last);
    // With dots the day comes first. With strokes it does so in most countries, but not in the United States.
    const open = Number(first) <= 12 && Number(second) <= 12;
    if (open ? between === "." : Number(first) > 12) return { order: "day", year, month: two(second), day: two(first), rest };
    const other = `${year}-${two(second)}-${two(first)}`;
    const doubt = open && first !== second ? say("Read with the month first. With the day first it would be {other}.", { other }) : undefined;
    return { order: "month", year, month: two(first), day: two(second), rest, doubt };
  }

  for (const [shape, year, month, day, rest] of LETTERED) {
    const found = shape.exec(text);
    // Access logs put a colon between the day and the time.
    if (found) return { order: "name", year: century(found[year]), month: two(MONTHS.indexOf(found[month].toLowerCase()) + 1), day: day ? two(found[day]) : "01", rest: rest ? found[rest].replace(/^:/, " ") : "" };
  }
  return null;
}

/** Reads the time of day and the zone, and gives both as ISO 8601 writes them. Null when anything is left over. */
function readClock(rest: string): { clock: string; fraction: string; zone: string; leap: boolean; name?: string } | null {
  if (!rest) return { clock: "00:00:00", fraction: "", zone: "", leap: false };
  // Java and Temporal add the name of the zone in brackets, Go adds it after a space, JavaScript in words.
  const found = /^(?:,? (?:at )?|T)(\d{1,2})(?::(\d\d)(?::(\d\d)(?:[.,](\d+))?)?)?(?: ?([ap])\.?m\.?)?(?: ?(?:([a-z]{1,4})|(?:UTC|GMT)?([+-]\d\d?)(?::?(\d\d))?)(?: [a-z]{2,5}| \([^()]*\)|\[[^[\]]*\])*)?$/i.exec(rest);
  if (!found) return null;
  const [, hour, minute, second = "00", fraction = "", half, name, offset, minutes = "00"] = found;
  if ((!minute && !half) || (half && (Number(hour) < 1 || Number(hour) > 12))) return null;
  const zone = name ? ZONES[name.toUpperCase()] : offset ? `${offset[0]}${two(offset.slice(1))}:${minutes}` : "";
  if (zone === undefined) return null;
  const hours = half ? (Number(hour) % 12) + (half.toLowerCase() === "p" ? 12 : 0) : hour;
  // A leap second has no number of its own. Unix time gives it the one of the second behind it.
  const leap = second === "60";
  return { clock: `${two(hours)}:${minute ?? "00"}:${leap ? "59" : second}`, fraction: leap ? "" : fraction, zone, leap, name: name?.toUpperCase() };
}

/** Engines read 2023-02-29 as 1 March. A day that does not exist is a mistake to report, not to move. */
function exists({ year, month, day }: Day): boolean {
  const days = new Date(Date.UTC(2000 + (Number(year) % 400), Number(month), 0)).getUTCDate();
  return Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= days;
}

/** What to know about a reading of the clock that does not exist or comes twice, because the clocks are changed that night. */
export function clockChange(wanted: string, at: number, shows: (at: number) => string): Say | null {
  if (shows(at) !== wanted) return say("The clocks were put forward that day, so this time never came. You see the one that took its place.");
  const again = [HOUR, HOUR / 2, -HOUR, -HOUR / 2].some((step) => shows(at + step) === wanted);
  return again ? say("The clocks were put back that day, so this time came twice. You see the first one.") : null;
}
const onThisDevice = (at: number) => {
  const date = new Date(at);
  return `${two(date.getMonth() + 1)}-${two(date.getDate())}T${[date.getHours(), date.getMinutes(), date.getSeconds()].map(two).join(":")}`;
};

/**
 * Reads a Unix timestamp (in any of four units, optionally with decimals) or a date string. Dates without a zone are
 * read as UTC when `assumeUtc` is set and as local time otherwise. What could mean two things carries a note.
 *
 * Nothing is left to `Date.parse` but strict ISO 8601: beyond that engines differ, and they make up what is missing.
 * “Nov 14” becomes one in 2001, and “Room 7” the first of July that year.
 */
export function parseTime(input: string, unit: TimeUnit | "auto" = "auto", assumeUtc = false): ParsedTime {
  const text = input
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^\[(.*)\]$/, "$1")
    .replace(/ m=[+-]\d+\.\d+$/, "")
    .replaceAll("−", "-");
  if (text === "") throw new TimeParseError("Enter a timestamp or a date.");
  // As a number these would be a day in 1970 or one in the year 2611.
  const bare = unit === "auto" && /^(?:19|20)\d\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?:(?:[01]\d|2[0-3])[0-5]\d[0-5]\d)?$/.test(text);
  const short = text.length <= 120;
  const day = short ? readDay(text.replace(/^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,? /i, ""), bare) : null;
  const number = day ? null : readNumber(text.replace(/[_\s]/g, ""));
  if (number) {
    const used = unit === "auto" ? detectUnit(number.value) : unit;
    // 1700000000.123 seconds times 1000 is 1700000000122.9999 for a double, and a millisecond is lost.
    const [whole, rest] = parted(moved(number.exact, TO_MS[used]));
    const ms = Number(whole);
    if (Math.abs(ms) > MAX_MS) throw new TimeParseError("That number is outside the range a date can hold (±275,760 years).");
    return { ms, finer: plain(rest).slice(2), kind: "unix", unit: used, guessed: unit === "auto", notes: [] };
  }
  const time = day && readClock(day.rest);
  if (day && time) {
    const date = `${day.year}-${day.month}-${day.day}`;
    if (!exists(day)) throw new TimeParseError("{date} is not a day that exists.", { date });
    const ms = Date.parse(`${date}T${time.clock}.${time.fraction.slice(0, 3).padEnd(3, "0")}${time.zone || (assumeUtc ? "Z" : "")}`) + (time.leap ? 1000 : 0);
    // Leap seconds come at the end of June or December, at no other time.
    const rare = time.leap && !/-0[17]-01T00:00:00/.test(Number.isNaN(ms) ? "" : new Date(ms).toISOString());
    if (!Number.isNaN(ms) && !rare) {
      const [timed, zoned] = [day.rest !== "", time.zone !== ""];
      const notes: ParsedTime["notes"] = [];
      if (day.order === "bare") notes.push({ level: "info", says: say("Read as year, month and day. Pick a unit above if it is a number.") });
      if (day.doubt) notes.push({ level: "warn", says: day.doubt });
      if (time.name === "CST") notes.push({ level: "warn", says: say("CST is read as the time of Chicago, UTC−6. For China write {other}.", { other: `${date} ${time.clock} +0800` }) });
      const change = timed && !zoned && !assumeUtc && !time.leap && !time.clock.startsWith("24") ? clockChange(`${day.month}-${day.day}T${time.clock}`, ms, onThisDevice) : null;
      if (change) notes.push({ level: "warn", says: change });
      return { ms, finer: time.fraction.slice(3, 23).replace(/0+$/, ""), kind: "date", date: { order: day.order, timed, zoned }, notes };
    }
  }
  if (short && /^(?:[a-z]{3,9},? )?(?:\d{1,2} )?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?: \d{1,2})?(?:,? \d{1,2}:.*)?$/i.test(text) && /\d/.test(text)) throw new TimeParseError("There is no year in that date. Write it like 2023-11-14.");
  throw new TimeParseError("Could not read that as a date. Try ISO 8601, such as 2025-03-14T09:26:53Z, or a Unix timestamp.");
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

