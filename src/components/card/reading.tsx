"use client";

import { t } from "@/i18n";
import { punch, spell } from "@/lib/punch";
import { useLocale } from "@/use-locale";
import s from "./card.module.css";

/** The back of a card: every letter with the rows that are punched for it. */
export function Reading({ text, most = 24 }: { text: string; most?: number }) {
  useLocale();
  return (
    // From left to right like the holes on the face, in every language.
    <ol className={s.reading} dir="ltr" aria-label={t("The holes for each letter")}>
      {punch(text, most).map(({ letter, rows }, index) => (
        // The same letter may come twice.
        <li key={`${index}${letter}`} translate="no">
          <b>{letter === " " ? "␣" : letter}</b>
          <span>{rows.length ? spell(rows).replaceAll(", ", " ") : "–"}</span>
        </li>
      ))}
    </ol>
  );
}
