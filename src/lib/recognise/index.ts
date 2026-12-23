import { withoutEnd } from "../bytekit/bytes";
import { stripHidden } from "../bytekit/inspect";
import { anyText, curl, headers, hidden, json } from "./documents";
import { base64, entities, escapes, hexBytes, keys, percent, token } from "./encoded";
import type { Detector, Guess, Look } from "./guess";
import { address, color, cron, duration, hash, id, mime, mode, network, number, query, size, status, time } from "./values";
// Works out which cards fit a text. Every detector stands for itself, the surest one wins.

export type { Guess, Row, Shown } from "./guess";
export { looksSecret } from "./secrets";

const short: Detector[] = [id, time, hash, color, network, address, query, cron, mode, status, mime, size, duration, number, hexBytes];
const any: Detector[] = [token, keys, base64, percent, entities, escapes, json, curl, headers, hidden];

/** The value in a line that was copied with its name, its quotes or the comma behind it: "expires": 1700000000, or --accent: #b3261e; */
function inside(text: string): string | null {
  // A colon with a number right behind it is a port or a time, unless the name has quotes.
  const [, name = "", rest = text] = /^([^:=\n]{1,60})(?::(?!\d)|(?<=["'])\s*:|:?=)\s*(\S[^\n]*)$/.exec(text) ?? [];
  const value = withoutEnd(rest, " ,;");
  const inner = (/^(["'`])([^\n]*)\1$/.exec(value)?.[2] ?? value).trim();
  // The name can say that it is something else: a version, another kind of hash.
  if (!inner || inner === text || /version|sha3|shake|blake|keccak|ripemd|rmd|sm3/i.test(name)) return null;
  // Room: 755 and Name: Tan are neither rights nor a colour.
  if (name && /^\d{1,4}$/.test(inner) && !/status|code|error|mode|perm/i.test(name)) return null;
  if (name && /^[a-z]+$/i.test(inner) && !/colou?r|background|fill|stroke|border|accent/i.test(name)) return null;
  return inner;
}
/** A guess about a part of the text has to be better than this. */
const PLAIN = 75;

/** Longer texts are only looked at by the detectors that are made for them. */
const SHORT = 2000;
const LONG = 2_000_000;

export function recognise(raw: string, { now = null, most = 6 }: { now?: number | null; most?: number } = {}): Guess[] {
  if (!raw.trim()) return [];
  if (raw.length > LONG) return [anyText({ raw, text: raw.slice(0, SHORT), now })].flat().filter((guess) => guess !== null).slice(0, most);
  // A copied value often brings an invisible character along. It is reported, and the rest is read without it.
  const look: Look = { raw, text: stripHidden(raw).trim(), now };
  const best = new Map<string, Guess>();
  const add = (guess: Guess | null) => {
    if (guess && guess.sure > (best.get(guess.slug)?.sure ?? 0)) best.set(guess.slug, guess);
  };
  for (const detect of [...(look.text.length <= SHORT ? short : []), ...any, anyText]) [detect(look)].flat().forEach(add);
  const part = look.text.length <= SHORT ? inside(look.text) : null;
  if (part) for (const detect of [...short, token]) [detect({ ...look, text: part })].flat().forEach((guess) => add(guess && guess.sure > PLAIN ? { ...guess, sure: guess.sure - 5 } : null));
  return [...best.values()].sort((a, b) => b.sure - a.sure).slice(0, most);
}

/** Whether the first answer is one, or only the first of several possibilities. */
export const isClear = (guesses: Guess[]): boolean => (guesses[0]?.sure ?? 0) >= 60;
