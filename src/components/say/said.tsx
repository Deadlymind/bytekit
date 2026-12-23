"use client";

import { plural, t } from "@/i18n";
import { durationWords } from "@/lib/bytekit/display";
import { exact, localText } from "@/lib/bytekit/exact";
import type { InputError } from "@/lib/bytekit/input-error";
import type { Say, SayValue } from "@/lib/bytekit/say";
import { numberText, ofSeconds } from "@/lib/bytekit/units";

const put = (value: SayValue, lang: string): string | number => {
  if (typeof value !== "object") return value;
  // Without marks between the groups 1500 and 1.5 look different in every country.
  if ("digits" in value) return localText(exact(value.digits), lang, 20, false);
  return "number" in value ? numberText(value.number, lang) : durationWords(ofSeconds(value.seconds), lang);
};

/** Puts a sentence into the words of the page. */
export function inWords({ text, one, values }: Say, lang: string): string {
  const written = values && Object.fromEntries(Object.entries(values).map(([name, value]) => [name, put(value, lang)]));
  return one && typeof values?.count === "number" ? plural(values.count, one, text, written) : t(text, written);
}

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const two = (value: number) => String(value).padStart(2, "0");

/** English is put together by hand: the page is written before it reaches a browser, and both have to agree on every comma. */
export function dateInWords(time: number, lang: string): string {
  const date = new Date(time);
  if (Number.isNaN(date.getTime())) return "–";
  if (lang !== "en") return `${new Intl.DateTimeFormat(lang, { dateStyle: "long", timeStyle: "medium", timeZone: "UTC" }).format(date)} UTC`;
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()}, ${two(date.getUTCHours())}:${two(date.getUTCMinutes())}:${two(date.getUTCSeconds())} UTC`;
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
