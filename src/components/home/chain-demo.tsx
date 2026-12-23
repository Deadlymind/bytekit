"use client";

import { ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDeferredValue, useId, useState } from "react";
import { errorText, inWords } from "@/components/say/said";
import { useRuns } from "@/components/chains/use-runs";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { handChain } from "@/lib/bench/handover";
import { type ChainStep, doesStep } from "@/lib/bench/steps";
import { settle } from "@/lib/bench/states";
import { getTool } from "@/lib/tools";
import { useLocale } from "@/use-locale";
import s from "./home.module.css";

const steps: ChainStep[] = [
  { slug: "url-encode", settings: { mode: "decode" } },
  { slug: "base64", settings: { mode: "decode" } },
  { slug: "json", settings: { indent: "2" } },
];
const sample = "eyJkZWNrIjoiRHJhd2VyIG5pbmUiLCJjYXJkcyI6WzI5LDgwXSwic29ydGVkIjp0cnVlfQ%3D%3D";

/** A value from a web address, unpacked in three steps. Every step works while somebody types. */
export function ChainDemo() {
  const lang = useLocale();
  const id = useId();
  const router = useRouter();
  const [text, setText] = useState(sample);
  const runs = useRuns(useDeferredValue(text), steps);
  return (
    <div className={s.chain}>
      <div className={s.link} data-first="">
        <label htmlFor={id}>{t("A value from a web address")}</label>
        <textarea id={id} value={text} dir="ltr" rows={5} spellCheck={false} autoComplete="off" autoCapitalize="off" translate="no" onChange={(event) => setText(event.target.value)} />
      </div>
      {steps.map((step, index) => {
        const tool = getTool(step.slug);
        const run = runs[index];
        return (
          <section key={step.slug} className={s.link} data-family={tool.family} aria-label={t(tool.name)}>
            <ChevronRight size={22} strokeWidth={2.5} className={s.next} aria-hidden="true" />
            <h3>
              {t(tool.name)}
              <span>{inWords(doesStep(step.slug, settle(step.slug, step.settings)), lang)}</span>
            </h3>
            {run.state === "done" ? (
              <pre data-user-content="" dir="auto">
                {run.result.text}
              </pre>
            ) : (
              <p>{run.state === "failed" ? errorText(run.error) : t("Waits for the step before it.")}</p>
            )}
          </section>
        );
      })}
      <p className={s.chainDo}>
        <Button
          kind="plain"
          onClick={() => {
            handChain({ steps, input: text });
            router.push("/chains/");
          }}
        >
          {t("Open this chain")}
        </Button>
      </p>
    </div>
  );
}
