"use client";

import { Download, FlipVertical2 } from "lucide-react";
import { useState } from "react";
import { Reading } from "@/components/card/reading";
import { Button } from "@/components/ui/button";
import { Choice, Field } from "@/components/ui/fields";
import { locale, t } from "@/i18n";
import { fileName, save } from "@/kit";
import { cardDrawing, COLUMNS, punch, withoutAccents } from "@/lib/punch";
import { type Family } from "@/lib/tools";
import { useLocale } from "@/use-locale";
import s from "./home.module.css";

const stocks: { value: Family; label: string; color: string }[] = [
  { value: "hash", label: "Salmon", color: "#f6c9bd" },
  { value: "encode", label: "Blue", color: "#bfd9f2" },
  { value: "web", label: "Green", color: "#c9e4c5" },
  { value: "convert", label: "Yellow", color: "#f5df9b" },
  { value: "format", label: "Violet", color: "#d9ccf0" },
  { value: "system", label: "Manila", color: "#e3e0d8" },
];
const shown = { stock: "var(--stock)", ink: "var(--ink)", line: "var(--red-on-stock)", hole: "var(--hole)" };

/** The sentence that stood on many cards. A card has no holes for Russian or Japanese letters: there it stays English. */
function sentence(): string {
  const own = withoutAccents(t("Do not fold, spindle or mutilate"), locale());
  return punch(own).every(({ known }) => known) ? own : "Do not fold, spindle or mutilate";
}

export function Puncher() {
  useLocale();
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? sentence();
  const [stock, setStock] = useState<Family>("hash");
  const [turned, setTurned] = useState(false);
  const unknown = [...new Set(punch(text, COLUMNS).flatMap(({ letter, known }) => (known ? [] : [letter])))];
  const color = stocks.find(({ value }) => value === stock)?.color;
  return (
    <div className={s.puncher} data-family={stock}>
      <div className={s.punchFields}>
        <Field label="Your text" print maxLength={COLUMNS} value={text} onChange={(event) => setTyped(event.target.value)} />
        <Choice label="Card" value={stock} options={stocks} onChange={setStock} />
      </div>
      <div className={s.bigCard} tabIndex={0} role="group" aria-label={t("Your card")}>
        {turned ? (
          <div className={s.bigBack}>
            {text ? <Reading text={text} most={COLUMNS} /> : <p>{t("There is nothing to read yet.")}</p>}
          </div>
        ) : (
          // Letters are escaped where the card is drawn.
          <div data-user-content="" className={s.drawing} dangerouslySetInnerHTML={{ __html: cardDrawing(text, shown) }} />
        )}
      </div>
      <div className={s.punchDo}>
        <p role="status">{unknown.length ? t("The card code has no holes for {letters}. These columns stay empty.", { letters: unknown.join(" ") }) : ""}</p>
        <Button kind="quiet" icon={FlipVertical2} aria-pressed={turned} onClick={() => setTurned(!turned)}>
          {t("Turn over")}
        </Button>
        <Button kind="plain" icon={Download} onClick={() => save(new Blob([cardDrawing(text, { stock: color })], { type: "image/svg+xml" }), fileName(text, "svg", "card"))}>
          {t("Save as SVG")}
        </Button>
      </div>
    </div>
  );
}
