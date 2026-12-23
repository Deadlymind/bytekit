"use client";

import { Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { useWhenDone } from "@/components/bench/use-outcome";
import { Holes } from "@/components/card/holes";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { copy } from "@/kit";
import type { Guess, Row, Shown } from "@/lib/recognise";
import { getTool } from "@/lib/tools";
import { useLocale } from "@/use-locale";
import s from "./home.module.css";
import { Said, shownText } from "./shown";

/** A card that came up for a text, with the answer already printed on it. */
export function Answer({ guess, best, pending, onOpen }: { guess: Guess; best: boolean; /** The text has changed since. */ pending: boolean; onOpen: () => void }) {
  const lang = useLocale();
  const tool = getTool(guess.slug);
  const [late, setLate] = useState<{ of: Guess; main: Shown; rows?: Row[] } | null>(null);
  useEffect(() => {
    let wanted = true;
    guess.later?.().then(
      (found) => {
        if (wanted) setLate({ of: guess, ...found });
      },
      () => undefined,
    );
    return () => {
      wanted = false;
    };
  }, [guess]);
  const { main, rows = [] } = late?.of === guess ? late : guess;
  const text = shownText(main, lang);
  const take = useWhenDone(pending, () => void copy(text, t("Copied.")));
  const size = text.length <= 26 ? "large" : text.length <= 70 ? "middle" : "small";
  return (
    <article className={s.answer} data-family={tool.family} data-best={best || undefined}>
      <header>
        <h2>{t(tool.name)}</h2>
        <p className={s.why}>
          <Said of={guess.why} />
        </p>
        <Holes text={tool.punch} columns={13} className={s.name} />
      </header>
      <p className={s.main} data-size={size} data-plain={typeof main === "string" || undefined} translate={typeof main === "string" ? "no" : undefined}>
        {guess.swatch ? <i className={s.swatch} style={{ background: guess.swatch }} /> : null}
        <span>
          <Said of={main} />
        </span>
      </p>
      {rows.length ? (
        <dl className={s.rows}>
          {rows.slice(0, best ? 4 : 2).map(({ label, value }) => (
            <div key={label}>
              <dt>{t(label)}</dt>
              <dd>
                <Said of={value} />
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      <p className={s.do}>
        <Button kind={best ? "main" : "plain"} onClick={onOpen}>
          {t("Open {tool}", { tool: t(tool.name) })}
        </Button>
        <Button kind="quiet" icon={Copy} bare onClick={() => take()}>
          {t("Copy the answer")}
        </Button>
      </p>
    </article>
  );
}
