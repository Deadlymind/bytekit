"use client";

import { dateInWords, errorText, inWords } from "@/components/say/said";
import { parseCron } from "@/lib/bytekit/cron";
import { durationWords } from "@/lib/bytekit/display";
import { describeSchedule } from "@/lib/bytekit/schedule-display";
import { humanSize, numberText, ofSeconds } from "@/lib/bytekit/units";
import type { Shown } from "@/lib/recognise";
import { useLocale } from "@/use-locale";

/** What a card answers, as one text. */
export function shownText(shown: Shown, lang: string): string {
  if (typeof shown === "string") return shown;
  if ("error" in shown) return errorText(shown.error);
  if ("time" in shown) return dateInWords(shown.time, lang);
  if ("seconds" in shown) return durationWords(ofSeconds(shown.seconds), lang);
  if ("number" in shown) return numberText(shown.number, lang);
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
