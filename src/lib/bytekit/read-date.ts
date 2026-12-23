// Dates the way people and programs write them, each in the order its notation has. Nothing is left to Date.parse but
// strict ISO 8601: beyond that engines differ, and they make up what is missing. "2023/02/30" becomes the first of
// March, "11.12.2023" the 12th of November and "Room 7" a day in 2001.
// The same as in the new design of this app, where some 43,000 dates in 89 notations are tried with it.

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const DAY = 86_400_000;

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
const DAY_ALONE = /^(?:\d{4}|[+-]\d{6})-\d\d(?:-\d\d)?$/;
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

type Day = { year: string; month: string; day: string; rest: string };

const two = (digits: string | number) => String(digits).padStart(2, "0");
/** 23 is 2023 and 69 is 1969, as C and Python count. */
const century = (year: string) => (year.length === 2 ? String(Number(year) + (Number(year) < 69 ? 2000 : 1900)) : year);

function countedDay(year: number, week: string | undefined, weekday = "1", number = "0"): Day | null {
  const january = Date.UTC(year, 0, 1);
  // The week with 4 January in it is the first one.
  const fourth = new Date(january + 3 * DAY).getUTCDay() || 7;
  const nth = week ? (Number(week) - 1) * 7 + Number(weekday) + 4 - fourth : Number(number);
  const at = new Date(january + (nth - 1) * DAY);
  // A week belongs to the year of its Thursday.
  if ((week ? new Date(at.getTime() + (4 - Number(weekday)) * DAY) : at).getUTCFullYear() !== year) return null;
  return { year: String(at.getUTCFullYear()), month: two(at.getUTCMonth() + 1), day: two(at.getUTCDate()), rest: "" };
}

/** Finds the day at the start of a text, whatever order it is written in. The rest is the time of day. */
function readDay(text: string, bare: boolean): Day | null {
  const digits = (bare ? BARE : PACKED).exec(text);
  if (digits) {
    const [, year, month, day, hour, minute = "00", second = "00", rest = ""] = digits;
    return { year, month, day, rest: hour ? `T${hour}:${minute}:${second}${rest}` : "" };
  }
  const far = FAR.exec(text);
  if (far) return { year: far[1], month: far[2], day: far[3], rest: far[4] };
  const whole = MONTH.exec(text);
  if (whole) return { year: whole[1], month: whole[2], day: "01", rest: "" };
  const counted = COUNTED.exec(text);
  if (counted) return countedDay(Number(counted[1]), counted[2], counted[3], counted[4]);

  const numbers = NUMBERS.exec(text);
  if (numbers) {
    const [, first, between, second, last, rest] = numbers;
    if (first.length === 4) return last.length === 4 ? null : { year: first, month: two(second), day: two(last), rest };
    if (first.length === 3 || last.length === 1 || (last.length === 2 && between === "-")) return null;
    const year = century(last);
    // With dots the day comes first. With strokes it does so in most countries, but not in the United States: 03/04 is read as March, as browsers do.
    const open = Number(first) <= 12 && Number(second) <= 12;
    if (open ? between === "." : Number(first) > 12) return { year, month: two(second), day: two(first), rest };
    return { year, month: two(first), day: two(second), rest };
  }

  for (const [shape, year, month, day, rest] of LETTERED) {
    const found = shape.exec(text);
    // Access logs put a colon between the day and the time.
    if (found) return { year: century(found[year]), month: two(MONTHS.indexOf(found[month].toLowerCase()) + 1), day: day ? two(found[day]) : "01", rest: rest ? found[rest].replace(/^:/, " ") : "" };
  }
  return null;
}

/** Reads the time of day and the zone, and gives both as ISO 8601 writes them. Null when anything is left over. */
function readClock(rest: string): { clock: string; fraction: string; zone: string; leap: boolean } | null {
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
  return { clock: `${two(hours)}:${minute ?? "00"}:${leap ? "59" : second}`, fraction: leap ? "" : fraction, zone, leap };
}

/** Engines read 2023-02-29 as 1 March. A day that does not exist is a mistake to report, not to move. */
function exists({ year, month, day }: Day): boolean {
  const days = new Date(Date.UTC(2000 + (Number(year) % 400), Number(month), 0)).getUTCDate();
  return Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= days;
}

/**
 * The milliseconds of a written date, the name of a day that does not exist, or null for anything else. Dates without a
 * zone are read as UTC when `assumeUtc` is set and as local time otherwise. 2023-11-14 alone is always UTC, as ISO 8601
 * is read in JavaScript. `digits` says whether 20231114 may be a date.
 */
export function readDate(input: string, digits: boolean, assumeUtc: boolean): { ms: number } | { missing: string } | null {
  const text = input
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^\[(.*)\]$/, "$1")
    .replace(/ m=[+-]\d+\.\d+$/, "")
    .replaceAll("−", "-");
  if (text.length > 120) return null;
  // As a number these would be a day in 1970 or one in the year 2611.
  const bare = digits && /^(?:19|20)\d\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?:(?:[01]\d|2[0-3])[0-5]\d[0-5]\d)?$/.test(text);
  const day = readDay(text.replace(/^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,? /i, ""), bare);
  const time = day && readClock(day.rest);
  if (!day || !time) return null;
  const date = `${day.year}-${day.month}-${day.day}`;
  if (!exists(day)) return { missing: date };
  const ms = Date.parse(`${date}T${time.clock}.${time.fraction.slice(0, 3).padEnd(3, "0")}${time.zone || (assumeUtc || DAY_ALONE.test(text) ? "Z" : "")}`) + (time.leap ? 1000 : 0);
  // Leap seconds come at the end of June or December, at no other time.
  if (Number.isNaN(ms) || (time.leap && !/-0[17]-01T00:00:00/.test(new Date(ms).toISOString()))) return null;
  return { ms };
}
