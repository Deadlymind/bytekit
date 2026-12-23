import { formatInBase, parseInBase } from "../bytekit/bases";
import { base64Decode, base64Encode, fromHex, looksLikeText, sniffFileType, toHex, utf8Decode, utf8Encode } from "../bytekit/bytes";
import { parseColor, summarizeColor } from "../bytekit/color";
import { compress, decompress } from "../bytekit/compress";
import { decodeEntities, encodeEntities } from "../bytekit/entities";
import { escapeString, unescapeString } from "../bytekit/escape";
import { type HashAlgorithm, hashBytes, hmacBytes } from "../bytekit/hash";
import { InputError } from "../bytekit/input-error";
import { convertLineEndings, stripBom, stripHidden, trimTrailingWhitespace } from "../bytekit/inspect";
import { formatJson } from "../bytekit/json";
import { decodeJwt } from "../bytekit/jwt";
import { emptyParts, jsonToQuery, queryToJson } from "../bytekit/query-json";
import { type Say, say } from "../bytekit/say";
import { parseTime } from "../bytekit/time";
import { decodeHexDump, unicodeDecode, unicodeEncode } from "../bytekit/unicode";
import { parseUrl, urlDecode, urlEncode } from "../bytekit/url";
import type { Slug } from "../tools";
import { type AnyState, INPUT, SECRET, settle, type States } from "./states";
// The tools that turn one text into another. The same function works on the tool's own page and as a step of a chain.

export type Level = "info" | "good" | "warn" | "bad";
export type Note = { level: Level; says: Say };
export type Result = {
  text: string;
  notes: Note[];
  /** The bytes behind the text, or instead of it when they are not text. */
  bytes?: Uint8Array;
};

export class StepError extends InputError {}

type Step<S extends Slug> = {
  run: (state: States[S]) => Result | Promise<Result>;
  /** What it does with these settings, in one or two words. */
  does: (state: States[S]) => Say;
  /** The ways it is offered as the next step of a chain. */
  ways: { does: Say; state: Partial<States[S]> }[];
};

const only = (text: string, notes: Note[] = []): Result => ({ text, notes });
const warn = (says: Say): Note => ({ level: "warn", says });

/** Bytes that came out of a decoder. Data that is not text has no text, only its bytes. */
function fromBytes(bytes: Uint8Array, notes: Note[] = []): Result {
  const file = sniffFileType(bytes);
  if (bytes.length === 0 || (!(file?.image && file.extension !== "svg") && looksLikeText(bytes))) return { text: utf8Decode(bytes), notes, bytes };
  return { text: "", notes: [...notes, { level: "info", says: file ? say("Inside is a file: {type}.", { type: file.label }) : say("What is inside is not text.") }], bytes };
}

/** Reads bytes that were written as Base64 or as hexadecimal digits. */
export function bytesOf(text: string): Uint8Array {
  const plain = text.replace(/\s+/g, "");
  const hex = /^(?:[0-9a-f]{2})+$/i.test(plain) && /^(?:1f8b|78(?:01|5e|9c|da))/i.test(plain) ? fromHex(plain) : null;
  return hex ?? base64Decode(text);
}

export function keyBytes(text: string, encoding: "text" | "hex" | "base64"): Uint8Array {
  if (encoding === "text") return utf8Encode(text);
  const bytes = encoding === "hex" ? fromHex(text) : base64Decode(text);
  if (!bytes) throw new StepError("The key is not hexadecimal: it needs pairs of the digits 0 to 9 and a to f.");
  return bytes;
}
export function writeHash(bytes: Uint8Array, format: "hex" | "HEX" | "base64"): string {
  return format === "base64" ? base64Encode(bytes) : toHex(bytes, format === "HEX");
}

