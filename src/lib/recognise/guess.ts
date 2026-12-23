import type { States } from "../bench/states";
import { InputError } from "../bytekit/input-error";
import type { Say } from "../bytekit/say";
import type { Slug } from "../tools";
// What the machine says about a text: which card fits, why, and what the card answers.

/** Something to print on a card. Plain text is data and stays as it is, the rest is put into words when it is shown. */
export type Shown = string | Say | { error: InputError } | { time: number } | { cron: string } | { seconds: number | string } | { number: number | string } | { bits: number; steps: "si" | "iec" };
export type Row = { label: string; value: Shown };

type GuessFor<S extends Slug> = {
  slug: S;
  /** From 0 to 100. Below 50 it is only one of several possibilities. */
  sure: number;
  /** "Three Base64URL parts with dots between them." */
  why: Say;
  main: Shown;
  rows?: Row[];
  /** A colour to show beside the answer. */
  swatch?: string;
  /** What the tool opens with. */
  state: Partial<States[S]>;
  /** The rest of the answer, for things that take a moment. */
  later?: () => Promise<Pick<GuessFor<S>, "main" | "rows">>;
};
export type Guess = { [S in Slug]: GuessFor<S> }[Slug];

export type Look = {
  /** The text without the characters nobody sees and without space around it. */
  text: string;
  /** Exactly what was pasted. */
  raw: string;
  /** Null where nobody can know the time, as in the page before it is started. */
  now: number | null;
};
export type Detector = (look: Look) => Guess | Guess[] | null;

export const cut = (text: string, most = 160): string => (text.length > most ? `${text.slice(0, most).trimEnd()}…` : text);
/** Reads something that may fail, for tries that are allowed to fail. */
export function attempt<T>(read: () => T): T | null {
  try {
    return read();
  } catch {
    return null;
  }
}
/** The same where the mistake is worth a card: it says what the tool would say. */
export function tried<T>(read: () => T): T | InputError | null {
  try {
    return read();
  } catch (error) {
    return error instanceof InputError ? error : null;
  }
}
