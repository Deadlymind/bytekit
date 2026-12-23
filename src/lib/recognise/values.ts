import { bitLength, formatInBase, parseInBase } from "../bytekit/bases";
import { COMMON_MODES, parseMode, toOctal, toSymbolic } from "../bytekit/chmod";
import { colorNames, nameOfColor, parseColor, summarizeColor } from "../bytekit/color";
import { parseCron } from "../bytekit/cron";
import { algorithmsForHash, normalizeExpectedHash } from "../bytekit/hash";
import { moved, plain } from "../bytekit/exact";
import { findStatus } from "../bytekit/http-status";
import { inspectId } from "../bytekit/ids";
import { InputError } from "../bytekit/input-error";
import { mimeForExtension, mimeForType } from "../bytekit/mime";
import { type Say, say, sayMany } from "../bytekit/say";
import { asNetmask, describeBlock, readBlock } from "../bytekit/subnet";
import { type DateOrder, isoOf, parseTime } from "../bytekit/time";
import { compactDuration, inBytes, isoDuration, parseDuration, parseSize } from "../bytekit/units";
import { parseUrl } from "../bytekit/url";
import { splitPairs } from "../bytekit/query-json";
import { attempt, cut, type Detector, type Row, tried } from "./guess";
// Short things: one value that is written in a way of its own.

const word = (text: string): boolean => !/\s/.test(text);

export const id: Detector = ({ text }) => {
  const found = attempt(() => inspectId(text));
  if (!found) return null;
  const time: Row[] = found.timestamp !== null && Math.abs(found.timestamp) < 8.64e15 ? [{ label: "Made", value: { time: found.timestamp } }] : [];
  if (found.kind === "ulid") {
    // Any 26 letters fit the pattern, a date of our time does not come by chance.
    if (found.timestamp === null || found.timestamp < Date.UTC(2010, 0) || found.timestamp > Date.UTC(2045, 0)) return null;
    return { slug: "uuid", sure: 93, why: say("26 characters of the ULID alphabet, and they begin with a date."), main: "ULID", rows: time, state: { inspect: text } };
  }
  const dashes = text.includes("-");
  const random = found.version === 4;
  return {
    slug: "uuid",
    sure: dashes ? 98 : random ? 72 : found.version ? 48 : 22,
    why: dashes ? say("Five groups of hexadecimal digits: 8, 4, 4, 4 and 12.") : say("32 hexadecimal digits are also a UUID without its dashes."),
    main: found.version ? say("UUID, version {version}", { version: found.version }) : say("UUID"),
    rows: [...time, ...(dashes ? [] : [{ label: "With dashes", value: found.canonical }])],
    state: { inspect: text },
  };
};

const inOrder: Record<DateOrder, Say> = {
  year: say("A date in the order year, month, day."),
  bare: say("A date in the order year, month, day."),
  day: say("A date in the order day, month, year."),
  month: say("A date in the order month, day, year."),
  name: say("A date with the month in letters."),
  count: say("A week or a day of the year, as ISO 8601 counts them."),
};

export const time: Detector = ({ text }) => {
  const found = text.length > 120 ? null : tried(() => parseTime(text, "auto", true));
  if (!found) return null;
  if (found instanceof InputError) {
    // 30 February is worth a word, 2024-99-99 is no date at all. And “Dec 24 18:30” only lacks its year.
    const [, month, day] = /^[^-]+-(\d\d)-(\d\d)$/.exec(String(found.values.date ?? "")) ?? [];
    if (!(Number(month) <= 12 && Number(day) <= 31) && !found.key.startsWith("There is no year")) return null;
    return { slug: "timestamp", sure: 64, why: month ? say("It is written like a date, but the calendar does not have that day.") : inOrder.name, main: { error: found }, state: { input: text, unit: "auto" } };
  }
  if (!found.date) {
    const digits = /^(\d{9,19})(?:\.\d{1,9})?$/.exec(text)?.[1].length;
    if (!digits || ![9, 10, 13, 16, 19].includes(digits) || found.ms < Date.UTC(1990, 0)) return null;
    const near = found.ms > Date.UTC(2001, 0) && found.ms < Date.UTC(2040, 0);
    const unit = { s: say("{digits} digits: seconds since 1970.", { digits }), ms: say("{digits} digits: milliseconds since 1970.", { digits }), us: say("{digits} digits: microseconds since 1970.", { digits }), ns: say("{digits} digits: nanoseconds since 1970.", { digits }) };
    return { slug: "timestamp", sure: digits === 9 ? 45 : near ? 90 : 52, why: unit[found.unit ?? "s"], main: { time: found.ms }, rows: [{ label: "ISO 8601", value: isoOf(found) }], state: { input: text, unit: "auto" } };
  }
  const { order, timed, zoned } = found.date;
  // 10.12.23 may be a version, 2023-318 the number of a part, and eight digits are a number first.
  const vague = /^(?:\d{4}-\d{2,3}|\d{1,2}[./]\d{1,2}[./]\d{2})$/.test(text) || (order === "bare" && !timed);
  return {
    slug: "timestamp",
    sure: vague ? 56 : order === "year" ? 95 : 90,
    why: found.notes.find(({ level }) => level === "warn")?.says ?? inOrder[order],
    main: { time: found.ms },
    rows: [{ label: "Unix seconds", value: String(Math.floor(found.ms / 1000)) }, ...(zoned || !timed ? [] : [{ label: "Time zone", value: say("None given, so read as UTC") }])],
    state: { input: text, unit: "auto", assumeUtc: !zoned },
  };
};

