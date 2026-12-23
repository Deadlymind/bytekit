import { InputError } from "./input-error";
// Formats JSON without reading its values into JavaScript: numbers and texts are
// copied letter by letter. JSON.parse would round a 20-digit ID and turn 1.10 into 1.1.

export type JsonNode =
  | { type: "text" | "number" | "word"; raw: string }
  | { type: "list"; items: JsonNode[] }
  | { type: "object"; entries: { raw: string; key: string; value: JsonNode }[] };

/** Says where a JSON text is broken. Lines and columns count from one, as editors do. */
export class JsonError extends InputError {
  constructor(
    key: string,
    values: Record<string, string | number>,
    readonly at: number,
    readonly line: number,
    readonly column: number,
  ) {
    super(key, values);
  }
}

export type JsonFacts = {
  kind: "object" | "list" | "text" | "number" | "word";
  /** Entries of the outermost object or list. */
  size: number;
  /** Values in the whole document, without the objects and lists themselves. */
  values: number;
  depth: number;
  /** Keys that appear more than once in the same object. */
  repeated: string[];
};

export type JsonDocument = { root: JsonNode; facts: JsonFacts };

/** Deeper than this nobody nests on purpose, and the browser runs out of room. */
const DEEPEST = 1500;

const word = /(?:true|false|null)(?![\w$])/y;
const number = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
/** What JavaScript, Python and other languages print where JSON has a word of its own. */
const MEANT = new Map([["true", "true"], ["false", "false"], ...["null", "none", "nil", "undefined", "nan", "infinity"].map((one) => [one, "null"] as [string, string])]);
const text = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;

export function placeOf(source: string, at: number): { line: number; column: number } {
  const before = source.slice(0, at).split(/\r\n|\r|\n/);
  return { line: before.length, column: [...(before.at(-1) ?? "")].length + 1 };
}

