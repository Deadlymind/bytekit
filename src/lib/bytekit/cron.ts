import { InputError } from "./input-error";
/**
 * Cron expressions: parsing, a plain-language description and upcoming run times.
 *
 * Supports the standard five fields (minute, hour, day of month, month, day of week), an optional
 * leading seconds field, `*`, lists, ranges, steps, month and weekday names, and the `@daily` style
 * shortcuts. Quartz extensions (`L`, `W`, `#`) are not supported.
 */

export class CronError extends InputError {}

type FieldName = "second" | "minute" | "hour" | "dayOfMonth" | "month" | "dayOfWeek";

interface FieldSpec {
  name: FieldName;
  /** Inside a sentence, and at its beginning. */
  label: string;
  title: string;
  min: number;
  max: number;
  names?: string[];
}

const MONTH_NAMES = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DAY_NAMES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTH_FULL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const SPECS: Record<FieldName, FieldSpec> = {
  second: { name: "second", label: "second", title: "Second", min: 0, max: 59 },
  minute: { name: "minute", label: "minute", title: "Minute", min: 0, max: 59 },
  hour: { name: "hour", label: "hour", title: "Hour", min: 0, max: 23 },
  dayOfMonth: { name: "dayOfMonth", label: "day of month", title: "Day of month", min: 1, max: 31 },
  month: { name: "month", label: "month", title: "Month", min: 1, max: 12, names: MONTH_NAMES },
  dayOfWeek: { name: "dayOfWeek", label: "day of week", title: "Day of week", min: 0, max: 7, names: DAY_NAMES },
};

interface Part {
  /** Start and end of the range, inclusive. A single value has start === end. */
  start: number;
  end: number;
  step: number;
  /** Written with `*`. */
  wildcard: boolean;
  /** Written with an explicit `/step`. */
  stepped: boolean;
}

export interface CronField {
  name: FieldName;
  source: string;
  /** True for `*` or `?`: the field does not restrict anything. */
  any: boolean;
  parts: Part[];
  /** Sorted values the field allows. Day of week is normalised to 0–6 with Sunday as 0. */
  values: number[];
}

export interface CronExpression {
  source: string;
  /** What a line of a crontab runs. */
  command: string;
  /** The expression after expanding a shortcut such as `@daily`. */
  expanded: string;
  hasSeconds: boolean;
  second: CronField;
  minute: CronField;
  hour: CronField;
  dayOfMonth: CronField;
  month: CronField;
  dayOfWeek: CronField;
}

const MACROS: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

