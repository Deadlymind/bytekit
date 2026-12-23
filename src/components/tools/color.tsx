"use client";

import { ArrowUpDown } from "lucide-react";
import { type CSSProperties, useId, useMemo, useState } from "react";
import { useTool } from "@/components/bench/bench";
import { CopyBit, Facts, Pane, Panes, Remark, ResultActions, Trouble } from "@/components/bench/parts";
import { attempt } from "@/components/bench/use-outcome";
import { errorText } from "@/components/say/said";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { type ColorSummary, contrastRatio, formatHex, formatHsl, formatRgb, nameOfColor, parseColor, summarizeColor } from "@/lib/bytekit/color";
import { useLocale } from "@/use-locale";
import own from "./tools.module.css";

type Way = "hex" | "rgb" | "hsl" | "oklch";
const ways: { id: Way; label: string; placeholder: string; of: (summary: ColorSummary) => string }[] = [
  { id: "hex", label: "HEX", placeholder: "#f6c9bd", of: ({ hex }) => hex },
  { id: "rgb", label: "RGB", placeholder: "rgb(246 201 189)", of: ({ rgbText }) => rgbText },
  { id: "hsl", label: "HSL", placeholder: "hsl(12.6 76% 85.3%)", of: ({ hslText }) => hslText },
  { id: "oklch", label: "OKLCH", placeholder: "oklch(0.872 0.049 35)", of: ({ oklchText }) => oklchText },
];

/** What WCAG 2 allows this pair for. */
function grade(ratio: number): { says: string; good: boolean } {
  if (ratio >= 7) return { says: "Enough for any text (AAA)", good: true };
  if (ratio >= 4.5) return { says: "Enough for any text (AA)", good: true };
  if (ratio >= 3) return { says: "Only for large text and symbols (AA)", good: false };
  return { says: "Too little for text", good: false };
}
/** Never rounded up over a limit: 4.497 is not 4.5. */
const ratioText = (ratio: number, lang: string): string => (Math.floor(ratio * 100) / 100).toLocaleString(lang, { minimumFractionDigits: 2 });

function Pair({ text, ground, says }: { text: string; ground: string; says: string }) {
  const lang = useLocale();
  const ratio = contrastRatio(parseColor(text).rgb, parseColor(ground).rgb);
  const { says: graded, good } = grade(ratio);
  return (
    <li>
      {/* Letters to look at, which may well be unreadable: that is the point. */}
      <p className={own.sample} style={{ background: ground, color: text }} inert>
        <b translate="no">Aa</b>
      </p>
      <p data-level={good ? "good" : "bad"}>
        <span>{t(says)}</span>
        <b className="print" translate="no">
          {ratioText(ratio, lang)}
        </b>
        <span>{t(graded)}</span>
      </p>
    </li>
  );
}