const STEPS = {
  base64: {
    run: ({ mode, input, urlSafe, padding, wrap, dataUrl }) => {
      if (mode === "decode") return input.trim() ? fromBytes(base64Decode(input)) : only("");
      const bytes = utf8Encode(input);
      if (!input) return only("");
      return dataUrl ? only(`data:text/plain;charset=utf-8;base64,${base64Encode(bytes)}`) : only(base64Encode(bytes, { urlSafe, padding, wrap: Number(wrap) }));
    },
    does: ({ mode }) => (mode === "encode" ? say("Encode") : say("Decode")),
    ways: [
      { does: say("Decode"), state: { mode: "decode" } },
      { does: say("Encode"), state: { mode: "encode" } },
      { does: say("Encode, safe for addresses"), state: { mode: "encode", urlSafe: true, padding: false } },
    ],
  },
  "url-encode": {
    run: ({ mode, variant, plus, input }) => {
      if (mode === "encode") return only(urlEncode(input, variant));
      const { text, invalid } = urlDecode(input, { plusAsSpace: plus });
      return only(text, invalid ? [warn(say("{count} percent signs were left as they are, because no two hexadecimal digits or no valid character follow them.", { count: invalid }))] : []);
    },
    does: ({ mode }) => (mode === "encode" ? say("Encode") : say("Decode")),
    ways: [
      { does: say("Decode"), state: { mode: "decode" } },
      { does: say("Encode"), state: { mode: "encode" } },
    ],
  },
  "html-entities": {
    run: ({ mode, scope, named, hex, input }) => {
      if (mode === "encode") return only(encodeEntities(input, { scope, named, hex }));
      const { text, unknown } = decodeEntities(input, resolveInBrowser);
      return only(text, unknown.length ? [warn(say("Not known to HTML and left as they are: {names}", { names: unknown.slice(0, 8).join(" ") + (unknown.length > 8 ? " …" : "") }))] : []);
    },
    does: ({ mode }) => (mode === "encode" ? say("Encode") : say("Decode")),
    ways: [
      { does: say("Decode"), state: { mode: "decode" } },
      { does: say("Encode"), state: { mode: "encode" } },
    ],
  },
  "unicode-escape": {
    run: ({ mode, format, decodeAs, keepAscii, lowercase, input }) => {
      if (mode === "encode") return only(unicodeEncode(input, format, { keepAscii, lowercase }));
      if (decodeAs === "escapes") {
        const { text, decoded } = unicodeDecode(input);
        return only(text, decoded || !input ? [] : [{ level: "info", says: say("There are no escapes in this text, so it stays as it is.") }]);
      }
      const text = decodeHexDump(input, decodeAs);
      if (text === null) throw new StepError(decodeAs === "utf-8" ? "Bytes in hexadecimal are pairs of the digits 0 to 9 and a to f, such as 48 69." : "Code units in hexadecimal have up to four digits each, with spaces between them, such as 0048 0069.");
      return only(text);
    },
    does: ({ mode, decodeAs }) => (mode === "encode" ? say("Write as escapes") : decodeAs === "escapes" ? say("Read escapes") : say("Read hexadecimal bytes")),
    ways: [
      { does: say("Read escapes"), state: { mode: "decode", decodeAs: "escapes" } },
      { does: say("Read hexadecimal bytes"), state: { mode: "decode", decodeAs: "utf-8" } },
      { does: say("Write as escapes"), state: { mode: "encode", format: "js" } },
      { does: say("Write as hexadecimal bytes"), state: { mode: "encode", format: "utf8-hex" } },
    ],
  },
  "string-escape": {
    run: ({ mode, target, wrap, input }) => {
      if (!input) return only("");
      if (mode === "unescape") return only(unescapeString(input, target));
      const sql = target === "sql" || target === "sql-mysql";
      return only(escapeString(input, target, wrap), sql ? [warn(say("Placeholders of your database library are safer than any escaping by hand."))] : []);
    },
    does: ({ mode }) => (mode === "escape" ? say("Escape") : say("Unescape")),
    ways: [
      { does: say("Unescape"), state: { mode: "unescape", target: "json" } },
      { does: say("Escape"), state: { mode: "escape", target: "json" } },
    ],
  },
  "query-to-json": {
    run: ({ mode, nested, dots, coerce, style, encode, input }) => {
      if (!input.trim()) return only("");
      if (mode === "to-json") {
        const { json, count } = queryToJson(input, { nested, dots, coerce });
        return only(json, count ? [] : [{ level: "info", says: say("This address has nothing after a question mark.") }]);
      }
      const text = jsonToQuery(input, style, encode);
      const lost = emptyParts(JSON.parse(input));
      return only(text, lost.length ? [warn(say("Empty lists and objects cannot be written in a query and are left out: {names}", { names: lost.slice(0, 6).join(", ") }))] : []);
    },
    does: ({ mode }) => (mode === "to-json" ? say("Query to JSON") : say("JSON to query")),
    ways: [
      { does: say("Query to JSON"), state: { mode: "to-json" } },
      { does: say("JSON to query"), state: { mode: "to-query" } },
    ],
  },
  json: {
    run: ({ input, indent, sort }) => only(input.trim() ? formatJson(input, { indent, sort }) : ""),
    does: ({ indent, sort }) => (indent === "none" ? say("One line") : sort ? say("Indent and sort") : say("Indent")),
    ways: [
      { does: say("Indent"), state: { indent: "2", sort: false } },
      { does: say("Indent and sort"), state: { indent: "2", sort: true } },
      { does: say("One line"), state: { indent: "none", sort: false } },
    ],
  },
  compress: {
    run: async ({ mode, wrapper, show, input }) => {
      if (!input) return only("");
      if (mode === "unpack") {
        const found = await decompress(bytesOf(input));
        const notes: Note[] = [];
        if (found.damaged) notes.push(warn(say("The data breaks off. This is what could be read before that.")));
        if (found.cut) notes.push(warn(say("The result is larger than 64 MB. This is only its beginning.")));
        return fromBytes(found.bytes, notes);
      }
      const packed = await compress(utf8Encode(input), wrapper);
      return { text: show === "hex" ? toHex(packed) : base64Encode(packed), notes: [], bytes: packed };
    },
    does: ({ mode }) => (mode === "pack" ? say("Compress") : say("Decompress")),
    ways: [
      { does: say("Decompress"), state: { mode: "unpack" } },
      { does: say("Compress"), state: { mode: "pack", wrapper: "gzip", show: "base64" } },
    ],
  },
  hash: {
    run: ({ input, algorithm, format, hmac, key, keyEncoding }) => {
      const bytes = utf8Encode(input);
      return only(writeHash(hmac ? hmacBytes(algorithm, keyBytes(key, keyEncoding), bytes) : hashBytes(algorithm, bytes), format));
    },
    does: ({ algorithm, hmac }) => say(hmac ? `HMAC ${algorithm}` : algorithm),
    ways: (["SHA-256", "SHA-512", "SHA-1", "MD5"] as HashAlgorithm[]).map((algorithm) => ({ does: say(algorithm), state: { algorithm, format: "hex" as const, hmac: false } })),
  },
  jwt: {
    run: ({ token }) => {
      if (!token.trim()) return only("");
      const { payload, payloadJson, payloadText } = decodeJwt(token);
      return only(payload ? payloadJson : (payloadText ?? ""));
    },
    does: () => say("Read what is inside"),
    ways: [{ does: say("Read what is inside"), state: {} }],
  },
  "url-parser": {
    run: ({ input }) => {
      if (!input.trim()) return only("");
      return only(queryToJson(parseUrl(input).query, { nested: true }).json);
    },
    does: () => say("Parameters as JSON"),
    ways: [{ does: say("Parameters as JSON"), state: {} }],
  },
  timestamp: {
    run: ({ input, unit, assumeUtc }) => {
      if (!input.trim()) return only("");
      return only(new Date(parseTime(input, unit, assumeUtc).ms).toISOString());
    },
    does: () => say("Date as ISO 8601"),
    ways: [{ does: say("Date as ISO 8601"), state: { unit: "auto", assumeUtc: true } }],
  },
  "number-base": {
    run: ({ base, text, custom, uppercase }) => {
      if (!text.trim()) return only("");
      const from = base === "custom" ? custom : Number(base);
      return only(formatInBase(parseInBase(text, from), from === 10 ? 16 : 10, { uppercase }));
    },
    does: ({ base }) => (base === "10" ? say("Decimal to hexadecimal") : say("To decimal")),
    ways: [
      { does: say("Decimal to hexadecimal"), state: { base: "10" } },
      { does: say("Hexadecimal to decimal"), state: { base: "16" } },
    ],
  },
  color: {
    run: ({ text }) => only(text.trim() ? summarizeColor(parseColor(text).rgb).hex : ""),
    does: () => say("Colour as hex"),
    ways: [{ does: say("Colour as hex"), state: {} }],
  },
  "text-inspector": {
    run: ({ text, eol, hidden, trim, bom, final }) => {
      let next = text;
      if (bom) next = stripBom(next);
      if (hidden) next = stripHidden(next);
      if (trim) next = trimTrailingWhitespace(next);
      if (final && next && !/[\r\n]$/.test(next)) next += /\r\n/.test(next) ? "\r\n" : /\r/.test(next) ? "\r" : "\n";
      if (eol !== "keep") next = convertLineEndings(next, eol);
      return only(next);
    },
    does: ({ eol, hidden, trim, bom, final }) => (eol === "keep" && !hidden && !trim && !bom && !final ? say("Leave as it is") : say("Tidy")),
    ways: [{ does: say("Remove hidden characters"), state: { hidden: true, trim: true, bom: true, eol: "lf" } }],
  },
} satisfies { [S in Slug]?: Step<S> };

