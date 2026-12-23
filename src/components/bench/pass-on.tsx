"use client";

import { CornerUpRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { inWords, Said } from "@/components/say/said";
import { Menu } from "@/components/ui/menu";
import { t } from "@/i18n";
import { handOver, type Passed } from "@/lib/bench/handover";
import { type AnyState, INPUT } from "@/lib/bench/states";
import { isStep, STEP_SLUGS, type StepSlug, waysOf } from "@/lib/bench/steps";
import { recognise } from "@/lib/recognise";
import { getTool, type Slug, toolHref } from "@/lib/tools";
import { useLocale } from "@/use-locale";
import s from "./bench.module.css";

/** Below this a guess is only "takes any text", and such tools stand in the list anyway. */
const CLEAR = 50;
/** Longer texts would keep the sheet waiting while they are looked at. */
const LONGEST = 100_000;

/** Tools for a text: the ones that fit it, and then all that turn a text into another one. */
export function Ways({ text, here, onlySteps, onChoose }: { text: string; here?: Slug; onlySteps?: boolean; onChoose: (slug: Slug, state: AnyState) => void }) {
  const lang = useLocale();
  const [now] = useState(() => Date.now());
  const fitting = useMemo(
    () => (!text || text.length > LONGEST ? [] : recognise(text, { now }).filter(({ sure, slug }) => sure >= CLEAR && slug !== here && (!onlySteps || isStep(slug)))),
    [text, here, now, onlySteps],
  );
  return (
    <div className={s.ways}>
      {fitting.length ? (
        <>
          <p>{t("Fits this result")}</p>
          {fitting.map(({ slug, state, why }) => (
            <button key={slug} type="button" className={s.fitting} data-family={getTool(slug).family} onClick={() => onChoose(slug, state)}>
              <b>{t(getTool(slug).name)}</b>
              <span>
                <Said of={why} />
              </span>
            </button>
          ))}
        </>
      ) : null}
      <p>{t("Takes any text")}</p>
      <ul>
        {STEP_SLUGS.map((slug: StepSlug) => (
          <li key={slug}>
            <b>{t(getTool(slug).name)}</b>
            <span>
              {waysOf(slug).map(({ does, state }) => (
                <button key={does.text} type="button" onClick={() => onChoose(slug, { ...state, [INPUT[slug]]: text })}>
                  {inWords(does, lang)}
                </button>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type From = { here?: Slug; /** The steps the text has gone through until now. */ passed: Passed[] };

/** Hands a result to another tool. The tools that fit come first. */
export function PassOn({ text, why, here, passed }: { text: string; why: string } & From) {
  useLocale();
  const router = useRouter();
  return (
    <Menu kind="quiet" icon={CornerUpRight} caret={false} label={t("Pass on")} disabled={!text} title={text ? t("Open this result in another tool") : why} panelClass={s.passOn}>
      {(close) => (
        <Ways
          text={text}
          here={here}
          onChoose={(slug, state) => {
            close();
            handOver(slug, state, passed);
            router.push(toolHref(slug));
          }}
        />
      )}
    </Menu>
  );
}