export function readJson(source: string): JsonDocument {
  let at = source.startsWith("\uFEFF") ? 1 : 0;
  let values = 0;
  let deepest = 0;
  const repeated = new Set<string>();

  const fail = (key: string, vars: Record<string, string | number> = {}, where = at): never => {
    const { line, column } = placeOf(source, where);
    throw new JsonError(key, vars, where, line, column);
  };
  const skip = () => {
    while (at < source.length && /[ \t\r\n]/.test(source[at])) at += 1;
    if (source[at] === "/" && /[/*]/.test(source[at + 1] ?? "")) fail("JSON has no comments. Remove this one.");
  };
  const match = (pattern: RegExp): string | null => {
    pattern.lastIndex = at;
    const found = pattern.exec(source)?.[0] ?? null;
    if (found !== null) at += found.length;
    return found;
  };
  const shown = () => {
    const letter = String.fromCodePoint(source.codePointAt(at) ?? 32);
    return letter === "\n" || letter === "\r" ? "↵" : letter;
  };

  const readText = (): string => {
    const start = at;
    const raw = match(text);
    if (raw !== null) return raw;
    // Find out what is wrong with it, from the opening quote on.
    let index = start + 1;
    while (index < source.length) {
      const letter = source[index];
      if (letter === '"') break;
      if (letter === "\\") {
        if (!/^\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/.test(source.slice(index, index + 6))) fail("“{part}” is not an escape that JSON knows.", { part: source.slice(index, index + (source[index + 1] === "u" ? 6 : 2)) }, index);
        index += source[index + 1] === "u" ? 6 : 2;
        continue;
      }
      if (letter < " ") {
        if (letter === "\n" || letter === "\r") fail("This text is not closed before the line ends. Add a \", or write the line break as \\n.", {}, start);
        fail("A control character inside a text has to be written as an escape, such as \\t.", {}, index);
      }
      index += 1;
    }
    return fail("This text is never closed. A \" is missing.", {}, start);
  };

  const readValue = (depth: number): JsonNode => {
    if (depth > DEEPEST) fail("This is nested more than {count} levels deep, too deep for this page.", { count: DEEPEST });
    skip();
    const letter = source[at];
    if (letter === "{" || letter === "[") deepest = Math.max(deepest, depth);
    if (letter === undefined) return fail("The text ends where a value should be.");
    if (letter === "{") return readObject(depth);
    if (letter === "[") return readList(depth);
    values += 1;
    if (letter === '"') return { type: "text", raw: readText() };
    if (letter === "'") return fail("Texts need double quotes in JSON, not single ones.");
    const start = at;
    const digits = match(number);
    if (digits !== null) {
      if (/[\d.eExX_]/.test(source[at] ?? "")) fail(/^-?0$/.test(digits) && /\d/.test(source[at]) ? "A number cannot start with an extra 0." : "This is not a number as JSON writes them.", {}, start);
      return { type: "number", raw: digits };
    }
    const fixed = match(word);
    if (fixed !== null) return { type: "word", raw: fixed };
    if (letter === "]" || letter === "}") return fail("There is a comma, but no value after it.");
    const name = /^[\p{L}_$][\p{L}\p{N}_$]*/u.exec(source.slice(at, at + 60))?.[0];
    const meant = name && MEANT.get(name.toLowerCase());
    if (meant) return fail("“{word}” is not a JSON value. JSON writes {instead}.", { word: name, instead: meant });
    if (name) return fail("“{word}” is not a JSON value. A text needs double quotes.", { word: name });
    return fail("“{letter}” cannot stand here. A value is expected.", { letter: shown() });
  };

  const readObject = (depth: number): JsonNode => {
    const opened = at;
    at += 1;
    const entries: { raw: string; key: string; value: JsonNode }[] = [];
    const seen = new Set<string>();
    skip();
    if (source[at] === "}") {
      at += 1;
      return { type: "object", entries };
    }
    for (;;) {
      skip();
      if (at >= source.length) return fail("This { is never closed.", {}, opened);
      if (source[at] === "}") return fail("There is a comma, but no value after it.");
      if (source[at] === "'") return fail("Texts need double quotes in JSON, not single ones.");
      if (source[at] !== '"') return fail("A key in double quotes is expected here.");
      const raw = readText();
      const key = textOf(raw);
      if (seen.has(key)) repeated.add(key);
      seen.add(key);
      skip();
      if (source[at] !== ":") return at >= source.length ? fail("The text ends where a colon should be.") : fail("A colon is expected after the key {key}.", { key: raw });
      at += 1;
      entries.push({ raw, key, value: readValue(depth + 1) });
      skip();
      if (source[at] === ",") {
        at += 1;
        continue;
      }
      if (source[at] === "}") {
        at += 1;
        return { type: "object", entries };
      }
      if (at >= source.length) return fail("This { is never closed.", {}, opened);
      return fail("“{letter}” cannot stand here. A comma or a closing } is expected.", { letter: shown() });
    }
  };

  const readList = (depth: number): JsonNode => {
    const opened = at;
    at += 1;
    const items: JsonNode[] = [];
    skip();
    if (source[at] === "]") {
      at += 1;
      return { type: "list", items };
    }
    for (;;) {
      items.push(readValue(depth + 1));
      skip();
      if (source[at] === ",") {
        at += 1;
        continue;
      }
      if (source[at] === "]") {
        at += 1;
        return { type: "list", items };
      }
      if (at >= source.length) return fail("This [ is never closed.", {}, opened);
      return fail("“{letter}” cannot stand here. A comma or a closing ] is expected.", { letter: shown() });
    }
  };

  skip();
  if (at >= source.length) fail("There is nothing here yet. Paste some JSON.");
  const root = readValue(1);
  skip();
  if (at < source.length) fail("The JSON is complete here, but more text follows.");
  const size = root.type === "object" ? root.entries.length : root.type === "list" ? root.items.length : 1;
  return { root, facts: { kind: root.type, size, values, depth: deepest, repeated: [...repeated] } };
}

export type JsonStyle = {
  indent: "2" | "4" | "tab" | "none";
  sort: boolean;
  /** For reading: "Zo\u00eb" becomes "Zoë". Numbers stay as they were written in any case. */
  plain?: boolean;
};

/** What a text in quotes says. */
export const textOf = (raw: string): string => JSON.parse(raw) as string;

export function writeJson(root: JsonNode, { indent, sort, plain }: JsonStyle): string {
  const said = (raw: string) => (plain ? JSON.stringify(textOf(raw)) : raw);
  const step = indent === "tab" ? "\t" : indent === "none" ? "" : " ".repeat(Number(indent));
  const parts: string[] = [];
  const write = (node: JsonNode, level: number): void => {
    if (node.type === "object" || node.type === "list") {
      const [open, close] = node.type === "object" ? "{}" : "[]";
      const count = node.type === "object" ? node.entries.length : node.items.length;
      if (!count) {
        parts.push(open, close);
        return;
      }
      const line = step ? `\n${step.repeat(level + 1)}` : "";
      parts.push(open);
      // Sorted by code point, the same on every device. Keys that are there twice keep their order.
      const list = node.type === "object" && sort ? [...node.entries].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)) : node.type === "object" ? node.entries : node.items;
      list.forEach((one, index) => {
        parts.push(index ? "," : "", line);
        if ("value" in one) {
          parts.push(said(one.raw), step ? ": " : ":");
          write(one.value, level + 1);
        } else write(one, level + 1);
      });
      parts.push(step ? `\n${step.repeat(level)}` : "", close);
      return;
    }
    parts.push(node.type === "text" ? said(node.raw) : node.raw);
  };
  write(root, 0);
  return parts.join("");
}

export const formatJson = (source: string, style: JsonStyle): string => writeJson(readJson(source).root, style);
