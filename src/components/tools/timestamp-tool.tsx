"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useId, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionButton, Choice, CopyButton, Notice, OptionSwitch, Panel, ResultList, ResultRow, Toolbar, ValidationMessage } from "@/components/kit/ui";
import { useClientReady, useNow, useToolState } from "@/components/kit/store";
import {
  COMMON_TIME_ZONES,
  TIME_UNIT_LABELS,
  TimeParseError,
  calendarFacts,
  formatOffset,
  httpDate,
  humanInZone,
  isoInZone,
  offsetMinutes,
  parseTime,
  parseWallTime,
  relativeTime,
  toUnit,
  wallTime,
  wallTimeToInput,
  zonedTimeToUtc,
  type TimeUnit,
} from "@/lib/bytekit/time";

type UnitChoice = TimeUnit | "auto";

const UNIT_OPTIONS: { value: UnitChoice; label: string }[] = [
  { value: "auto", label: "Detect unit" },
  { value: "s", label: "Seconds" },
  { value: "ms", label: "Milliseconds" },
  { value: "us", label: "Microseconds" },
  { value: "ns", label: "Nanoseconds" },
];

function NowCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="tabular truncate font-mono text-sm">{value || "…"}</div>
      </div>
      <CopyButton value={value} label={`Copy ${label}`} />
    </div>
  );
}

