import { locale, plural } from "@/i18n";
import { formatByteCount } from "./bytes";
import { type Exact, localText, toNumber } from "./exact";
import { splitDuration } from "./units";

/** Display units only. Canonical byte and timestamp formats stay in the codecs. */
export function byteCount(n: number) {
  const lang = locale();
  if (lang === "en") return formatByteCount(n);
  if (n < 1000) return unit(n, "byte", lang);
  const [amount, suffix] = formatByteCount(n).split(" ");
  return Number(amount).toLocaleString(lang, { minimumFractionDigits: amount.split(".")[1]?.length ?? 0 }) + " " + suffix;
}

/** What people count: an emoji is one character, although JavaScript stores two for it. */
export function countCharacters(text: string): number {
  let count = text.length;
  for (let at = 1; at < text.length; at += 1) {
    if ((text.charCodeAt(at) & 0xfc00) === 0xdc00 && (text.charCodeAt(at - 1) & 0xfc00) === 0xd800) count -= 1;
  }
  return count;
}

export function characters(of: string | number) {
  return plural(typeof of === "string" ? countCharacters(of) : of, "{count} character", "{count} characters");
}

export function unit(value: number | bigint, name: string, lang: string) {
  return new Intl.NumberFormat(lang, { style: "unit", unit: name, unitDisplay: "long", maximumFractionDigits: 9 }).format(value);
}

/** English is put together by hand, as the page is written before it reaches a browser and both have to agree. */
function amountOf(amount: Exact, word: string, lang: string): string {
  const text = localText(amount, lang);
  if (lang === "en") return `${text} ${word}${text === "1" ? "" : "s"}`;
  // Browsers have known these two for a short time only.
  if (word === "microsecond") return `${text} ${plural(toNumber(amount), "microsecond", "microseconds")}`;
  if (word === "nanosecond") return `${text} ${plural(toNumber(amount), "nanosecond", "nanoseconds")}`;
  return unit(amount.places ? toNumber(amount) : amount.digits, word, lang);
}

/** A length of time in words: "1 day, 2 hours, 30 minutes". */
export function durationWords(length: Exact, lang: string): string {
  const { negative, days, hours, minutes, seconds, small } = splitDuration(length);
  const whole = { day: days, hour: hours, minute: minutes };
  const parts = small ? [amountOf(small.amount, small.word, lang)] : Object.entries(whole).flatMap(([word, digits]) => (digits ? [amountOf({ digits, places: 0 }, word, lang)] : []));
  if (!small && (seconds.digits || !parts.length)) parts.push(amountOf(seconds, "second", lang));
  if (lang === "en") return `${negative ? "minus " : ""}${parts.join(", ")}`;
  return (negative ? "−" : "") + new Intl.ListFormat(lang, { type: "unit" }).format(parts);
}

const PLACES = /(?<=\p{Nd}[.,'’\u00a0\u202f\u066c])(?=\p{Nd}{2,3}(?!\p{Nd}))|(?<=[\p{L}\p{Nd}]\/)(?=\p{L})|(?<=\p{L}\.)(?=\p{L}{3})/u;

/** Where a value may go on in the next line: a long number after a group of its digits, a media type, a path or the name of a machine after a part of it. */
export function pieces(text: string): string[] {
  return text.length > 12 && text.length < 2000 ? text.split(PLACES) : [text];
}
