import { withoutEnd } from "../bytekit/bytes";
import { say } from "../bytekit/say";
import type { Slug } from "../tools";
import type { Guess } from "./guess";
// A value is often copied with what stands around it in a program, a style sheet or a settings file:
// "expires": 1700000000, or --accent: #b3261e; or new Date("2023-11-14") or, for nginx, expires 30d;

export type Inside = {
  /** What stands in front of the value. Empty when only quotes or a comma are around it. */
  name: string;
  value: string;
  /** The unit comes from the name, nobody wrote it. */
  told: boolean;
};

/** What a name says about a bare number of up to so many digits: "expires_in": 3600 are seconds, 1700000000 would be a date. */
const UNITS: [name: RegExp, digits: number, unit: string][] = [
  [/(?:ttl|max-?age|expires[-_]?in|lifetime|seconds|secs?)$/i, 8, "s"],
  [/(?:[-_]ms|Ms|millis(?:econds)?)$/, 10, "ms"],
  [/(?:bytes|file[-_]?size|content-length)$/i, 18, "B"],
];

/** Names that speak for a tool. */
const SPEAKS: Partial<Record<Slug, RegExp>> = {
  chmod: /mode|perm/i,
  color: /colou?r|background|fill|stroke|border|accent/i,
  "data-size": /size|mem|limit|quota|bytes/i,
  duration: /time|ttl|age$|interval|delay|sec$|duration|period|expires|lifetime|retention/i,
  "http-status": /status|code|error/i,
  timestamp: /date|time|at$|exp$|nbf$|until|since|created|updated|modified/i,
};

/** Names of things that only look like something this app reads. */
const OTHERS = /version|sha3|shake|blake|keccak|ripemd|rmd|sm3/i;

export function inside(text: string): Inside | null {
  if (text.includes("\n")) return null;
  const bare = withoutEnd(text, " ,;");
  // A colon with a number right behind it is a port or a time, unless the name has quotes.
  const [, before = "", behind = bare] =
    /^([^:=]{1,60})(?::(?!\d)|(?<=["'])\s*:|:?=)\s*(\S.*)$/.exec(bare) ?? (/["';]$/.test(text) ? /^(\w{1,60})\s+(["'].*|\S+)$/.exec(bare) : null) ?? [];
  // rgb(1 2 3) is a value itself.
  const [, called = "", given = behind] = /^(?:new\s+)?(?!(?:rgba?|hsla?|hwb|(?:ok)?l(?:ab|ch)|color)\()([\w$.]{1,60})\(([^()]*)\)$/i.exec(behind) ?? [];
  const name = `${before.replace(/["'\s]+$/, "")} ${called}`.trim();
  const value = (/^(["'`])(.*)\1$/.exec(given)?.[2] ?? given).trim();
  if (!value || value === text || OTHERS.test(name)) return null;
  const unit = /^\d{2,}$/.test(value) ? UNITS.find(([form, digits]) => value.length <= digits && form.test(name))?.[2] : undefined;
  return { name, value: unit ? `${value} ${unit}` : value, told: unit !== undefined };
}

/** What a guess about the value is worth for the whole line. Room: 755 and Name: Tan are neither rights nor a colour. */
export function weighed(guess: Guess, { name, value, told }: Inside): Guess | null {
  if (told) return { ...guess, why: say("The name in front says what the number counts.") };
  if (SPEAKS[guess.slug]?.test(name)) return guess.sure < 40 ? null : { ...guess, sure: Math.max(80, guess.sure - 5) };
  return guess.sure <= 75 || (name && /^(?:\d{1,4}|[a-z]+)$/i.test(value)) ? null : { ...guess, sure: guess.sure - 5 };
}
