"use client";

import { useMemo } from "react";
import { useTool } from "@/components/bench/bench";
import s from "@/components/bench/bench.module.css";
import { Line, More, Pane, Panes, Remark, ResultActions } from "@/components/bench/parts";
import { attempt } from "@/components/bench/use-outcome";
import { errorText } from "@/components/say/said";
import { useNow, useZone } from "@/components/say/use-now";
import { rtl, t } from "@/i18n";
import { CRON_EXAMPLES, nextRuns, parseCron, usesDayOr } from "@/lib/bytekit/cron";
import { describeSchedule } from "@/lib/bytekit/schedule-display";
import { offsetMinutes, relativeTime } from "@/lib/bytekit/time";
import { datesIn } from "@/lib/dates";
import { useLocale } from "@/use-locale";
import own from "./tools.module.css";

const RUNS = 10;
const syntax: { symbol: string; meaning: string }[] = [
  { symbol: "*", meaning: "every value" },
  { symbol: "a,b", meaning: "a list of values" },
  { symbol: "a-b", meaning: "a range, both ends included" },
  { symbol: "*/n", meaning: "every n-th value" },
  { symbol: "a-b/n", meaning: "every n-th value within a range" },
  { symbol: "mon, jan", meaning: "day and month names" },
  { symbol: "@daily", meaning: "shortcuts: @hourly @daily @weekly @monthly @yearly" },
];
const apart = (expression: string): string => (rtl() ? `\u2066${expression}\u2069` : expression);

export default function Cron() {
  const lang = useLocale();
  const { state, set } = useTool("cron");
  const { input, zone } = state;
  const here = useZone();
  const now = useNow(10_000);
  const { result: cron, error } = useMemo(() => attempt(() => (input.trim() ? parseCron(input) : null)), [input]);
  const schedule = useMemo(() => (cron ? describeSchedule(cron, lang) : null), [cron, lang]);
  const runs = useMemo(() => (cron && now !== null ? nextRuns(cron, new Date(now), RUNS, zone === "utc") : null), [cron, now, zone]);
  const used = zone === "utc" ? "UTC" : here;
  const written = useMemo(
    () => new Intl.DateTimeFormat(datesIn(lang), { weekday: "short", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: cron?.hasSeconds ? "2-digit" : undefined, hourCycle: "h23", timeZone: used }),
    [lang, cron?.hasSeconds, used],
  );
  const last = runs?.at(-1)?.getTime();
  const changes = now !== null && last !== undefined && offsetMinutes(now, used) !== offsetMinutes(last, used);
  return (
    <Panes>
      <Line label="Cron expression" value={input} placeholder="minute hour day month weekday, such as */15 * * * *" error={error ? errorText(error) : null} actions={<ResultActions text={input.trim()} why="Type an expression first" />} onChange={(next) => set({ input: next })}>
        <ul className={own.examples} aria-label={t("Examples")}>
          {CRON_EXAMPLES.map(({ expression, label }) => (
            <li key={expression}>
              <button type="button" aria-pressed={input.trim() === expression} onClick={() => set({ input: expression }, expression)}>
                {t(label)}
              </button>
            </li>
          ))}
        </ul>
      </Line>
      <Pane wide low label="In words">
        <div className={s.answer}>
          <output className={s.said} translate="no">
            {schedule?.summary ?? "–"}
          </output>
          {cron && cron.expanded !== cron.source.trim() ? <p>{t("{shortcut} is short for {expression}", { shortcut: apart(cron.source.trim()), expression: apart(cron.expanded) })}</p> : null}
        </div>
        {cron?.command ? <Remark>{t("The rest of the line is the command, so it is left out here.")}</Remark> : null}
        {cron && !cron.source.startsWith("@") && /[a-z]{4}/i.test(cron.source) ? <Remark level="warn">{t("Most programs know months and days only by their first three letters, such as mon or jan.")}</Remark> : null}
        {cron && usesDayOr(cron) ? <Remark level="warn">{t("Both day fields are restricted. Cron runs the job when either field matches.")}</Remark> : null}
      </Pane>
      {cron && schedule ? (
        <>
          <Pane label="Field by field" meta={cron.hasSeconds ? t("6 fields, starting with seconds") : undefined}>
            <div className={s.scroll}>
              <table className={s.table}>
                <tbody>
                  {schedule.fields.map(({ label, source, meaning }) => (
                    <tr key={label}>
                      <th scope="row">{label}</th>
                      <td className={`print ${own.source}`} translate="no" dir="ltr">
                        {source}
                      </td>
                      <td>{meaning}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <More title="How to write one">
              <dl className={own.syntax}>
                {syntax.map(({ symbol, meaning }) => (
                  <div key={symbol}>
                    <dt className="print" translate="no" dir="ltr">
                      {symbol}
                    </dt>
                    <dd>{t(meaning)}</dd>
                  </div>
                ))}
              </dl>
              <p className={own.note}>{t("Standard five-field cron (Vixie and POSIX), with an optional leading seconds field. Quartz extras such as L, W and # are not supported.")}</p>
            </More>
          </Pane>
          <Pane label="Next runs" meta={used.replaceAll("_", " ")}>
            {runs?.length === 0 ? (
              <Remark level="bad">{t("No run in the next eight years. Check the day and month: a date such as 30 February never happens.")}</Remark>
            ) : (
              <ol className={own.runs}>
                {Array.from({ length: runs?.length ?? RUNS }, (_, index) => (
                  <li key={index}>
                    <time dateTime={runs?.[index].toISOString()}>{runs ? written.format(runs[index]) : "–"}</time>
                    <small>{runs && now !== null ? relativeTime(runs[index].getTime(), now, lang) : "\u00a0"}</small>
                  </li>
                ))}
              </ol>
            )}
            {changes ? <Remark level="warn">{t("The clocks change within these runs. On that day a run can be left out or come an hour off, depending on the program.")}</Remark> : null}
            <Remark>{t("Cron uses the time zone of the machine it runs on. Servers are often set to UTC.")}</Remark>
          </Pane>
        </>
      ) : null}
    </Panes>
  );
}