function parseValue(token: string, spec: FieldSpec): number {
  const lower = token.toLowerCase();
  if (spec.names) {
    const index = spec.names.indexOf(lower.slice(0, 3));
    if (index !== -1 && (lower.length === 3 || lower === (spec.name === "month" ? MONTH_FULL : DAY_FULL)[index].toLowerCase())) return index + spec.min;
  }
  if (!/^\d+$/.test(token)) {
    if (/[LW#]/.test(token)) throw new CronError("“{token}” uses Quartz syntax (L, W or #), which standard cron does not have.", { token });
    throw new CronError("“{token}” is not a valid {field}.", { token, field: spec.label });
  }
  const value = Number(token);
  if (value < spec.min || value > spec.max) throw new CronError("{field} must be between {min} and {max}, but got {value}.", { field: spec.title, min: spec.min, max: spec.max, value: token });
  return value;
}

function parseField(source: string, spec: FieldSpec): CronField {
  if (source === "") throw new CronError("The {field} field is empty.", { field: spec.label });
  const parts: Part[] = [];
  const values = new Set<number>();
  for (const item of source.split(",")) {
    if (item === "") throw new CronError("The {field} field has an empty item (check for a stray comma).", { field: spec.label });
    const [rangeText, stepText, extra] = item.split("/");
    if (extra !== undefined) throw new CronError("“{item}” has more than one “/”.", { item });
    let step = 1;
    if (stepText !== undefined) {
      if (!/^\d+$/.test(stepText) || Number(stepText) === 0) throw new CronError("The step in “{item}” must be a whole number above zero.", { item });
      step = Number(stepText);
    }
    let start: number;
    let end: number;
    const wildcard = rangeText === "*" || rangeText === "?";
    if (wildcard) {
      start = spec.min;
      end = spec.name === "dayOfWeek" ? 6 : spec.max;
    } else if (rangeText.includes("-")) {
      const [a, b, more] = rangeText.split("-");
      if (more !== undefined || a === "" || b === "") throw new CronError("“{range}” is not a valid range.", { range: rangeText });
      start = parseValue(a, spec);
      end = parseValue(b, spec);
      if (start > end) throw new CronError("The range “{range}” runs backwards. Write it as two ranges instead.", { range: rangeText });
    } else {
      start = parseValue(rangeText, spec);
      // "5/15" means "from 5 to the end, every 15".
      end = stepText !== undefined ? (spec.name === "dayOfWeek" ? 6 : spec.max) : start;
    }
    parts.push({ start, end, step, wildcard, stepped: stepText !== undefined });
    for (let v = start; v <= end; v += step) values.add(spec.name === "dayOfWeek" ? v % 7 : v);
  }
  const any = parts.length === 1 && parts[0].wildcard && parts[0].step === 1;
  return { name: spec.name, source, any, parts, values: [...values].sort((a, b) => a - b) };
}

/** What a field can begin with. Behind five of them anything else is the command in a line of a crontab. */
const FIELD = /^(?:[*?]|\d+(?:\s|$|[-/,#L])|(?:mon|tue|wed|thu|fri|sat|sun)(?:\s|$|[-/,#])|L(?:\s|$))/i;

export function parseCron(input: string): CronExpression {
  const line = input.trim();
  if (line === "") throw new CronError("Enter a cron expression, such as */15 9-17 * * 1-5.");
  const behind = (line.startsWith("@") ? /^\S+\s+(\S[\s\S]*)$/ : /^(?:\S+\s+){5}(\S[\s\S]*)$/).exec(line)?.[1] ?? "";
  const command = line.startsWith("@") || !FIELD.test(behind) ? behind : "";
  const source = line.slice(0, line.length - command.length).trim().replace(/\s+/g, " ");
  let expanded = source;
  if (source.startsWith("@")) {
    const macro = MACROS[source.toLowerCase()];
    if (source.toLowerCase() === "@reboot") throw new CronError("@reboot runs once when the cron daemon starts, so it has no schedule to show.");
    if (!macro) throw new CronError("“{source}” is not a known shortcut. Try @hourly, @daily, @weekly, @monthly or @yearly.", { source });
    expanded = macro;
  }
  const fields = expanded.split(" ");
  if (fields.length !== 5 && fields.length !== 6) {
    throw new CronError("A cron expression has 5 fields (minute hour day-of-month month day-of-week), or 6 with seconds first. This has {count}.", { count: fields.length });
  }
  const hasSeconds = fields.length === 6;
  const [sec, min, hour, dom, month, dow] = hasSeconds ? fields : ["0", ...fields];
  return {
    source,
    command,
    expanded,
    hasSeconds,
    second: parseField(sec, SPECS.second),
    minute: parseField(min, SPECS.minute),
    hour: parseField(hour, SPECS.hour),
    dayOfMonth: parseField(dom, SPECS.dayOfMonth),
    month: parseField(month, SPECS.month),
    dayOfWeek: parseField(dow, SPECS.dayOfWeek),
  };
}

// --- Description -----------------------------------------------------------------------------

function joinList(items: string[], word = "and"): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} ${word} ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} ${word} ${items.at(-1)}`;
}

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

const two = (n: number) => String(n).padStart(2, "0");

/**
 * Steps that do not fit the hour, the day or the year start anew each time, so "every 7 minutes" would be wrong:
 * such a field is described by its values.
 */
function settled(field: CronField): CronField {
  const cycle: Partial<Record<FieldName, number>> = { second: 60, minute: 60, hour: 24 };
  const whole = cycle[field.name];
  const uneven = field.parts.some(({ start, end, step, stepped }) => {
    if (!stepped || step === 1) return false;
    if (whole) return end === SPECS[field.name].max && (Math.floor((end - start) / step) + 1) * step !== whole;
    return field.values.length <= 7;
  });
  return uneven ? { ...field, parts: field.values.map((value) => ({ start: value, end: value, step: 1, wildcard: false, stepped: false })) } : field;
}

/** Describes a field such as minutes or hours: "every 5 minutes", "minutes 0, 15 and 30", "every minute from 10 through 20". */
function describeNumeric(field: CronField, unit: string, format: (n: number) => string = String): string {
  if (field.any) return `every ${unit}`;
  const pieces = field.parts.map((part) => {
    const spec = SPECS[field.name];
    const full = part.start === spec.min && part.end === spec.max;
    if (part.stepped && part.step > 1) {
      if (part.wildcard || full) return `every ${part.step} ${unit}s`;
      if (part.end === spec.max) return `every ${part.step} ${unit}s starting at ${unit} ${format(part.start)}`;
      return `every ${part.step} ${unit}s from ${format(part.start)} through ${format(part.end)}`;
    }
    if (part.wildcard || full) return `every ${unit}`;
    if (part.start === part.end) return format(part.start);
    return `every ${unit} from ${format(part.start)} through ${format(part.end)}`;
  });
  const singles = field.parts.every((p) => p.start === p.end && !p.stepped);
  if (singles) return `${unit}${pieces.length > 1 ? "s" : ""} ${joinList(pieces)}`;
  return joinList(pieces.map((p) => (/^\d/.test(p) ? `${unit} ${p}` : p)));
}

function describeTime(cron: CronExpression): string {
  const { second, minute, hour } = cron;
  const fixed = (f: CronField) => f.parts.every((p) => p.start === p.end && !p.stepped);
  const atZero = fixed(second) && second.values.length === 1 && second.values[0] === 0;
  const secondsText = cron.hasSeconds && !atZero ? describeNumeric(second, "second") : "";
  const clock = (h: number) => `${two(h)}:00`;

  let text: string;
  if (fixed(minute) && fixed(hour) && minute.values.length * hour.values.length <= 6) {
    // A handful of fixed clock times: list them.
    const times: string[] = [];
    for (const h of hour.values) for (const m of minute.values) times.push(`${two(h)}:${two(m)}`);
    text = `at ${joinList(times)}`;
  } else if (minute.any && hour.any) {
    text = "every minute";
  } else {
    const minuteText = fixed(minute) ? `at ${describeNumeric(minute, "minute")}` : describeNumeric(minute, "minute");
    if (hour.any) {
      const wholeHour = minute.parts.every((p) => p.wildcard);
      text = wholeHour ? minuteText : `${minuteText} past every hour`;
    } else if (fixed(hour)) {
      text = `${minuteText} during the ${hour.values.length > 1 ? "hours" : "hour"} of ${joinList(hour.values.map(clock))}`;
    } else {
      // "0-30 9-17" goes on until 17:30, so the last hour is given with its end.
      const ranges = hour.parts.every((part) => part.step === 1) && !(fixed(minute) && minute.values.length === 1);
      text = ranges
        ? `${minuteText}, from ${joinList(hour.parts.map((part) => `${clock(part.start)} through ${two(part.end)}:59`))}`
        : `${minuteText}, ${describeNumeric(hour, "hour", clock)}`;
    }
  }
  return secondsText ? `${secondsText}, ${text}` : text;
}

function describeDays(cron: CronExpression): string {
  const { dayOfMonth: dom, dayOfWeek: dow } = cron;
  const dowText = () => {
    const pieces = dow.parts.map((part) => {
      const name = (n: number) => DAY_FULL[n % 7];
      if (part.stepped && part.step > 1) {
        if (part.wildcard) return `every ${ordinal(part.step)} day of the week`;
        return `every ${ordinal(part.step)} day of the week from ${name(part.start)} through ${name(part.end)}`;
      }
      if (part.start === part.end) return name(part.start);
      return `${name(part.start)} through ${name(part.end)}`;
    });
    const hasRange = dow.parts.some((p) => p.start !== p.end);
    return hasRange && pieces.length === 1 ? pieces[0] : `on ${joinList(pieces)}`;
  };
  const domText = () => {
    const pieces = dom.parts.map((part) => {
      if (part.stepped && part.step > 1) {
        if (part.wildcard || (part.start === 1 && part.end === 31)) return `every ${ordinal(part.step)} day of the month, starting on the 1st`;
        return `every ${ordinal(part.step)} day of the month from the ${ordinal(part.start)} through the ${ordinal(part.end)}`;
      }
      if (part.start === part.end) return `the ${ordinal(part.start)}`;
      return `the ${ordinal(part.start)} through the ${ordinal(part.end)}`;
    });
    const text = joinList(pieces);
    return text.startsWith("every") ? text : `on ${text} of the month`;
  };
  if (dom.any && dow.any) return "";
  if (dom.any) return dowText();
  if (dow.any) return domText();
  return `${domText()} ${usesDayOr(cron) ? "or" : "and"} ${dowText()}`;
}

function describeMonths(cron: CronExpression): string {
  const month = cron.month;
  if (month.any) return "";
  const pieces = month.parts.map((part) => {
    const name = (n: number) => MONTH_FULL[n - 1];
    if (part.stepped && part.step > 1) {
      if (part.wildcard || (part.start === 1 && part.end === 12)) return `every ${ordinal(part.step)} month`;
      return `every ${ordinal(part.step)} month from ${name(part.start)} through ${name(part.end)}`;
    }
    if (part.start === part.end) return name(part.start);
    return `${name(part.start)} through ${name(part.end)}`;
  });
  const text = joinList(pieces);
  return text.startsWith("every") ? text : `in ${text}`;
}

/** A sentence describing when the expression runs. */
export function describeCron(source: CronExpression): string {
  const cron: CronExpression = { ...source };
  for (const name of ["second", "minute", "hour", "dayOfMonth", "month", "dayOfWeek"] as const) cron[name] = settled(source[name]);
  const parts = [describeTime(cron), describeDays(cron), describeMonths(cron)].filter(Boolean);
  const text = parts.join(", ");
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
}

/**
 * True when both day fields are restricted, in which case cron runs when either matches.
 * As in Vixie cron, a day field that starts with a star (a step over all days) does not count: then both must match.
 */
export function usesDayOr(cron: CronExpression): boolean {
  const starred = (f: CronField) => f.any || f.source.startsWith("*") || f.source.startsWith("?");
  return !starred(cron.dayOfMonth) && !starred(cron.dayOfWeek);
}

export interface FieldBreakdown {
  label: string;
  source: string;
  meaning: string;
}

export function explainFields(cron: CronExpression): FieldBreakdown[] {
  const list = (field: CronField, format: (n: number) => string) => {
    if (field.any) return "any";
    if (field.values.length > 12) return `${field.values.length} values: ${field.values.slice(0, 8).map(format).join(", ")}, …`;
    return field.values.map(format).join(", ");
  };
  const rows: FieldBreakdown[] = [];
  if (cron.hasSeconds) rows.push({ label: "Second", source: cron.second.source, meaning: list(cron.second, String) });
  rows.push({ label: "Minute", source: cron.minute.source, meaning: list(cron.minute, String) });
  rows.push({ label: "Hour", source: cron.hour.source, meaning: list(cron.hour, String) });
  rows.push({ label: "Day of month", source: cron.dayOfMonth.source, meaning: list(cron.dayOfMonth, String) });
  rows.push({ label: "Month", source: cron.month.source, meaning: list(cron.month, (n) => MONTH_FULL[n - 1].slice(0, 3)) });
  rows.push({ label: "Day of week", source: cron.dayOfWeek.source, meaning: list(cron.dayOfWeek, (n) => DAY_FULL[n].slice(0, 3)) });
  return rows;
}

// --- Next runs -------------------------------------------------------------------------------

/**
 * The next `count` times the expression fires after `from`. With `utc` the fields are matched against
 * UTC; otherwise against the local time zone of the machine, like a cron daemon would. The search
 * gives up after eight years, so an impossible date such as 30 February returns an empty list.
 */
export function nextRuns(cron: CronExpression, from: Date, count = 5, utc = false): Date[] {
  const runs: Date[] = [];
  const months = new Set(cron.month.values);
  const hours = new Set(cron.hour.values);
  const minutes = new Set(cron.minute.values);
  const seconds = new Set(cron.second.values);
  const doms = new Set(cron.dayOfMonth.values);
  const dows = new Set(cron.dayOfWeek.values);
  const either = usesDayOr(cron);

  const make = (y: number, mo: number, d: number, h: number, mi: number, s: number) =>
    utc ? new Date(Date.UTC(y, mo, d, h, mi, s)) : new Date(y, mo, d, h, mi, s);
  const read = (date: Date) =>
    utc
      ? { y: date.getUTCFullYear(), mo: date.getUTCMonth(), d: date.getUTCDate(), h: date.getUTCHours(), mi: date.getUTCMinutes(), s: date.getUTCSeconds(), dow: date.getUTCDay() }
      : { y: date.getFullYear(), mo: date.getMonth(), d: date.getDate(), h: date.getHours(), mi: date.getMinutes(), s: date.getSeconds(), dow: date.getDay() };

  // Start at the next whole second (or minute when there is no seconds field).
  let cursor = new Date(Math.floor(from.getTime() / 1000) * 1000 + 1000);
  if (!cron.hasSeconds) {
    const f = read(cursor);
    if (f.s !== 0) cursor = make(f.y, f.mo, f.d, f.h, f.mi + 1, 0);
  }
  const limit = from.getTime() + 8 * 366 * 86_400_000;
  let guard = 0;
  while (runs.length < count && cursor.getTime() <= limit && guard++ < 500_000) {
    const f = read(cursor);
    let next: Date;
    if (!months.has(f.mo + 1)) {
      next = make(f.y, f.mo + 1, 1, 0, 0, 0);
    } else {
      const domOk = doms.has(f.d);
      const dowOk = dows.has(f.dow);
      const dayOk = either ? domOk || dowOk : domOk && dowOk;
      if (!dayOk) next = make(f.y, f.mo, f.d + 1, 0, 0, 0);
      else if (!hours.has(f.h)) next = make(f.y, f.mo, f.d, f.h + 1, 0, 0);
      else if (!minutes.has(f.mi)) next = make(f.y, f.mo, f.d, f.h, f.mi + 1, 0);
      else if (!seconds.has(f.s)) next = make(f.y, f.mo, f.d, f.h, f.mi, f.s + 1);
      else {
        // When the clocks go back an hour happens twice. A job at a fixed hour still runs once.
        const last = runs.at(-1);
        const before = last && read(last);
        const twice = before && !cron.hour.any && (["y", "mo", "d", "h", "mi", "s"] as const).every((key) => before[key] === f[key]);
        if (!twice) runs.push(cursor);
        next = cron.hasSeconds ? new Date(cursor.getTime() + 1000) : new Date(cursor.getTime() + 60_000);
      }
    }
    // A daylight saving jump can make a step land on or before the cursor; always move forward.
    cursor = next.getTime() > cursor.getTime() ? next : new Date(cursor.getTime() + (cron.hasSeconds ? 1000 : 60_000));
  }
  return runs;
}

export const CRON_EXAMPLES: { expression: string; label: string }[] = [
  { expression: "*/15 * * * *", label: "Every 15 minutes" },
  { expression: "0 9 * * 1-5", label: "09:00 on weekdays" },
  { expression: "30 2 * * *", label: "Nightly at 02:30" },
  { expression: "0 */6 * * *", label: "Every six hours" },
  { expression: "0 0 1 * *", label: "First of the month" },
  { expression: "0 8-18/2 * * mon-fri", label: "Every 2 hours in office hours" },
  { expression: "15 14 1 * 5", label: "Day 1 or any Friday" },
  { expression: "@weekly", label: "Shortcut: once a week" },
];
