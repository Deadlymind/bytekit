import { stripHidden } from "../bytekit/inspect";
import { hidden, anyText, headers, json } from "./documents";
import { base64, entities, escapes, hexBytes, keys, percent, token } from "./encoded";
import type { Detector, Guess, Look } from "./guess";
import { address, color, cron, duration, hash, id, mime, mode, network, number, query, size, status, time } from "./values";
// Works out which cards fit a text. Every detector stands for itself, the surest one wins.

export type { Guess, Row, Shown } from "./guess";
export { looksSecret } from "./secrets";

const short: Detector[] = [id, time, hash, color, network, address, query, cron, mode, status, mime, size, duration, number, hexBytes];
const any: Detector[] = [token, keys, base64, percent, entities, escapes, json, headers, hidden];

/** Longer texts are only looked at by the detectors that are made for them. */
const SHORT = 2000;
const LONG = 2_000_000;

export function recognise(raw: string, { now = null, most = 6 }: { now?: number | null; most?: number } = {}): Guess[] {
  if (!raw.trim()) return [];
  if (raw.length > LONG) return [anyText({ raw, text: raw.slice(0, SHORT), now })].flat().filter((guess) => guess !== null).slice(0, most);
  // A copied value often brings an invisible character along. It is reported, and the rest is read without it.
  const look: Look = { raw, text: stripHidden(raw).trim(), now };
  const best = new Map<string, Guess>();
  for (const detect of [...(look.text.length <= SHORT ? short : []), ...any, anyText]) {
    for (const guess of [detect(look)].flat()) {
      if (guess && guess.sure > (best.get(guess.slug)?.sure ?? 0)) best.set(guess.slug, guess);
    }
  }
  return [...best.values()].sort((a, b) => b.sure - a.sure).slice(0, most);
}

/** Whether the first answer is one, or only the first of several possibilities. */
export const isClear = (guesses: Guess[]): boolean => (guesses[0]?.sure ?? 0) >= 60;