export const hash: Detector = ({ text }) => {
  if (text.includes("\n")) return null;
  const integrity = /^(sha(?:256|384|512))-([A-Za-z0-9+/]{43,88}={0,2})$/.exec(text);
  const listed = /^(?:[0-9a-f]{32,128}(?:\s+[*]?\S.*)?$|(?:\S+@)?(?:md5|sha-?\d))/i.test(text);
  if (!integrity && !listed) return null;
  const expected = normalizeExpectedHash(integrity ? integrity[2] : text);
  const fits = integrity || /^[0-9a-f]+$/.test(expected) ? algorithmsForHash(expected) : [];
  if (!fits.length) return null;
  const named = integrity !== null || !/^[0-9a-f]+$/i.test(text);
  return {
    slug: "hash",
    sure: named ? 94 : expected.length === 32 ? 70 : 87,
    why: integrity ? say("Written as pages do for the integrity of a script.") : say("{count} hexadecimal digits: the length of {algorithm}.", { count: expected.length, algorithm: fits.join(", ") }),
    main: fits.join(", "),
    rows: [{ label: "Turning it back", value: say("Not possible. Compare it with a text or a file.") }],
    state: { expected, input: "" },
  };
};

/** Short words that are far more often words than colours. */
const usualWords = new Set(["add", "bad", "bed", "bee", "cab", "dad", "dab", "ebb", "fab", "fad", "fed", "fee", "face", "fade", "cafe", "beef", "dead", "deaf", "feed", "babe", "bead", "decade", "facade", "accede", "efface", "deface"]);

