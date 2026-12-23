import { locale, plural } from "@/i18n";
import { formatByteCount } from "./bytes";
import { humanDuration, splitDuration } from "./units";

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

export function unit(value: number, name: string, lang: string) {
  return new Intl.NumberFormat(lang, { style: "unit", unit: name, unitDisplay: "long", maximumFractionDigits: 9 }).format(value);
}

export function durationWords(ns: number, lang: string) {
  if (lang === "en") return humanDuration(ns);
  const p = splitDuration(ns);
  const parts: string[] = [];
  if (p.days) parts.push(unit(p.days, "day", lang));
  if (p.hours) parts.push(unit(p.hours, "hour", lang));
  if (p.minutes) parts.push(unit(p.minutes, "minute", lang));
  if (!parts.length && !p.seconds && p.nanos) {
    if (p.nanos >= 1e6) parts.push(unit(p.nanos / 1e6, "millisecond", lang));
    else if (p.nanos >= 1e3) {
      const amount = p.nanos / 1e3;
      parts.push(amount.toLocaleString(lang) + " " + plural(amount, "microsecond", "microseconds"));
    } else parts.push(p.nanos.toLocaleString(lang) + " " + plural(p.nanos, "nanosecond", "nanoseconds"));
  } else if (p.seconds || p.nanos || !parts.length) {
    parts.push(unit(p.seconds + p.nanos / 1e9, "second", lang));
  }
  return (p.negative ? "−" : "") + new Intl.ListFormat(lang, { type: "unit" }).format(parts);
}
