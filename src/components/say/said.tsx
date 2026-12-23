"use client";

import { t } from "@/i18n";
import { parseCron } from "@/lib/bytekit/cron";
import { durationWords } from "@/lib/bytekit/display";
import type { InputError } from "@/lib/bytekit/input-error";
import { describeSchedule } from "@/lib/bytekit/schedule-display";
import type { Say, SayValue } from "@/lib/bytekit/say";
import { formatNumber, humanSize } from "@/lib/bytekit/units";
import type { Shown } from "@/lib/recognise";
import { useLocale } from "@/use-locale";

const put = (value: SayValue, lang: string): string | number => {
  if (typeof value !== "object") return value;
  return "number" in value ? formatNumber(value.number, 15, lang) : durationWords(value.seconds * 1e9, lang);
};

/** Puts a sentence into the words of the page. */
export const inWords = ({ text, values }: Say, lang: string): string => t(text, values ? Object.fromEntries(Object.entries(values).map(([name, value]) => [name, put(value, lang)])) : undefined);

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const two = (value: number) => String(value).padStart(2, "0");

/** English is put together by hand: the page is written before it reaches a browser, and both have to agree on every comma. */
export function dateInWords(time: number, lang: string): string {
  const date = new Date(time);
  if (Number.isNaN(date.getTime())) return "–";
  if (lang !== "en") return `${new Intl.DateTimeFormat(lang, { dateStyle: "long", timeStyle: "medium", timeZone: "UTC" }).format(date)} UTC`;
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()}, ${two(date.getUTCHours())}:${two(date.getUTCMinutes())}:${two(date.getUTCSeconds())} UTC`;
}

export function shownText(shown: Shown, lang: string): string {
  if (typeof shown === "string") return shown;
  if ("time" in shown) return dateInWords(shown.time, lang);
  if ("seconds" in shown) return durationWords(shown.seconds * 1e9, lang);
  if ("number" in shown) return formatNumber(shown.number, 15, lang);
  if ("bits" in shown) return humanSize(shown.bits, shown.steps, lang);
  if ("cron" in shown) return describeSchedule(parseCron(shown.cron), lang).summary;
  return inWords(shown, lang);
}

/** Data stays as it is, everything else is said in the language of the page. */
export function Said({ of }: { of: Shown }) {
  const lang = useLocale();
  if (typeof of === "string") {
    return (
      <span data-user-content="" dir="auto">
        {of}
      </span>
    );
  }
  return <>{shownText(of, lang)}</>;
}

/** What went wrong, in the language of the page. The browser's own words are only for English. */
export function errorText(error: unknown): string {
  if (error instanceof Error && "key" in error) {
    const { key, values: given, detail } = error as InputError;
    const values = { ...given };
    // The names of parts are words of the page as well.
    for (const name of ["part", "field", "where"]) if (typeof values[name] === "string") values[name] = t(values[name]);
    if (detail) values.detail = `: ${t(detail.key, detail.values)}`;
    return t(key, values);
  }
  return t("This did not work. Check the text and try again.");
}