export const color: Detector = ({ text }) => {
  const lower = text.toLowerCase().replace(/;$/, "");
  const marked = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.test(lower);
  const written = /^(?:rgba?|hsla?|hwb|oklch|oklab|lab|lch|color(?=\(\s*[a-z]))\([^()]+\)$/.test(lower);
  const clear = lower === "transparent";
  const named = clear || colorNames().includes(lower);
  const bare = /^[0-9a-f]{6}$|^([0-9a-f])\1\1$/.test(lower) && !/^\d+$/.test(lower) && !usualWords.has(lower);
  if (!marked && !written && !named && !bare) return null;
  const found = tried(() => parseColor(lower));
  if (!found) return null;
  if (found instanceof InputError) return written ? { slug: "color", sure: 64, why: say("A colour as CSS writes it."), main: { error: found }, state: { text } } : null;
  const facts = summarizeColor(found.rgb);
  const name = nameOfColor(found.rgb);
  return {
    slug: "color",
    sure: marked ? 97 : written ? 98 : named ? 80 : 60,
    why: marked ? say("A # and {count} hexadecimal digits.", { count: lower.length - 1 }) : written ? say("A colour as CSS writes it.") : clear ? say("The name CSS gives to a colour that covers nothing.") : named ? say("One of the 148 colour names of CSS.") : say("{count} hexadecimal digits, as colours have.", { count: lower.length }),
    main: marked && name ? name : written || named ? facts.hex : facts.rgbText,
    rows: [{ label: "HSL", value: facts.hslText }, { label: "OKLCH", value: facts.oklchText }],
    swatch: facts.hex,
    state: { text: marked || written || named ? text : `#${lower}` },
  };
};

/** The address in a line of "ip addr" or "ifconfig", as in inet 192.168.1.10 netmask 0xffffff00 broadcast 192.168.1.255. */
function fromInterface(text: string): string {
  const found = /^inet6?\s+(?:addr:\s?)?([\da-f.:]+)(?:%\w+)?(\/\d{1,3})?(?:\s.*?(?:netmask|mask:|prefixlen)\s*(0x[\da-f]{8}|[\d.]+))?/i.exec(text);
  if (!found || text.includes("\n")) return text;
  const [, ip, size, mask = ""] = found;
  if (size || !mask) return ip + (size ?? "");
  const dotted = mask.startsWith("0x") ? [2, 4, 6, 8].map((at) => parseInt(mask.slice(at, at + 2), 16)).join(".") : mask;
  return dotted.includes(".") ? `${ip} ${dotted}` : `${ip}/${dotted}`;
}

export const network: Detector = ({ text: pasted }) => {
  const text = fromInterface(pasted);
  const shape = /^\[?((?:\d{1,3}\.){3}\d{1,3}|[0-9a-f]*:[0-9a-f:.]*(?:%\w+)?)\]?((?::\d{1,5})?)(\/\d{1,3}|[\s/]\s*(?:\d{1,3}\.){3}\d{1,3})?$/i.exec(text);
  if (!shape || (shape[1].includes(":") && (shape[1].match(/:/g)?.length ?? 0) < 2)) return null;
  if (shape[2] && shape[1].includes(":") && !text.startsWith("[")) return null;
  const input = shape[1].replace(/%\w+$/, "") + (shape[3] ?? "").replace(/\s+/, " ");
  const found = tried(() => describeBlock(readBlock(input)));
  if (!found) return null;
  if (found instanceof InputError) {
    // 12:34:56 and the number of a network card have colons as well.
    if (shape[1].includes(":") && !shape[1].includes("::") && !shape[3]) return null;
    return { slug: "subnet", sure: 64, why: say("It is written like the address of a machine, but something is wrong in it."), main: { error: found }, state: { input } };
  }
  const { version, prefix } = found.block;
  const block = Boolean(shape[3]);
  return {
    slug: "subnet",
    sure: 96,
    why: block ? say("An IPv{version} address with the size of its network.", { version }) : say("An IPv{version} address.", { version }),
    main: block ? `${found.network} – ${found.last}` : asNetmask(found.block) ?? (found.purpose.name === "Public address" ? say("Public address") : say(found.purpose.name)),
    rows: [
      ...(block ? [{ label: "Machines", value: found.hosts > 10n ** 15n ? `2^${(version === 4 ? 32 : 128) - prefix}` : { number: Number(found.hosts) } }, { label: "Mask", value: found.mask }] : [{ label: "Reverse lookup", value: found.reverse.length > 60 ? `…${found.reverse.slice(-40)}` : found.reverse }]),
      ...(shape[2] ? [{ label: "Port", value: shape[2].slice(1) }] : []),
    ],
    state: { input },
  };
};

export const address: Detector = ({ text }) => {
  if (!word(text)) return null;
  const scheme = /^(?:[a-z][a-z0-9+.-]*:\/\/|mailto:|tel:)\S+$/i.test(text) && !/^data:/i.test(text);
  const bare = /^(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+\p{L}{2,}(?::\d{1,5})?(?:[/?#]\S*)?$/u.test(text);
  const local = /^localhost(?::\d{1,5}|(?=\/))(?:[/?#]\S*)?$/i.test(text);
  if (!scheme && !bare && !local) return null;
  const found = attempt(() => parseUrl(text));
  if (!found) return null;
  const more = /[/?#]./.test(text.replace(/^[a-z]+:\/\//i, ""));
  // "report.pdf" is a file, "example.com" is an address.
  const file = !scheme && !more && mimeForExtension(text) !== undefined;
  return {
    slug: "url-parser",
    sure: scheme ? 96 : file ? 24 : more || local ? 82 : 56,
    why: scheme ? say("It starts with {scheme}", { scheme: found.protocol }) : local ? say("The name every computer has for itself.") : say("Names with dots between them, as an address has."),
    main: cut(found.host || found.pathname, 60),
    rows: [...(found.pathname.length > 1 && found.host ? [{ label: "Path", value: cut(found.pathname, 60) }] : []), ...(found.params.length ? [{ label: "Parameters", value: String(found.params.length) }] : []), ...(found.port ? [{ label: "Port", value: found.port }] : [])],
    state: { input: text },
  };
};

export const query: Detector = ({ text }) => {
  if (!/^\??[^\s=&?#]+(?:=[^\s&]*)?(?:&[^\s=&]+(?:=[^\s&]*)?)*$/.test(text) || !text.includes("=")) return null;
  const pairs = splitPairs(text.replace(/^\?/, ""));
  const several = pairs.length > 1;
  if (!pairs.length || (!several && (!text.startsWith("?") || pairs[0].key === ""))) return null;
  return {
    slug: "query-to-json",
    sure: 87,
    why: say("Names and values with = and & between them, as after the ? of an address."),
    main: sayMany(pairs.length, "{count} parameter", "{count} parameters"),
    rows: pairs.slice(0, 3).map(({ key, value }) => ({ label: cut(key, 24), value: cut(value, 50) })),
    state: { mode: "to-json", input: text },
  };
};

export const cron: Detector = ({ text }) => {
  // A crontab has notes, variables and one job in each line.
  const [job, ...others] = text.split("\n").filter((line) => line.trim() && !/^\s*(?:#|\w+\s*=)/.test(line));
  const line = job?.trim() ?? "";
  const macro = /^@(?:yearly|annually|monthly|weekly|daily|midnight|hourly|reboot)(?:\s|$)/i.test(line);
  const fields = line.split(/\s+/).slice(0, 5);
  // Five plain numbers are far more often just five numbers, and 60 * 60 * 24 is the number of seconds in a day.
  if (!macro && (fields.length < 5 || !/[*/]|\d-\d|,/.test(fields.join(" ")) || !fields.every((field) => /^[\d*?/,a-z#-]+$/i.test(field)))) return null;
  const product = /^\d+(?:\s\*\s\d+)+$/.test(line);
  const found = tried(() => parseCron(line));
  if (!found) return null;
  if (found instanceof InputError) {
    if (product || (!macro && !fields.every((field) => /^(?:[\d*?]|L$|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|sun|mon|tue|wed|thu|fri|sat)(?![a-z]))/i.test(field)))) return null;
    return { slug: "cron", sure: 64, why: macro ? say("One of the shortcuts of cron.") : say("It is written like a line of a crontab, but one of its fields is wrong."), main: { error: found }, state: { input: line } };
  }
  const more = others.filter((one) => attempt(() => parseCron(one)) !== null).length;
  return {
    slug: "cron",
    sure: macro || (fields.some((field) => field.includes("*")) && !product) ? 95 : 55,
    why: macro ? say("One of the shortcuts of cron.") : say("{count} fields of numbers and stars, as in a crontab.", { count: found.hasSeconds ? 6 : 5 }),
    main: { cron: found.source },
    rows: [...(found.command ? [{ label: "Command", value: cut(found.command, 60) }] : []), ...(more ? [{ label: "More lines like it", value: { number: more } }] : [])],
    state: { input: found.source },
  };
};

/** The rights at the start of a line of "ls -l", and behind them the number of links. */
const LISTED = /^([-dlcbps](?:[r-][w-][xsS-]){2}[r-][w-][xtT-])[@+.]?\s+\d+\s+(\S.*)$/;
/** Owner, group, size and date, and then the name. With -F a program has a star behind it. */
const NAMED = /^\S+\s+\S+\s+(?:\d+,\s+)?[\d.,]+[KMGT]?\s+(?:(?:[^\s\d]{3,5}\s+\d{1,2}|\d{1,2}\.?\s+[^\s\d]{3,5})\s+[\d:]{4,5}|\d{4}-\d\d-\d\d\s+\d\d:\d\d(?::\d\d\S*)?(?:\s+[+-]\d{4})?)\s+(\S.*?)(?:\*|\s->\s.*)?$/i;

export const mode: Detector = ({ text }) => {
  const command = /^(?:sudo\s+)?chmod\s+(?:-R\s+)?(\S+)(?:\s+(\S.*))?$/.exec(text);
  const [line, ...others] = text.replace(/^total \S+\s*\n/, "").split("\n");
  const listed = LISTED.exec(line);
  const more = listed ? others.filter((one) => LISTED.test(one)).length : 0;
  // stat prints both forms: (0644/-rw-r--r--)
  const stat = /\(([0-7]{3,4})\/[-dlcbps][-rwxsStT]{9}\)/.exec(text);
  const body = command?.[1] ?? listed?.[1] ?? stat?.[1] ?? text;
  const file = command?.[2] ?? NAMED.exec(listed?.[2] ?? "")?.[1];
  const letters = /^[-dlcbps]?(?:[r-][w-][xsS-]){2}[r-][w-][xtT-]$/.test(body) && /[rwx]/.test(body);
  const clauses = /^[ugoa]*[+=-][rwxXst]+(?:,[ugoa]*[+=-][rwxXst]*)*$/.test(body) && (command !== null || /^[ugoa]/.test(body));
  const octal = /^[0-7]{3,4}$/.test(body);
  if (!letters && !clauses && !octal) return null;
  const value = attempt(() => parseMode(body));
  if (value === null) return null;
  const common = COMMON_MODES.find((one) => one.mode === value);
  const four = body.length === 4;
  if (octal && !command && four && !body.startsWith("0") && !common) return null;
  const sure = command || letters ? 97 : clauses ? 88 : four ? (body.startsWith("0") ? 91 : 58) : common ? 86 : 28;
  return {
    slug: "chmod",
    sure,
    why: letters ? say("Nine letters as ls prints them for the rights of a file.") : clauses ? say("Rights as chmod takes them in letters.") : say("Three or four digits from 0 to 7, as chmod takes them."),
    main: letters ? toOctal(value) : toSymbolic(value),
    rows: [
      ...(file && !command ? [{ label: "File", value: cut(file, 60) }] : []),
      ...(common ? [{ label: "Usual for", value: say(common.label) }] : []),
      ...(more ? [{ label: "More lines like it", value: { number: more } }] : []),
    ],
    state: { text: body, ...(file ? { file } : {}) },
  };
};

export const status: Detector = ({ text }) => {
  const shape = /^(?:(?:HTTP(?:\/\d(?:\.\d)?)?|status|error)\s*:?\s+)?([1-5]\d\d)(\s+[a-z' -]+)?$/i.exec(text);
  const found = shape ? findStatus(Number(shape[1])) : undefined;
  if (!shape || !found) return null;
  const said = shape[2] !== undefined && found.name.toLowerCase().startsWith(shape[2].trim().toLowerCase().slice(0, 4));
  if (shape[2] && !said) return null;
  const bare = /^\d+$/.test(text);
  return { slug: "http-status", sure: bare ? (COMMON_MODES.some((one) => toOctal(one.mode) === text) && text !== "400" ? 45 : 90) : 96, why: say("One of the status codes of HTTP."), main: `${found.code} ${found.name}`, rows: [{ label: "Meaning", value: say(found.description) }], state: { query: shape[1], family: "all" } };
};

/** One media type, also with what a server writes behind it: text/html; charset=utf-8 */
const mediaType = /^[a-z]+\/[a-z0-9][a-z0-9.+-]*(?:\s*;\s*[\w-]+=(?:"[^"]*"|[^\s;"]+))*;?$/i;

export const mime: Detector = ({ text }) => {
  if (mediaType.test(text)) {
    const found = mimeForType(text);
    if (found) return { slug: "mime-types", sure: 93, why: say("Two words with a slash between them: a media type."), main: say(found.label), rows: found.extensions.length ? [{ label: "File endings", value: found.extensions.map((one) => `.${one}`).join(" ") }] : [], state: { query: text, category: "all" } };
    return null;
  }
  if (!word(text)) return null;
  const file = /^(?:[^\s/\\:?=&]*)\.([a-z0-9]{1,8})$/i.exec(text);
  const ending = file ? file[1] : /^[a-z0-9]{2,6}$/i.test(text) ? text : null;
  const found = ending ? mimeForExtension(ending) : undefined;
  if (!found || !ending) return null;
  return {
    slug: "mime-types",
    sure: file ? 81 : 38,
    why: file ? say("It ends in .{ending}, so it is the name of a file.", { ending: ending.toLowerCase() }) : say(".{ending} is also the ending of files.", { ending: ending.toLowerCase() }),
    main: found.type,
    rows: [{ label: "Kind", value: say(found.label) }],
    state: { query: text, category: "all" },
  };
};

export const size: Detector = ({ text: pasted }) => {
  // du -h prints the size, a tab and the name.
  const text = /^([\d.,]+[KMGTP])\t\S[^\n]*$/.exec(pasted)?.[1] ?? pasted;
  const shape = /^[\d.,'\s\u00a0\u202f]*\d\s*([\p{L}/]+)$/u.exec(text);
  if (!shape || (/^[a-z/]+$/i.test(shape[1]) && !/^(?:[kmgtp]i?)?(?:b|bits?|bytes?|o|octets?)?(?:ps|\/s)?$/i.test(shape[1]))) return null;
  const found = attempt(() => parseSize(text));
  if (!found) return null;
  const bytes = plain(inBytes(found.exact));
  return {
    slug: "data-size",
    // 5m is a time for some programs and a size for others, and 3 mo are months.
    sure: shape[1] === "mo" ? 40 : shape[1].length > 1 ? 93 : /[bBoб]/i.test(shape[1]) ? 57 : /[A-Z]/.test(shape[1]) ? 52 : 40,
    why: found.doubts[0] ?? say("A number with a unit for amounts of data."),
    main: Number(bytes) > Number.MAX_SAFE_INTEGER ? say("{count} bytes", { count: { number: bytes } }) : sayMany(Number(bytes), "{count} byte", "{count} bytes"),
    rows: [{ label: "Decimal", value: { bits: found.bits, steps: "si" } }, { label: "Binary", value: { bits: found.bits, steps: "iec" } }],
    state: { input: text },
  };
};

export const duration: Detector = ({ text }) => {
  const iso = /^[+-]?P(?=.*\d)[\dYMWDTHS.,]+$/.test(text);
  const clock = /^\d{1,3}:[0-5]\d:[0-5]\d(?:[.,]\d+)?$/.test(text);
  const short = /^\d{1,3}:[0-5]\d$/.test(text);
  const words = /^[-+]?\s*\d[\d.,]*\s*[a-zµμ]+\.?(?:[\s,]*(?:and\s+)?\d[\d.,]*\s*[a-zµμ]+\.?)*(?:,? [+-]?\d{1,2}:\d\d(?::\d\d(?:[.,]\d+)?)?)?$/i.test(text) || /^\d{1,3}\s?h\s?[0-5]\d$/i.test(text);
  const days = /^-?\d+[-.]\d\d:\d\d:\d\d(?:[.,]\d+)?$/.test(text);
  if (!iso && !clock && !short && !words && !days) return null;
  const read = attempt(() => parseDuration(text));
  if (read === null) return null;
  const found = read.length;
  const single = /^\d[\d.,]*\s*[a-zµμ]$/i.test(text);
  const seconds = plain(moved(found, -9));
  return {
    slug: "duration",
    sure: iso ? 94 : clock || days ? 76 : short ? 39 : single ? (text.endsWith("M") ? 45 : 66) : 92,
    why: read.doubts[0] ?? (iso ? say("A length of time as ISO 8601 writes it.") : clock || short || days ? say("Numbers with colons: hours, minutes and seconds.") : say("Numbers with units of time.")),
    main: { seconds },
    rows: [{ label: "Seconds", value: { number: seconds } }, iso ? { label: "Compact", value: compactDuration(found) } : { label: "ISO 8601", value: isoDuration(found) }],
    state: { input: text },
  };
};

export const number: Detector = ({ text }) => {
  const shape = /^([+-]?)(0x[0-9a-f_]+|0b[01_]+|0o[0-7_]+|\d[\d_]*|\d{1,3}(?:,\d{3})+)$/i.exec(text);
  if (!shape || text.length > 400) return null;
  const prefix = /^0[xbo]/i.exec(shape[2])?.[0].toLowerCase();
  const base = prefix === "0x" ? 16 : prefix === "0b" ? 2 : prefix === "0o" ? 8 : 10;
  const value = attempt(() => parseInBase(text, base));
  if (value === null) return null;
  return {
    slug: "number-base",
    sure: prefix ? 95 : text.length > 9 ? 44 : 50,
    why: prefix ? say("{prefix} at the start marks a number in base {base}.", { prefix, base }) : say("A whole number, which can be written in other bases."),
    main: base === 10 ? formatInBase(value, 16, { prefix: true, uppercase: false }) : formatInBase(value, 10, { group: 3 }),
    rows: [...(base === 2 ? [{ label: "Hexadecimal", value: formatInBase(value, 16, { prefix: true }) }] : [{ label: "Binary", value: cut(formatInBase(value, 2, { group: 4 }), 60) }]), { label: "Bits", value: String(bitLength(value)) }],
    state: { base: String(base) as "2" | "8" | "10" | "16", text },
  };
};
