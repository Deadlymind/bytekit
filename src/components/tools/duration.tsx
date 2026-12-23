"use client";

import { useMemo } from "react";
import { useTool } from "@/components/bench/bench";
import s from "@/components/bench/bench.module.css";
import { Facts, Line, Pane, Panes, Remark, Remarks, ResultActions } from "@/components/bench/parts";
import { attempt } from "@/components/bench/use-outcome";
import { errorText } from "@/components/say/said";
import { t } from "@/i18n";
import { durationWords } from "@/lib/bytekit/display";
import { clockDuration, compactDuration, compactReaders, convertDuration, durationDoubt, goDuration, isoDuration, parseDuration } from "@/lib/bytekit/units";
import { useLocale } from "@/use-locale";

export default function Duration() {
  const lang = useLocale();
  const { state, set } = useTool("duration");
  const { result, error } = useMemo(() => attempt(() => (state.input.trim() ? { length: parseDuration(state.input, state.unit), doubt: durationDoubt(state.input) } : null)), [state.input, state.unit]);
  const length = result?.length ?? null;
  const words = length ? durationWords(length, lang) : "";
  const go = length ? goDuration(length) : null;
  const readers = length ? compactReaders(length) : null;
  return (
    <Panes>
      <Line label="Duration" value={state.input} placeholder="1d 2h 30m, 90 minutes, 1:30:00, PT1H30M or a number" error={error ? errorText(error) : null} onChange={(input) => set({ input })}>
        {result?.doubt ? <Remarks notes={[{ level: "warn", says: result.doubt }]} /> : null}
      </Line>
      <Pane wide low label="In words" actions={<ResultActions text={words} />}>
        <div className={s.answer}>
          <output className={s.big} data-user-content="">{words || "–"}</output>
        </div>
      </Pane>
      {length ? (
        <>
          <Pane label="As programs write it">
            <Facts
              long
              facts={[
                { label: "Compact", value: compactDuration(length), hint: readers === "both" ? t("The form systemd, nginx and many config files accept.") : readers && t("systemd accepts this form, nginx only whole numbers.") },
                ...(go ? [{ label: "Go (time.Duration)", value: go, hint: t("Go knows no days and no spaces.") }] : []),
                { label: "Clock", value: clockDuration(length), hint: t("Hours, minutes and seconds.") },
                { label: "ISO 8601", value: isoDuration(length) },
              ]}
            />
          </Pane>
          <Pane label="In a single unit">
            <Facts facts={convertDuration(length, lang).map(({ unit, text, copies }) => ({ label: unit.label, value: text, copies }))} />
            <Remark>{t("Months and years are averages (a year is 365.2425 days), so use them for estimates only.")}</Remark>
          </Pane>
        </>
      ) : null}
    </Panes>
  );
}
