"use client";

import { useMemo } from "react";
import { useTool } from "@/components/bench/bench";
import s from "@/components/bench/bench.module.css";
import { type Fact, Facts, Line, Pane, Panes, Remark, Remarks, ResultActions } from "@/components/bench/parts";
import { attempt } from "@/components/bench/use-outcome";
import { errorText } from "@/components/say/said";
import { t } from "@/i18n";
import { durationWords } from "@/lib/bytekit/display";
import { localText, plain } from "@/lib/bytekit/exact";
import { convertSize, humanSize, inBytes, ofSeconds, parseSize } from "@/lib/bytekit/units";
import type { SizeUnit } from "@/lib/bytekit/lists";
import { useLocale } from "@/use-locale";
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
  return durationWords(ofSeconds(seconds >= 60 ? seconds.toFixed() : seconds >= 1 ? seconds.toFixed(1) : seconds.toPrecision(3)), lang);
}

export default function DataSize() {
  const lang = useLocale();
  const { state, set } = useTool("data-size");
  const { result: size, error } = useMemo(() => attempt(() => (state.input.trim() ? parseSize(state.input, state.unit) : null)), [state.input, state.unit]);
  const rows = useMemo(() => (size ? convertSize(size.exact, lang) : []), [size, lang]);
  const [decimal, binary] = size ? [humanSize(size.bits, "si", lang), humanSize(size.bits, "iec", lang)] : ["", ""];
  const bytes = size ? plain(inBytes(size.exact)) : "";
  const exact = size ? { label: "Exact bytes", value: localText(inBytes(size.exact), lang, 3), copies: bytes, hint: bytes.includes(".") ? t("A part of a byte is left over. Real files have whole ones.") : undefined } : null;
  return (
    <Panes>
      <Line label="Size" value={state.input} placeholder="1.5 GiB, 512MB, 100 Mbit or just a number" error={error ? errorText(error) : null} actions={<ResultActions text={bytes} />} onChange={(input) => set({ input })}>
        {size ? <Remarks notes={size.doubts.map((says) => ({ level: "warn", says }))} /> : null}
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
              <Facts facts={[...(index === 0 ? [exact] : []), ...rows.filter(({ unit }) => systems.includes(unit.system)).map(({ unit, text, copies }): Fact => ({ label: unit.label, value: `${text} ${unit.id}`, copies }))]} />
              <Remark>{t(note)}</Remark>
            </Pane>
          ))}
          <Pane label="Time to send it" meta={t("at a steady speed, with nothing else on the line")}>
            <Facts facts={speeds.map(({ label, bits }) => ({ label, value: wait(size.bits, bits, lang), words: "written", copies: false }))} />
          </Pane>
        </>
      ) : null}
    </Panes>
  );
}
