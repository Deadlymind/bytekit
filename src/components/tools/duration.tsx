"use client";

import { useMemo } from "react";
import { useTool } from "@/components/bench/bench";
import s from "@/components/bench/bench.module.css";
import { Facts, Line, Pane, Panes, Remark, ResultActions } from "@/components/bench/parts";
import { attempt } from "@/components/bench/use-outcome";
import { errorText } from "@/components/say/said";
import { t } from "@/i18n";
import { durationWords } from "@/lib/bytekit/display";
import { clockDuration, compactDuration, convertDuration, durationDoubt, formatNumber, isoDuration, parseDuration } from "@/lib/bytekit/units";
import { useLocale } from "@/use-locale";
import { Doubt } from "./doubt";

export default function Duration() {
  const lang = useLocale();
  const { state, set } = useTool("duration");
  const { result, error } = useMemo(() => attempt(() => (state.input.trim() ? { ns: parseDuration(state.input, state.unit), doubt: durationDoubt(state.input) } : null)), [state.input, state.unit]);
  const ns = result?.ns ?? null;
  const rows = useMemo(() => (ns === null ? [] : convertDuration(ns)), [ns]);
  return (
    <Panes>
      <Line label="Duration" value={state.input} placeholder="1d 2h 30m, 90 minutes, 1:30:00, PT1H30M or a number" error={error ? errorText(error) : null} onChange={(input) => set({ input })}>
        <Doubt of={result?.doubt ?? null} />
      </Line>
      <Pane wide low label="In words" actions={<ResultActions text={ns === null ? "" : durationWords(ns, lang)} />}>
        <div className={s.answer}>
          <output className={s.big}>{ns === null ? "–" : durationWords(ns, lang)}</output>
        </div>
      </Pane>
      {ns === null ? null : (
        <>
          <Pane label="As programs write it">
            <Facts
              long
              facts={[
                { label: "Compact", value: compactDuration(ns), hint: t("The form Go, systemd and many config files accept.") },
                { label: "Clock", value: clockDuration(ns), hint: t("Hours, minutes and seconds.") },
                { label: "ISO 8601", value: isoDuration(ns) },
              ]}
            />
          </Pane>
          <Pane label="In a single unit">
            <Facts facts={rows.map(({ unit, value, text }) => ({ label: unit.label, value: formatNumber(value, 6, lang), copies: text.replace(/,/g, "") }))} />
            <Remark>{t("Months and years are averages (a year is 365.2425 days), so use them for estimates only.")}</Remark>
          </Pane>
        </>
      )}
    </Panes>
  );
}
