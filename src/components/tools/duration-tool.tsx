"use client";

import { t } from "@/i18n";
import { durationWords } from "@/lib/bytekit/display";
import { useLocale } from "@/use-locale";
import { useId, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { ActionButton, Choice, CopyButton, Notice, Panel, ResultList, ResultRow, Toolbar, ValidationMessage } from "@/components/kit/ui";
import { useSampleInput, useToolState } from "@/components/kit/store";
import { DURATION_UNITS, UnitParseError, clockDuration, compactDuration, convertDuration, isoDuration, parseDuration } from "@/lib/bytekit/units";

const UNIT_OPTIONS = DURATION_UNITS.map((u) => ({ value: u.id, label: u.label }));
const SAMPLES = ["1d 2h 30m", "90 minutes", "PT1H30M", "1:23:45", "86400", "250ms"] as const;

function durationSample(value: (typeof SAMPLES)[number]) {
  return value === "90 minutes" ? t("90 minutes") : value;
}

export default function DurationTool() {
  const lang = useLocale();
  const [input, setInput, loadSample] = useSampleInput("input", durationSample);
  const [unit, setUnit] = useToolState("unit", "s");
  const id = useId();

  const parsed = useMemo(() => {
    if (input.trim() === "") return { ns: null as number | null, error: null as string | null };
    try {
      return { ns: parseDuration(input, unit), error: null };
    } catch (error) {
      return { ns: null, error: error instanceof UnitParseError ? error : "Enter a duration such as 1h 30m." };
    }
  }, [input, unit]);

  const ns = parsed.ns;
  const rows = useMemo(() => (ns === null ? [] : convertDuration(ns)), [ns]);

  return (
    <div className="space-y-4">
      <Panel
        title="Duration"
        htmlFor={id}
        actions={
          <>
            <ActionButton icon="sample" onClick={() => loadSample(SAMPLES[(SAMPLES.findIndex((sample) => durationSample(sample) === input) + 1) % SAMPLES.length])}>
              Sample
            </ActionButton>
            <ActionButton icon="clear" onClick={() => setInput("")} disabled={input === ""}>
              Clear
            </ActionButton>
          </>
        }
      >
        <Toolbar>
          <Input
            id={id}
            value={input}
            onPaste={() => setInput(input)}
            onChange={(e) => setInput(e.target.value)}
            placeholder="1d 2h 30m, 90 minutes, 1:30:00, PT1H30M or a number"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={!!parsed.error || undefined}
            className="max-w-md min-w-52 flex-1 font-mono text-sm md:text-sm"
          />
          <Choice label="Unit for a bare number" value={unit} onChange={setUnit} options={UNIT_OPTIONS} className="min-w-36" />
        </Toolbar>
        {parsed.error ? <Notice tone="error" className="mt-3"><ValidationMessage error={parsed.error} /></Notice> : null}
      </Panel>

      {ns !== null ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <ResultList className="self-start">
            <ResultRow label="In words" value={durationWords(ns, lang)} mono={false} />
            <ResultRow label="Compact" value={compactDuration(ns)} hint="The form Go, systemd and many config files accept." />
            <ResultRow label="Clock" value={clockDuration(ns)} hint="Hours, minutes and seconds." />
            <ResultRow label="ISO 8601" value={isoDuration(ns)} />
          </ResultList>
          <Panel title="In a single unit">
            <dl className="-m-3">
              {rows.map((row) => (
                <div key={row.unit.id} className="flex items-center gap-2 border-b px-3 py-1.5 last:border-b-0">
                  <dt className="w-28 shrink-0 text-xs text-muted-foreground">{row.unit.label}</dt>
                  <dd className="tabular min-w-0 flex-1 truncate text-right font-mono text-[13px]" title={row.text}>
                    {row.text}
                  </dd>
                  <CopyButton value={row.text.replace(/,/g, "")} label={`Copy ${row.unit.label}`} />
                </div>
              ))}
            </dl>
            <p className="mt-5 text-xs text-muted-foreground">Months and years are averages (a year is 365.2425 days), so use them for estimates only.</p>
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