export default function Color() {
  useLocale();
  const id = useId();
  const { state, set } = useTool("color");
  const [typing, setTyping] = useState<Way | null>(null);
  const { result: parsed, error } = useMemo(() => attempt(() => (state.text.trim() ? parseColor(state.text) : null)), [state.text]);
  const { result: second, error: secondError } = useMemo(() => attempt(() => (state.other.trim() ? parseColor(state.other) : null)), [state.other]);
  const summary = useMemo(() => (parsed ? summarizeColor(parsed.rgb) : null), [parsed]);
  // What was typed stays as it was typed, in the field it was typed into.
  const source: Way = typing ?? (parsed && parsed.format !== "named" ? parsed.format : "hex");
  const solid = summary ? formatHex({ ...summary.rgb, a: 1 }) : "#ffffff";
  const otherSolid = second ? formatHex({ ...second.rgb, a: 1 }) : "#1b2026";
  const name = summary ? nameOfColor(summary.rgb) : null;
  const clear = summary !== null && summary.rgb.a < 1;
  return (
    <Panes>
      <Pane label="Type in any line" actions={<ResultActions text={summary?.hex ?? ""} />}>
        <div className={own.colours}>
          {ways.map(({ id: way, label, placeholder, of }) => {
            const value = way === source ? state.text : summary ? of(summary) : "";
            return (
              <div key={way} className={own.base}>
                <div>
                  <label htmlFor={`${id}${way}`}>{label}</label>
                </div>
                <input
                  id={`${id}${way}`}
                  type="text"
                  value={value}
                  dir="ltr"
                  placeholder={placeholder}
                  aria-invalid={(way === source && Boolean(error)) || undefined}
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  translate="no"
                  onChange={(event) => {
                    setTyping(way);
                    set({ text: event.target.value });
                  }}
                  onBlur={() => setTyping(null)}
                />
                <CopyBit text={summary ? of(summary) : value} name={label} />
              </div>
            );
          })}
        </div>
        {error ? <Trouble>{errorText(error)}</Trouble> : null}
        {parsed && !parsed.inGamut ? <Remark level="warn">{t("This OKLCH colour is outside the sRGB gamut. HEX, RGB and HSL show the closest colour sRGB can display, reached by lowering the chroma.")}</Remark> : null}
        {name ? <Remark>{t("CSS calls it “{name}”.", { name })}</Remark> : null}
      </Pane>
      <Pane
        label="The colour"
        actions={
          <label className={own.picker}>
            <span>{t("Pick one")}</span>
            <input type="color" value={solid} onChange={(event) => set({ text: event.target.value }, "picker")} />
          </label>
        }
      >
        <div className={own.swatch} style={{ "--colour": summary?.rgbText ?? "transparent", "--other": otherSolid } as CSSProperties} role="img" aria-label={summary ? t("The colour {value}", { value: summary.hex }) : t("No colour yet")}>
          <span />
          <i />
        </div>
      </Pane>
      {summary ? (
        <>
          <Pane label="Is it readable?" meta={t("contrast after WCAG 2")}>
            <ul className={own.pairs}>
              <Pair text={solid} ground="#ffffff" says="On white" />
              <Pair text={solid} ground="#000000" says="On black" />
              {second ? (
                <>
                  <Pair text={solid} ground={otherSolid} says="On the second colour" />
                  <Pair text={otherSolid} ground={solid} says="The second colour on it" />
                </>
              ) : null}
            </ul>
            <div className={own.second}>
              <label htmlFor={`${id}other`}>{t("Second colour")}</label>
              <input id={`${id}other`} type="text" dir="ltr" value={state.other} placeholder="#1b2026" autoComplete="off" autoCapitalize="off" spellCheck={false} translate="no" aria-invalid={Boolean(secondError) || undefined} onChange={(event) => set({ other: event.target.value })} />
              <input type="color" aria-label={t("Pick the second colour")} value={otherSolid} onChange={(event) => set({ other: event.target.value }, "other")} />
              <Button kind="quiet" bare icon={ArrowUpDown} disabled={!second} onClick={() => set({ text: state.other, other: state.text }, "swap")}>
                {t("Swap the two colours")}
              </Button>
            </div>
            {secondError ? <Trouble>{errorText(secondError)}</Trouble> : null}
            {clear ? <Remark>{t("Contrast is measured for the colour at full opacity; what shows through a translucent colour changes the real figure.")}</Remark> : null}
          </Pane>
          <Pane label="Written in other ways">
            <Facts
              long
              facts={[
                { label: "HEX", value: summary.hex },
                ...(clear ? [{ label: "HEX without alpha", value: solid }] : []),
                { label: "HEX in capitals", value: formatHex(summary.rgb, true) },
                { label: "RGB, comma form", value: formatRgb(summary.rgb, true), hint: t("The older syntax, for tools that do not read the space-separated form.") },
                { label: "HSL, comma form", value: formatHsl(summary.hsl, true) },
                { label: "RGB as numbers", value: [summary.rgb.r, summary.rgb.g, summary.rgb.b].map(Math.round).join(", ") },
                { label: "RGB from 0 to 1", value: [summary.rgb.r, summary.rgb.g, summary.rgb.b].map((part) => String(Math.round((part / 255) * 1000) / 1000)).join(", "), hint: t("As shaders and many design programs want it.") },
              ]}
            />
          </Pane>
        </>
      ) : null}
    </Panes>
  );
}
