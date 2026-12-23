"use client";

import { useMemo } from "react";
import { useTool } from "@/components/bench/bench";
import s from "@/components/bench/bench.module.css";
import { type Fact, Facts, Line, Pane, Panes, Remark, ResultActions } from "@/components/bench/parts";
import { attempt } from "@/components/bench/use-outcome";
import { errorText } from "@/components/say/said";
import { t } from "@/i18n";
import { durationWords } from "@/lib/bytekit/display";
import { convertSize, formatNumber, humanSize, parseSize } from "@/lib/bytekit/units";
import type { SizeUnit } from "@/lib/bytekit/lists";
import { useLocale } from "@/use-locale";
import { Doubt } from "./doubt";
import own from "./tools.module.css";

const groups: { title: string; note: string; systems: SizeUnit["system"][] }[] = [
  { title: "Decimal bytes (SI)", note: "Powers of 1000. Used by drive makers, macOS and network tools.", systems: ["base", "si"] },
  { title: "Binary bytes (IEC)", note: "Powers of 1024. What Windows calls KB, MB and GB, and what RAM is sold in.", systems: ["iec"] },
  { title: "Bits", note: "Network speeds are quoted in bits per second.", systems: ["si-bit", "iec-bit"] },
];
const speeds = [
  { label: "10 Mbit/s", bits: 10e6 },
  { label: "50 Mbit/s", bits: 50e6 },
  { label: "100 Mbit/s", bits: 100e6 },
  { label: "1 Gbit/s", bits: 1e9 },
];

/** Seconds are enough here: nobody waits for the last nanosecond of a download. */
function wait(bits: number, speed: number, lang: string): string {
  const seconds = bits / speed;
  const step = seconds >= 60 ? 1 : seconds >= 1 ? 0.1 : 0.001;
  return durationWords(Math.round(Math.round(seconds / step) * step * 1e9), lang);
}

export default function DataSize() {
  const lang = useLocale();
  const { state, set } = useTool("data-size");
  const { result: size, error } = useMemo(() => attempt(() => (state.input.trim() ? parseSize(state.input, state.unit) : null)), [state.input, state.unit]);
  const rows = useMemo(() => (size ? convertSize(size.bits) : []), [size]);
  const [decimal, binary] = size ? [humanSize(size.bits, "si", lang), humanSize(size.bits, "iec", lang)] : ["", ""];
  const bytes = size ? size.bits / 8 : 0;
  const exact = size ? { label: "Exact bytes", value: bytes.toLocaleString(lang, { maximumFractionDigits: 3 }), copies: String(bytes), hint: Number.isInteger(bytes) ? undefined : t("A part of a byte is left over. Real files have whole ones.") } : null;
  return (
    <Panes>
      <Line label="Size" value={state.input} placeholder="1.5 GiB, 512MB, 100 Mbit or just a number" error={error ? errorText(error) : null} actions={<ResultActions text={size ? String(bytes) : ""} />} onChange={(input) => set({ input })}>
        <Doubt of={size?.doubt ?? null} />
      </Line>
      <Pane wide low label="How large it is">
        <div className={own.twice}>
          <p>
            <output className={s.big} data-value="">
              {decimal || "–"}
            </output>
            <span>{t("in steps of 1000, as drive makers and macOS count")}</span>
          </p>
          <p>
            <output className={s.big} data-value="">
              {binary || "–"}
            </output>
            <span>{t("in steps of 1024, as Windows and memory makers count")}</span>
          </p>
        </div>
      </Pane>
      {size && exact ? (
        <>
          {groups.map(({ title, note, systems }, index) => (
            <Pane key={title} label={title}>
              <Facts facts={[...(index === 0 ? [exact] : []), ...rows.filter(({ unit }) => systems.includes(unit.system)).map(({ unit, value, text }): Fact => ({ label: unit.label, value: `${formatNumber(value, 6, lang)} ${unit.id}`, copies: text.replace(/,/g, "") }))]} />
              <Remark>{t(note)}</Remark>
            </Pane>
          ))}
          <Pane label="Time to send it" meta={t("at a steady speed, with nothing else on the line")}>
            <Facts facts={speeds.map(({ label, bits }) => ({ label, value: wait(size.bits, bits, lang), words: true, copies: false }))} />
          </Pane>
        </>
      ) : null}
    </Panes>
  );
}