export default function TimestampTool() {
  const lang = useLocale();
  const [input, setInput] = useToolState("input", "");
  const [unit, setUnit] = useToolState<UnitChoice>("unit", "auto");
  const [zoneChoice, setZoneChoice] = useToolState("zone", "local");
  const [assumeUtc, setAssumeUtc] = useToolState("assumeUtc", false);
  const now = useNow(1000);
  const ready = useClientReady();
  const inputId = useId();
  const pickerId = useId();

  const localZone = ready ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC";
  const zone = zoneChoice === "local" ? localZone : zoneChoice;
  const zoneOptions = [
    { value: "local", label: t("Your time zone ({zone})", { zone: localZone }) },
    ...COMMON_TIME_ZONES.map((z) => ({ value: z, label: z.replace(/_/g, " ") })),
  ];

  const parsed = useMemo(() => {
    if (input.trim() === "") return { time: null, error: null as string | null };
    try {
      return { time: parseTime(input, unit, assumeUtc), error: null };
    } catch (error) {
      return { time: null, error: error instanceof TimeParseError ? error : "This is not a timestamp or a date." };
    }
  }, [input, unit, assumeUtc]);

  const time = parsed.time;
  const ms = time?.ms ?? null;
  const facts = ms !== null ? calendarFacts(ms, zone) : null;
  const offset = ms !== null ? offsetMinutes(ms, zone) : 0;
  const outUnit: TimeUnit = unit === "auto" ? (time?.unit ?? "s") : unit;

  const setFromMs = (value: number) => setInput(toUnit(value, time?.kind === "unix" && time.unit ? time.unit : unit === "auto" ? "s" : unit));

  return (
    <div className="space-y-4">
      <Panel
        title="Now"
        meta="updates every second"
        actions={
          <Button type="button" variant="ghost" size="sm" disabled={!now} onClick={() => setInput(toUnit(now, unit === "auto" ? "s" : unit))}>
            Use the current time
          </Button>
        }
      >
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <NowCell label="Unix seconds" value={now ? String(Math.floor(now / 1000)) : ""} />
          <NowCell label="Unix milliseconds" value={now ? String(Math.floor(now / 1000) * 1000) : ""} />
          <NowCell label="ISO 8601 (UTC)" value={now ? isoInZone(now, "UTC", false) : ""} />
          <NowCell label={`ISO 8601 (${zone})`} value={now ? isoInZone(now, zone, false) : ""} />
        </div>
      </Panel>

      <Panel
        title="Timestamp or date"
        htmlFor={inputId}
        actions={
          <>
            <ActionButton icon="sample" onClick={() => setInput("1700000000")}>
              Sample
            </ActionButton>
            <ActionButton icon="clear" onClick={() => setInput("")} disabled={input === ""}>
              Clear
            </ActionButton>
          </>
        }
      >
        <Input
          id={inputId}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="1700000000, 1700000000000, 2023-11-14T22:13:20Z, 2023-11-14 22:13…"
          spellCheck={false}
          autoComplete="off"
          aria-invalid={!!parsed.error || undefined}
          className="font-mono text-sm md:text-sm"
        />
        <Toolbar className="mt-3">
          <Choice label="Numbers are" value={unit} onChange={setUnit} options={UNIT_OPTIONS} />
          <Choice label="Show in" value={zoneChoice} onChange={setZoneChoice} options={zoneOptions} className="min-w-56" />
          <OptionSwitch label="Read dates without a zone as UTC" checked={assumeUtc} onChange={setAssumeUtc} />
        </Toolbar>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Label htmlFor={pickerId} className="text-sm font-normal text-muted-foreground">
            {t("Or pick a date and time in {zone}", { zone })}
          </Label>
          <input
            id={pickerId}
            type="datetime-local"
            step={1}
            value={ms !== null ? wallTimeToInput(wallTime(ms, zone)) : ""}
            onChange={(e) => {
              const wall = parseWallTime(e.target.value);
              if (wall) setFromMs(zonedTimeToUtc(wall, zone));
            }}
            className="h-8 rounded-md border bg-background px-2 font-mono text-[13px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:[color-scheme:dark]"
          />
        </div>
        {parsed.error ? <Notice tone="error" className="mt-3"><ValidationMessage error={parsed.error} /></Notice> : null}
        {time?.kind === "unix" && time.guessed && time.unit ? (
          <p className="mt-3 text-xs text-muted-foreground">
            {t("Read as {unit}, judging by the number of digits. Pick a unit above if that is wrong.", { unit: t(TIME_UNIT_LABELS[time.unit]) })}
          </p>
        ) : null}
      </Panel>

      {ms !== null && facts ? (
        <ResultList>
          <ResultRow label="Relative" value={now ? relativeTime(ms, now, lang) : ""} mono={false} />
          <ResultRow label="Unix seconds" value={toUnit(ms, "s")} />
          <ResultRow label="Unix milliseconds" value={toUnit(ms, "ms")} />
          {outUnit === "us" || outUnit === "ns" ? <ResultRow label={`Unix ${t(TIME_UNIT_LABELS[outUnit])}`} value={time?.exact !== undefined ? time.exact.toString() : toUnit(ms, outUnit)} /> : null}
          <ResultRow label="ISO 8601 (UTC)" value={isoInZone(ms, "UTC")} />
          <ResultRow label={`ISO 8601 (${zone})`} value={isoInZone(ms, zone)} hint={t("UTC{offset} at that moment", { offset: formatOffset(offset) })} />
          <ResultRow label={t("In {zone}", { zone })} value={humanInZone(ms, zone, lang === "en" ? "en-GB" : lang)} mono={false} />
          <ResultRow label="In UTC" value={humanInZone(ms, "UTC", lang === "en" ? "en-GB" : lang)} mono={false} />
          <ResultRow label="HTTP date (RFC 9110)" value={httpDate(ms)} />
          <ResultRow
            label="Calendar"
            value={t("{weekday}, day {day} of the year, ISO week {week}, Q{quarter}", { weekday: new Intl.DateTimeFormat(lang, { timeZone: zone, weekday: "long" }).format(ms), day: facts.dayOfYear, week: `${facts.isoWeekYear}-W${String(facts.isoWeek).padStart(2, "0")}`, quarter: facts.quarter })}
            mono={false}
            hint={facts.leapYear ? "A leap year." : "Not a leap year."}
          />
        </ResultList>
      ) : null}
    </div>
  );
}
