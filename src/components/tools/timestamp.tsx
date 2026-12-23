"use client";

import { Clock } from "lucide-react";
import { useMemo, useState } from "react";
import { useTool } from "@/components/bench/bench";
import s from "@/components/bench/bench.module.css";
import { Facts, Line, Pane, Panes, Remark, Remarks, ResultActions } from "@/components/bench/parts";
import { attempt } from "@/components/bench/use-outcome";
import { errorText } from "@/components/say/said";
import { useNow, useZone } from "@/components/say/use-now";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/fields";
import { t } from "@/i18n";
import { calendarFacts, exactOffset, httpDate, humanInZone, isoInZone, offsetSeconds, parseTime, parseWallTime, relativeTime, TIME_UNIT_LABELS, type TimeUnit, toUnit, wallTime, wallTimeToInput, zonedTimeToUtc } from "@/lib/bytekit/time";
import { isValidTimeZone } from "@/lib/bytekit/lists";
import { datesIn } from "@/lib/dates";
import { useLocale } from "@/use-locale";
import own from "./tools.module.css";

const HOUR = 3_600_000;

/** A clock reading that does not exist or comes twice, because the clocks are changed that night. */
function clockChange(picked: string, time: number, zone: string): "skipped" | "twice" | null {
  const shows = (at: number) => wallTimeToInput(wallTime(at, zone));
  const wanted = picked.length === 16 ? `${picked}:00` : picked;
  if (shows(time) !== wanted) return "skipped";
  return [time + HOUR, time + HOUR / 2, time - HOUR, time - HOUR / 2].some((at) => shows(at) === wanted) ? "twice" : null;
}

export default function Timestamp() {
  const lang = useLocale();
  const { state, set } = useTool("timestamp");
  const { input, unit, assumeUtc } = state;
  const now = useNow();
  const here = useZone();
  const zone = state.zone === "local" || !isValidTimeZone(state.zone) ? here : state.zone;
  const { result: time, error } = useMemo(() => attempt(() => (input.trim() ? parseTime(input, unit, assumeUtc) : null)), [input, unit, assumeUtc]);
  const [picked, setPicked] = useState<{ text: string; change: "skipped" | "twice" } | null>(null);
  const ms = time?.ms ?? null;
  const names = datesIn(lang);
  const written: TimeUnit = unit === "auto" ? (time?.unit ?? "s") : unit;
  const finer = time?.finer ?? "";
  // Counted in so small a unit when the input was, or has digits that no other line shows.
  const small = written === "us" || written === "ns" ? written : finer.length > 3 ? "ns" : finer ? "us" : null;
  const facts = ms === null ? null : calendarFacts(ms, zone);
  const relative = ms === null || now === null ? "" : relativeTime(ms, now, lang);
  const main = ms === null ? "" : humanInZone(ms, zone, names);
  const spelled = zone.replaceAll("_", " ");
  return (
    <Panes>
      <Line
        label="Timestamp or date"
        value={input}
        placeholder="1234567890 or 2009-02-13T23:31:30Z"
        error={error ? errorText(error) : null}
        actions={
          <Button kind="quiet" icon={Clock} disabled={now === null} onClick={() => set({ input: toUnit(now ?? 0, unit === "auto" ? "s" : unit) }, "now")}>
            {t("Use the current time")}
          </Button>
        }
        onChange={(next) => set({ input: next })}
      >
        {time?.kind === "unix" && time.guessed && time.unit ? <Remark>{t("Read as {unit}, judging by the number of digits. Pick a unit above if that is wrong.", { unit: t(TIME_UNIT_LABELS[time.unit]) })}</Remark> : null}
        {time?.note ? <Remarks notes={[time.note]} /> : null}
      </Line>
      <Pane wide low label={t("In {zone}", { zone: spelled })} actions={<ResultActions text={ms === null ? "" : isoInZone(ms, zone, true, finer)} />}>
        <div className={s.answer}>
          <output className={s.big}>{main || "–"}</output>
          <p>{relative || "\u00a0"}</p>
        </div>
      </Pane>
      {ms !== null && facts ? (
        <Pane label="Written in other ways">
          <Facts
            long
            facts={[
              { label: "Unix seconds", value: toUnit(ms, "s") },
              { label: "Unix milliseconds", value: toUnit(ms, "ms") },
              ...(small ? [{ label: small === "us" ? "Unix microseconds" : "Unix nanoseconds", value: toUnit(ms, small, finer) }] : []),
              { label: "ISO 8601 (UTC)", value: isoInZone(ms, "UTC", true, finer) },
              { label: "ISO 8601 with the offset", value: isoInZone(ms, zone, true, finer), hint: offsetSeconds(ms, zone) % 60 ? t("The clocks there were at UTC{offset}. ISO 8601 has no room for the seconds, so it is written with whole minutes.", { offset: exactOffset(ms, zone) }) : t("UTC{offset} at that moment", { offset: exactOffset(ms, zone) }) },
              { label: "In UTC", value: humanInZone(ms, "UTC", names), words: true },
              { label: "HTTP date (RFC 9110)", value: httpDate(ms) },
              {
                label: "Calendar",
                value: t("{weekday}, day {day} of the year, ISO week {week}, Q{quarter}", { weekday: new Intl.DateTimeFormat(names, { timeZone: zone, weekday: "long" }).format(ms), day: facts.dayOfYear, week: `${facts.isoWeekYear}-W${String(facts.isoWeek).padStart(2, "0")}`, quarter: facts.quarter }),
                words: true,
                hint: facts.leapYear ? t("A leap year.") : t("Not a leap year."),
              },
            ]}
          />
        </Pane>
      ) : null}
      <Pane label="Set the clock" low>
        <div className={own.sheet}>
          <Field
            print
            label={t("Date and time in {zone}", { zone: spelled })}
            type="datetime-local"
            step={1}
            value={ms === null ? "" : wallTimeToInput(wallTime(ms, zone))}
            onChange={(event) => {
              const wall = parseWallTime(event.target.value);
              if (!wall) return;
              const at = zonedTimeToUtc(wall, zone);
              const change = clockChange(event.target.value, at, zone);
              setPicked(change ? { text: toUnit(at, written), change } : null);
              set({ input: toUnit(at, written) }, "picked");
            }}
          />
        </div>
        {picked?.text === input ? (
          <Remark level="warn">{picked.change === "skipped" ? t("The clocks were put forward that day, so this time never came. You see the one that took its place.") : t("The clocks were put back that day, so this time came twice. You see the first one.")}</Remark>
        ) : null}
        <Facts
          long
          facts={[
            { label: "Now, in Unix seconds", value: now === null ? "" : String(Math.floor(now / 1000)) },
            { label: "Now, in Unix milliseconds", value: now === null ? "" : String(now) },
            { label: "Now, in UTC", value: now === null ? "" : isoInZone(now, "UTC", false) },
            { label: "Now, with the offset", value: now === null ? "" : isoInZone(now, zone, false) },
          ]}
        />
      </Pane>
    </Panes>
  );
}