export type StepSlug = keyof typeof STEPS;
export const STEP_SLUGS = Object.keys(STEPS) as StepSlug[];
export const isStep = (slug: string): slug is StepSlug => Object.hasOwn(STEPS, slug);

const stepOf = (slug: StepSlug): Step<StepSlug> => STEPS[slug] as unknown as Step<StepSlug>;
export const runStep = <S extends StepSlug>(slug: S, state: States[S]): Result | Promise<Result> => stepOf(slug).run(state as never);
export const doesStep = <S extends StepSlug>(slug: S, state: States[S]): Say => stepOf(slug).does(state as never);
export const waysOf = (slug: StepSlug): { does: Say; state: AnyState }[] => stepOf(slug).ways as { does: Say; state: AnyState }[];

/** The settings of a step without the text and without anything secret: this is what a chain keeps. */
export function settingsOf<S extends Slug>(slug: S, state: States[S]): Partial<States[S]> {
  const left = new Set<string>([INPUT[slug], ...(SECRET[slug] ?? []), ...(slug === "hash" ? ["expected"] : [])]);
  return Object.fromEntries(Object.entries(state).filter(([key]) => !left.has(key))) as Partial<States[S]>;
}

/** Only the browser's own parser knows all 2,231 names of HTML. */
function resolveInBrowser(name: string): string | null {
  if (typeof DOMParser === "undefined") return null;
  const text = new DOMParser().parseFromString(`&${name};`, "text/html").body.textContent ?? "";
  return text && text !== `&${name};` ? text : null;
}

