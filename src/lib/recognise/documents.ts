import { base64Encode, toHex, utf8Encode } from "../bytekit/bytes";
import { encodeEntities } from "../bytekit/entities";
import { hashBytes } from "../bytekit/hash";
import { isKnownHeader, readHeaders, splitHeaders } from "../bytekit/headers";
import { inspectText } from "../bytekit/inspect";
import { JsonError, readJson } from "../bytekit/json";
import { say, sayMany } from "../bytekit/say";
import { urlEncode } from "../bytekit/url";
import { cut, type Detector, type Guess, type Row } from "./guess";
import { address } from "./values";
// Whole texts, and the tools that take any text at all.

/** How JSON starts, and what JavaScript, Python and settings files with notes in them make of it. */
const LIKE_JSON = /^(?:\[\s*(?:["'{]|\/[/*]|\[\s*["'[{\d-])|\{\s*(?:["']|\/[/*]|[\w$]+\s*:))/;

export const json: Detector = ({ text }) => {
  if (!/^[[{]/.test(text)) return null;
  try {
    const { root, facts } = readJson(text);
    const list = root.type === "list";
    const names = root.type === "object" ? root.entries.slice(0, 4).map(({ key }) => key) : [];
    const rows: Row[] = [{ label: "Values", value: { number: facts.values } }, { label: "Deepest level", value: { number: facts.depth } }];
    if (names.length) rows.unshift({ label: "Keys", value: cut(names.join(", "), 60) });
    return { slug: "json", sure: text.length > 2 ? 96 : 70, why: list ? say("It starts with [ and reads as JSON to the end.") : say("It starts with { and reads as JSON to the end."), main: list ? sayMany(facts.size, "A list with {count} entry", "A list with {count} entries") : sayMany(facts.size, "An object with {count} key", "An object with {count} keys"), rows, state: { input: text } };
  } catch (error) {
    if (!(error instanceof JsonError) || !LIKE_JSON.test(text)) return null;
    return { slug: "json", sure: 74, why: say("It starts like JSON, but something is wrong in it."), main: { error }, rows: [{ label: "Line", value: String(error.line) }], state: { input: text } };
  }
};

export const headers: Detector = ({ text }) => {
  if (text.length > 100_000 || /^[[{<]/.test(text)) return null;
  const { headers: lines, ignored } = splitHeaders(text);
  const found = lines.filter(({ opens }) => !opens);
  const known = found.filter(({ name }) => isKnownHeader(name));
  if (!known.length || ignored.length > found.length + 1 || known.length * 3 < found.length) return null;
  // One line of a program: age: 29, or origin: [
  if (found.length === 1 && /[,([{]$/.test(text)) return null;
  const { headers: readings } = readHeaders(text);
  const worst = readings.flatMap(({ notes }) => notes).filter(({ level }) => level === "bad" || level === "warn").length;
  const [first] = readings.filter(({ known: is, opens }) => is && !opens);
  return {
    slug: "http-headers",
    sure: 93,
    why: found.length > 1 ? say("Lines with the names of HTTP headers in front.") : say("{name} is an HTTP header.", { name: first.name }),
    main: found.length > 1 ? sayMany(found.length, "{count} header", "{count} headers") : first.says,
    rows: worst ? [{ label: "Worth a look", value: String(worst) }] : [],
    state: { input: text },
  };
};

/** One word of a command: in quotes, or up to the next space. A quote that is never closed goes to the end. */
const WORD = /\$?'((?:[^'\\]|\\.)*)'?|"((?:[^"\\]|\\.)*)"?|([^\s'"]+)/gs;

/** What a browser copies as a curl command: the address, the headers behind -H and the cookies behind -b. */
export const curl: Detector = (look) => {
  if (!/^curl\s/.test(look.text) || look.text.length > 100_000) return null;
  const words = [...look.text.matchAll(WORD)].map(([, one, two, plain]) => plain ?? (one ?? two).replace(/\\(.)/gs, "$1"));
  const behind = (option: RegExp) => words.filter((_, index) => option.test(words[index - 1]));
  const lines = [...behind(/^(?:-H|--header)$/), ...behind(/^(?:-b|--cookie)$/).map((cookies) => `cookie: ${cookies}`)];
  const called = words.find((word) => /^https?:\/\//i.test(word));
  return [called ? address({ ...look, text: called }) : null, headers({ ...look, text: lines.join("\n") })].flat().filter((guess) => guess !== null);
};

export const hidden: Detector = ({ raw }) => {
  if (raw.length > 500_000) return null;
  const report = inspectText(raw);
  const count = report.hidden.reduce((sum, one) => sum + one.count, 0);
  const mixed = report.lineEnding === "mixed";
  if (!count && !mixed) return null;
  // No-break spaces are at home in many texts. Characters without any width are not.
  const odd = report.hidden.some(({ codePoint }) => codePoint !== 0xa0 && codePoint !== 0x202f && codePoint !== 0x3000);
  if (!count) return { slug: "text-inspector", sure: 52, why: say("The lines end in different ways."), main: say("Mixed line endings"), state: { text: raw } };
  return {
    slug: "text-inspector",
    sure: odd ? 97 : 54,
    why: say("There are characters in it that nobody sees."),
    main: report.hidden.length === 1 && count === 1 ? say(report.hidden[0].name) : sayMany(count, "{count} hidden character", "{count} hidden characters"),
    rows: report.hidden.slice(0, 3).map(({ name, line, column }) => ({ label: name, value: say("Line {line}, column {column}", { line, column }) })),
    state: { text: raw },
  };
};

/** What can be done with any text. These stay behind everything that was recognised. */
export const anyText: Detector = ({ raw, text }) => {
  const short = raw.slice(0, 20_000);
  const bytes = utf8Encode(short);
  const whole = short.length === raw.length;
  const letters = [...short].length;
  const found: Guess[] = [
    // One line without anything hidden is quickly counted. Several lines have endings to look at.
    { slug: "text-inspector", sure: /[\r\n]/.test(short) ? 30 : 20, why: say("Any text: count it and look for what is hidden in it."), main: sayMany(whole ? letters : raw.length, "{count} character", "{count} characters"), rows: whole ? [{ label: "Bytes in UTF-8", value: { number: bytes.length } }] : [], state: { text: raw } },
    { slug: "base64", sure: 26, why: say("Any text can be written in Base64."), main: cut(base64Encode(bytes.subarray(0, 240)), 120), state: { mode: "encode", input: raw } },
  ];
  if (whole) found.push({ slug: "hash", sure: 24, why: say("Any text has a fingerprint."), main: toHex(hashBytes("SHA-256", bytes)), rows: [{ label: "Algorithm", value: "SHA-256" }], state: { input: raw, expected: "" } });
  if (/[<>&]/.test(short)) found.push({ slug: "html-entities", sure: 34, why: say("There are characters in it that mean something in HTML."), main: cut(encodeEntities(short.slice(0, 300))), state: { mode: "encode", input: raw } });
  if (/[^\w.~-]/.test(text) && text.length < 2000) found.push({ slug: "url-encode", sure: 28, why: say("There are characters in it that an address cannot hold as they are."), main: cut(urlEncode(text.slice(0, 300), "component")), state: { mode: "encode", input: raw } });
  return found;
};
