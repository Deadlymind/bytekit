import type { HashAlgorithm } from "../bytekit/lists";
import { InputError } from "../bytekit/input-error";
import { type Say, say } from "../bytekit/say";
import type { Slug } from "../tools";
import { type AnyState, INPUT, SECRET, type States } from "./states";
// The tools that turn one text into another: how they are called and offered in a chain. What they do stands in run/.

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
  /** What it does with these settings, in one or two words. */
  does: (state: States[S]) => Say;
  /** The ways it is offered as the next step of a chain. */
  ways: { does: Say; state: Partial<States[S]> }[];
};

const STEPS = {
  base64: {
    does: ({ mode }) => (mode === "encode" ? say("Encode") : say("Decode")),
    ways: [
      { does: say("Decode"), state: { mode: "decode" } },
      { does: say("Encode"), state: { mode: "encode" } },
      { does: say("Encode, safe for addresses"), state: { mode: "encode", urlSafe: true, padding: false } },
    ],
  },
  "url-encode": {
    does: ({ mode }) => (mode === "encode" ? say("Encode") : say("Decode")),
    ways: [
      { does: say("Decode"), state: { mode: "decode" } },
      { does: say("Encode"), state: { mode: "encode" } },
    ],
  },
  "html-entities": {
    does: ({ mode }) => (mode === "encode" ? say("Encode") : say("Decode")),
    ways: [
      { does: say("Decode"), state: { mode: "decode" } },
      { does: say("Encode"), state: { mode: "encode" } },
    ],
  },
  "unicode-escape": {
    does: ({ mode, decodeAs }) => (mode === "encode" ? say("Write as escapes") : decodeAs === "escapes" ? say("Read escapes") : say("Read hexadecimal bytes")),
    ways: [
      { does: say("Read escapes"), state: { mode: "decode", decodeAs: "escapes" } },
      { does: say("Read hexadecimal bytes"), state: { mode: "decode", decodeAs: "utf-8" } },
      { does: say("Write as escapes"), state: { mode: "encode", format: "js" } },
      { does: say("Write as hexadecimal bytes"), state: { mode: "encode", format: "utf8-hex" } },
    ],
  },
  "string-escape": {
    does: ({ mode }) => (mode === "escape" ? say("Escape") : say("Unescape")),
    ways: [
      { does: say("Unescape"), state: { mode: "unescape", target: "json" } },
      { does: say("Escape"), state: { mode: "escape", target: "json" } },
    ],
  },
  "query-to-json": {
    does: ({ mode }) => (mode === "to-json" ? say("Query to JSON") : say("JSON to query")),
    ways: [
      { does: say("Query to JSON"), state: { mode: "to-json" } },
      { does: say("JSON to query"), state: { mode: "to-query" } },
    ],
  },
  json: {
    does: ({ indent, sort }) => (indent === "none" ? say("One line") : sort ? say("Indent and sort") : say("Indent")),
    ways: [
      { does: say("Indent"), state: { indent: "2", sort: false } },
      { does: say("Indent and sort"), state: { indent: "2", sort: true } },
      { does: say("One line"), state: { indent: "none", sort: false } },
    ],
  },
  compress: {
    does: ({ mode }) => (mode === "pack" ? say("Compress") : say("Decompress")),
    ways: [
      { does: say("Decompress"), state: { mode: "unpack" } },
      { does: say("Compress"), state: { mode: "pack", wrapper: "gzip", show: "base64" } },
    ],
  },
  hash: {
    does: ({ algorithm, hmac }) => say(hmac ? `HMAC ${algorithm}` : algorithm),
    ways: (["SHA-256", "SHA-512", "SHA-1", "MD5"] as HashAlgorithm[]).map((algorithm) => ({ does: say(algorithm), state: { algorithm, format: "hex" as const, hmac: false } })),
  },
  jwt: {
    does: () => say("Read what is inside"),
    ways: [{ does: say("Read what is inside"), state: {} }],
  },
  "url-parser": {
    does: () => say("Parameters as JSON"),
    ways: [{ does: say("Parameters as JSON"), state: {} }],
  },
  timestamp: {
    does: () => say("Date as ISO 8601"),
    ways: [{ does: say("Date as ISO 8601"), state: { unit: "auto", assumeUtc: true } }],
  },
  "number-base": {
    does: ({ base }) => (base === "10" ? say("Decimal to hexadecimal") : say("To decimal")),
    ways: [
      { does: say("Decimal to hexadecimal"), state: { base: "10" } },
      { does: say("Hexadecimal to decimal"), state: { base: "16" } },
    ],
  },
  color: {
    does: () => say("Colour as hex"),
    ways: [{ does: say("Colour as hex"), state: {} }],
  },
  "text-inspector": {
    does: ({ eol, hidden, trim, bom, final }) => (eol === "keep" && !hidden && !trim && !bom && !final ? say("Leave as it is") : say("Tidy")),
    ways: [{ does: say("Remove hidden characters"), state: { hidden: true, trim: true, bom: true, eol: "lf" } }],
  },
} satisfies { [S in Slug]?: Step<S> };

export type StepSlug = keyof typeof STEPS;
export const STEP_SLUGS = Object.keys(STEPS) as StepSlug[];
export const isStep = (slug: string): slug is StepSlug => Object.hasOwn(STEPS, slug);

const stepOf = (slug: StepSlug): Step<StepSlug> => STEPS[slug] as unknown as Step<StepSlug>;
export const doesStep = (slug: StepSlug, state: object): Say => stepOf(slug).does(state as never);
export const waysOf = (slug: StepSlug): { does: Say; state: AnyState }[] => stepOf(slug).ways as { does: Say; state: AnyState }[];

/** The settings of a step without the text and without anything secret: this is what a chain keeps. */
export function settingsOf(slug: Slug, state: object): AnyState {
  const left = new Set<string>([INPUT[slug], ...(SECRET[slug] ?? []), ...(slug === "hash" ? ["expected"] : [])]);
  return Object.fromEntries(Object.entries(state as AnyState).filter(([key]) => !left.has(key)));
}

export type ChainStep = { slug: StepSlug; settings: AnyState };
export type StepRun = { state: "done"; result: Result } | { state: "failed"; error: InputError } | { state: "waiting" };