export type ChainStep = { slug: StepSlug; settings: AnyState };
export type StepRun = { state: "done"; result: Result } | { state: "failed"; error: InputError } | { state: "waiting" };

/** Whether what a step gives can go into another one. */
const usable = ({ text, bytes }: Result): boolean => text !== "" || !bytes?.length;

const failed = (error: unknown): StepRun => ({ state: "failed", error: error instanceof InputError ? error : new StepError("This step does not work with this text.") });

function finish(result: Result): StepRun {
  if (!usable(result)) throw new StepError("What comes out here is not text, so nothing can go on with it. Open the tool to save it as a file.");
  return { state: "done", result };
}
function doStep({ slug, settings }: ChainStep, text: string): Result | Promise<Result> {
  if (slug === "hash" && settings.hmac) throw new StepError("An HMAC needs its key, and keys are never kept. Choose a plain hash here, or open the tool.");
  return runStep(slug, settle(slug, { ...settings, [INPUT[slug]]: text }));
}

/** Runs a text through all steps that need no waiting. `unfinished` says that `runChain` knows more. */
export function runChainNow(input: string, steps: ChainStep[]): { runs: StepRun[]; unfinished: boolean } {
  const runs: StepRun[] = [];
  let text = input;
  let unfinished = false;
  for (const step of steps) {
    if (runs.some(({ state }) => state !== "done")) {
      runs.push({ state: "waiting" });
      continue;
    }
    try {
      const result = doStep(step, text);
      if (result instanceof Promise) {
        // The real run takes care of it, also when it fails.
        result.catch(() => undefined);
        unfinished = true;
        runs.push({ state: "waiting" });
        continue;
      }
      runs.push(finish(result));
      text = result.text;
    } catch (error) {
      runs.push(failed(error));
    }
  }
  return { runs, unfinished };
}

/** Runs a text through all steps. After the first one that fails the others wait. */
export async function runChain(input: string, steps: ChainStep[]): Promise<StepRun[]> {
  const runs: StepRun[] = [];
  let text = input;
  for (const step of steps) {
    if (runs.some(({ state }) => state !== "done")) {
      runs.push({ state: "waiting" });
      continue;
    }
    try {
      const result = await doStep(step, text);
      runs.push(finish(result));
      text = result.text;
    } catch (error) {
      runs.push(failed(error));
    }
  }
  return runs;
}
