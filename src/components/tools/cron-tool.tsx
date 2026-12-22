"use client";

import { describeSchedule } from "@/lib/bytekit/schedule-display";
import { t, rtl } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useId, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ActionButton, CopyButton, Notice, Panel, Segmented, ValidationMessage } from "@/components/kit/ui";
import { useClientReady, useNow, useToolState } from "@/components/kit/store";
import { CRON_EXAMPLES, CronError, nextRuns, parseCron, usesDayOr } from "@/lib/bytekit/cron";
import { relativeTime } from "@/lib/bytekit/time";

type Zone = "local" | "utc";

const SYNTAX: { symbol: string; meaning: string }[] = [
  { symbol: "*", meaning: "every value" },
  { symbol: "a,b", meaning: "a list of values" },
  { symbol: "a-b", meaning: "a range, both ends included" },
  { symbol: "*/n", meaning: "every n-th value" },
  { symbol: "a-b/n", meaning: "every n-th value within a range" },
  { symbol: "mon, jan", meaning: "day and month names" },
  { symbol: "@daily", meaning: "shortcuts: @hourly @daily @weekly @monthly @yearly" },
];

export default function CronTool() {
  const lang = useLocale();
  const expression = (value: string) => rtl() ? `\u2066${value}\u2069` : value;
  const [input, setInput] = useToolState("input", "");
  const [zone, setZone] = useToolState<Zone>("zone", "local");
  // A coarse clock is enough: run times are shown to the minute or second.
  const now = useNow(10000);
  const ready = useClientReady();
  const id = useId();

  const parsed = useMemo(() => {
    if (input.trim() === "") return { cron: null, error: null as string | null };
    try {
      return { cron: parseCron(input), error: null };
    } catch (error) {
      const message = error instanceof CronError ? error : "This is not a cron expression.";
      return { cron: null, error: message };
    }
  }, [input]);

  const cron = parsed.cron;
  const runs = useMemo(() => (cron && now ? nextRuns(cron, new Date(now), 10, zone === "utc") : []), [cron, now, zone]);
  const schedule = useMemo(() => cron ? describeSchedule(cron, lang) : null, [cron, lang]);
  const localZone = ready ? Intl.DateTimeFormat().resolvedOptions().timeZone : "local time";

  const format = useMemo(
    () =>
      new Intl.DateTimeFormat(lang === "en" ? "en-GB" : lang, {
        weekday: "short",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: cron?.hasSeconds ? "2-digit" : undefined,
        hour12: false,
        timeZone: zone === "utc" ? "UTC" : undefined,
      }),
    [zone, cron?.hasSeconds, lang],
  );

  return (
    <div className="space-y-4">
      <Panel
        title="Cron expression"
        htmlFor={id}
        actions={
          <>
            <CopyButton value={input} label="Copy expression" />
            <ActionButton icon="sample" onClick={() => setInput("0 9 * * 1-5")}>
              Sample
            </ActionButton>
            <ActionButton icon="clear" onClick={() => setInput("")} disabled={input === ""}>
              Clear
            </ActionButton>
          </>
        }
      >
        <Input
          id={id}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="minute hour day-of-month month day-of-week, e.g. */15 * * * *"
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          aria-invalid={!!parsed.error || undefined}
          className="h-11 font-mono text-base md:text-base"
        />
        <div className="mt-3 flex flex-wrap gap-1.5">
          {CRON_EXAMPLES.map((example) => (
            <Button key={example.expression} type="button" variant="outline" size="sm" onClick={() => setInput(example.expression)} title={example.expression}>
              {example.label}
            </Button>
          ))}
        </div>
        {parsed.error ? <Notice tone="error" className="mt-3"><ValidationMessage error={parsed.error} /></Notice> : null}
      </Panel>

      {cron ? (
        <>
          <div className="rounded-xl border border-brand/30 bg-brand-soft px-4 py-3">
            <p translate="no" className="text-lg leading-snug font-medium">{schedule?.summary}</p>
            {cron.expanded !== cron.source.trim() ? (
              <p className="mt-1 font-mono text-xs text-muted-foreground">
                {t("{shortcut} is short for {expression}", { shortcut: expression(cron.source.trim()), expression: expression(cron.expanded) })}
              </p>
            ) : null}
          </div>
          {usesDayOr(cron) ? (
            <Notice tone="warn">
              Both day fields are restricted. Cron runs the job when either field matches.
            </Notice>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Field by field" meta={cron.hasSeconds ? "6 fields, starting with seconds" : "5 fields"}>
              <table className="w-full text-left text-sm">
                <tbody>
                  {schedule?.fields.map((field) => (
                    <tr key={field.label} className="border-b align-top last:border-b-0">
                      <th scope="row" className="w-28 py-2 pr-3 text-xs font-medium text-muted-foreground">
                        {field.label}
                      </th>
                      <td translate="no" dir="ltr" className="w-24 py-2 pr-3 font-mono text-[13px] break-all">{field.source}</td>
                      <td className="py-2">{field.meaning}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>

            <Panel
              title="Next runs"
              meta={zone === "utc" ? "UTC" : localZone}
              actions={<Segmented label="Time zone for the schedule" value={zone} onChange={setZone} options={[{ value: "local", label: "Local" }, { value: "utc", label: "UTC" }]} />}
            >
              {runs.length === 0 ? (
                <p className="text-sm text-muted-foreground">{now ? "No run in the next eight years. Check the day and month: a date such as 30 February never happens." : "Working out the next runs…"}</p>
              ) : (
                <ol className="-my-1 text-sm">
                  {runs.map((run, index) => (
                    <li key={run.getTime()} className="flex items-baseline justify-between gap-3 border-b py-1.5 last:border-b-0">
                      <span className="tabular font-mono text-[13px]">
                        <span className="mr-2 text-muted-foreground">{String(index + 1).padStart(2, "0")}</span>
                        {format.format(run)}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">{relativeTime(run.getTime(), now, lang)}</span>
                    </li>
                  ))}
                </ol>
              )}
              <p className="mt-3 text-xs text-muted-foreground">Cron uses the time zone of the machine it runs on. Servers are often set to UTC.</p>
            </Panel>
          </div>
        </>
      ) : null}

      <Panel title="Syntax">
        <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          {SYNTAX.map((row) => (
            <div key={row.symbol} className="flex gap-3">
              <dt className="w-20 shrink-0 font-mono text-[13px] text-brand">{row.symbol}</dt>
              <dd className="text-muted-foreground">{row.meaning}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">Standard five-field cron (Vixie and POSIX), with an optional leading seconds field. Quartz extras such as L, W and # are not supported.</p>
      </Panel>
    </div>
  );
}
