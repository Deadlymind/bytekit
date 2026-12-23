"use client";

import { useId, useMemo } from "react";
import { useTool } from "@/components/bench/bench";
import { CopyBit, Facts, Pane, Panes, Remark, ResultActions, Trouble } from "@/components/bench/parts";
import { attempt } from "@/components/bench/use-outcome";
import { errorText } from "@/components/say/said";
import { Select } from "@/components/ui/fields";
import { plural, t } from "@/i18n";
import type { States } from "@/lib/bench/states";
import { asciiOf, BIT_WIDTHS, bitLength, bitView, fitWidth, formatInBase, parseInBase, toggleBit } from "@/lib/bytekit/bases";
import { useLocale } from "@/use-locale";
import own from "./tools.module.css";

type Base = States["number-base"]["base"];
const fields: { base: Exclude<Base, "custom">; label: string; placeholder: string; group: number }[] = [
  { base: "10", label: "Decimal", placeholder: "1928", group: 3 },
  { base: "16", label: "Hexadecimal", placeholder: "788", group: 4 },
  { base: "2", label: "Binary", placeholder: "111 1000 1000", group: 4 },
  { base: "8", label: "Octal", placeholder: "3610", group: 3 },
];
const others = Array.from({ length: 35 }, (_, index) => index + 2).filter((base) => ![2, 8, 10, 16].includes(base));
/** Beyond this a grid of holes stops being useful. */
const MOST_BITS = 1024;

function BaseField({ label, value, placeholder, wrong, onChange, children }: { label: string; value: string; placeholder: string; wrong: boolean; onChange: (value: string) => void; children?: React.ReactNode }) {
  useLocale();
  const id = useId();
  return (
    <div className={own.base}>
      <div>
        <label htmlFor={id}>{label}</label>
        {children}
      </div>
      <input id={id} type="text" value={value} dir="ltr" placeholder={placeholder} aria-invalid={wrong || undefined} autoComplete="off" autoCapitalize="off" spellCheck={false} translate="no" onChange={(event) => onChange(event.target.value)} />
      <CopyBit text={value} name={label} />
    </div>
  );
}

export default function NumberBase() {
  const lang = useLocale();
  const { state, set } = useTool("number-base");
  const { base, text, custom, uppercase, grouped, width: wanted } = state;
  const { result: value, error } = useMemo(() => attempt(() => (text.trim() ? parseInBase(text, base === "custom" ? custom : Number(base)) : null)), [text, base, custom]);
  // The field that was typed into last keeps its letters, the others follow it.
  const shown = (one: Base, group: number) => (one === base ? text : value === null ? "" : formatInBase(value, one === "custom" ? custom : Number(one), { uppercase, group: grouped ? group : 0 }));
  const width = value === null ? 8 : wanted === "auto" ? fitWidth(value) : Number(wanted);
  const view = value === null || width > MOST_BITS ? null : bitView(value, width);
  const ascii = value === null ? null : asciiOf(value);
  const written = (byte: string) => (uppercase ? byte.toUpperCase() : byte);
  const decimal = value === null ? "" : value.toString();
  return (
    <Panes>
      <Pane wide low label="Type in any line" actions={<ResultActions text={base === "10" && value !== null ? formatInBase(value, 16, { uppercase }) : decimal} />}>
        <div className={own.bases}>
          {fields.map(({ base: one, label, placeholder, group }) => (
            <BaseField key={one} label={t(label)} value={shown(one, group)} placeholder={placeholder} wrong={one === base && Boolean(error)} onChange={(next) => set({ base: one, text: next }, `text${one}`)} />
          ))}
          <BaseField label={t("Base {base}", { base: custom })} value={shown("custom", 0)} placeholder={t("digits 0–9 then a–z")} wrong={base === "custom" && Boolean(error)} onChange={(next) => set({ base: "custom", text: next }, "textcustom")}>
            <Select hideLabel label="Another base" value={String(custom)} options={others.map((one) => ({ value: String(one), label: t("Base {base}", { base: one }) }))} onChange={(next) => set({ custom: Number(next) })} />
          </BaseField>
        </div>
        {error ? <Trouble>{errorText(error)}</Trouble> : null}
      </Pane>
      {value !== null && !view ? <Remark>{t("This number needs {bits} bits. The bit view covers values up to {max} bits. The conversions above are still exact.", { bits: bitLength(value).toLocaleString(lang), max: MOST_BITS })}</Remark> : null}
      {view && value !== null ? (
        <>
          <Pane
            wide
            low
            label="Its bits"
            meta={plural(view.setBits, "{count} of {width} is punched. Press one to flip it.", "{count} of {width} are punched. Press one to flip it.", { width: view.width })}
            actions={
              <Select
                hideLabel
                label="Width"
                value={wanted}
                options={[{ value: "auto" as const, label: "As wide as needed" }, ...BIT_WIDTHS.map((one) => ({ value: String(one) as typeof wanted, label: t("{count} bits", { count: one }) }))]}
                onChange={(next) => set({ width: next })}
              />
            }
          >
            {view.truncated ? <Remark level="warn">{t("The value needs more than {width} bits, so the high bits are cut off in this view.", { width: view.width })}</Remark> : null}
            <div className={own.bytes8} role="group" dir="ltr" aria-label={t("Bits, most significant first")}>
              {view.bytes.map((byte, at) => (
                <div key={at} className={own.byte}>
                  <div>
                    {view.bits.slice(at * 8, at * 8 + 8).map((bit, index) => {
                      const place = view.width - 1 - (at * 8 + index);
                      return <button key={index} type="button" aria-pressed={bit === 1} aria-label={t("Bit {index}, {value}", { index: place, value: bit })} onClick={() => set({ base: "10", text: toggleBit(value, place, view.width).toString() }, `bit${place}`)} />;
                    })}
                  </div>
                  <p translate="no">
                    <b>{written(byte)}</b> <span>{t("{from} to {to}", { from: view.width - 1 - at * 8, to: view.width - 8 - at * 8 })}</span>
                  </p>
                </div>
              ))}
            </div>
          </Pane>
          <Pane wide label="Read by a machine">
            <Facts
              columns={2}
              facts={[
                { label: t("Unsigned, {width} bits", { width: view.width }), value: view.unsigned.toString() },
                { label: t("Signed, {width} bits", { width: view.width }), value: view.signed.toString(), hint: t("Two’s complement") },
                { label: "Bytes, high one first", value: view.bytes.map(written).join(" "), hint: t("Big-endian, as in networks") },
                { label: "Bytes, low one first", value: [...view.bytes].reverse().map(written).join(" "), hint: t("Little-endian, as in most processors") },
                { label: "Room it needs", value: plural(bitLength(value), "{count} bit", "{count} bits"), words: true, copies: false, hint: value < 0n ? t("Without its sign, which takes one more.") : undefined },
                ...(ascii === null ? [] : [{ label: "As ASCII text", value: ascii }]),
              ]}
            />
          </Pane>
        </>
      ) : null}
    </Panes>
  );
}
