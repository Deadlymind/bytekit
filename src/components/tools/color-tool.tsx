"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useId, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionButton, Badge, CopyButton, Notice, Panel, ResultList, ResultRow, ValidationMessage } from "@/components/kit/ui";
import { useToolState } from "@/components/kit/store";
import { ColorParseError, formatHex, formatHsl, formatRgb, parseColor, summarizeColor, type ColorFormat } from "@/lib/bytekit/color";

type Field = "hex" | "rgb" | "hsl" | "oklch";

const FIELDS: { id: Field; label: string; placeholder: string }[] = [
  { id: "hex", label: "HEX", placeholder: "#0b7f8a" },
  { id: "rgb", label: "RGB", placeholder: "rgb(11 127 138)" },
  { id: "hsl", label: "HSL", placeholder: "hsl(185 85% 29%)" },
  { id: "oklch", label: "OKLCH", placeholder: "oklch(0.54 0.09 205)" },
];

const SAMPLES = ["#0b7f8a", "rebeccapurple", "rgb(255 99 71)", "hsl(48 100% 50%)", "oklch(0.7 0.2 150)", "#1e90ff80"];

function wcag(ratio: number): { label: string; tone: "ok" | "warn" | "error" } {
  if (ratio >= 7) return { label: "AAA", tone: "ok" };
  if (ratio >= 4.5) return { label: "AA", tone: "ok" };
  if (ratio >= 3) return { label: "AA for large text only", tone: "warn" };
  return { label: "fails", tone: "error" };
}

export default function ColorTool() {
  useLocale();
  // The field typed in last is the source; every other notation is derived from it.
  const [source, setSource] = useToolState<Field>("field", "hex");
  const [text, setText] = useToolState("text", "");
  const baseId = useId();

  const parsed = useMemo(() => {
    if (text.trim() === "") return { color: null, error: null as string | null };
    try {
      return { color: parseColor(text), error: null };
    } catch (error) {
      return { color: null, error: error instanceof ColorParseError ? error : "This is not a colour ByteKit can read." };
    }
  }, [text]);

  const summary = useMemo(() => (parsed.color ? summarizeColor(parsed.color.rgb) : null), [parsed.color]);
  const values: Record<Field, string> = summary ? { hex: summary.hex, rgb: summary.rgbText, hsl: summary.hslText, oklch: summary.oklchText } : { hex: "", rgb: "", hsl: "", oklch: "" };
  const edit = (field: Field) => (next: string) => {
    setSource(field);
    setText(next);
  };
  const detected: ColorFormat | null = parsed.color?.format ?? null;
  const opaqueHex = summary ? formatHex({ ...summary.rgb, a: 1 }) : "#000000";
  const translucent = !!summary && summary.rgb.a < 1;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Panel
          title="Colour"
          meta="type in any field, in any notation"
          actions={
            <>
              <ActionButton
                icon="sample"
                onClick={() => {
                  const index = SAMPLES.indexOf(text);
                  edit("hex")(SAMPLES[(index + 1) % SAMPLES.length]);
                }}
              >
                Sample
              </ActionButton>
              <ActionButton icon="clear" onClick={() => setText("")} disabled={text === ""}>
                Clear
              </ActionButton>
            </>
          }
        >
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
            {FIELDS.map((field) => {
              const value = field.id === source ? text : values[field.id];
              return (
                <div key={field.id}>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <Label htmlFor={`${baseId}-${field.id}`} className="text-xs font-medium text-muted-foreground">
                      {field.label}
                    </Label>
                    <CopyButton value={values[field.id]} label={`Copy ${field.label}`} className="-my-1" />
                  </div>
                  <Input
                    id={`${baseId}-${field.id}`}
                    value={value}
                    onChange={(e) => edit(field.id)(e.target.value)}
                    placeholder={field.placeholder}
                    spellCheck={false}
                    autoComplete="off"
                    autoCapitalize="off"
                    aria-invalid={(field.id === source && !!parsed.error) || undefined}
                    className="font-mono text-[13px] md:text-[13px]"
                  />
                </div>
              );
            })}
          </div>
          {parsed.error ? <Notice tone="error" className="mt-3"><ValidationMessage error={parsed.error} /></Notice> : null}
          {parsed.color && !parsed.color.inGamut ? (
            <Notice tone="warn" className="mt-3">
              This OKLCH colour is outside the sRGB gamut. HEX, RGB and HSL show the closest colour sRGB can display, reached by lowering the chroma.
            </Notice>
          ) : null}
          {detected && detected !== source && detected !== "named" ? <p className="mt-3 text-xs text-muted-foreground">{t("Read as {format}.", { format: detected.toUpperCase() })}</p> : null}
          {detected === "named" ? <p className="mt-3 text-xs text-muted-foreground">Read as a CSS colour name.</p> : null}
        </Panel>

        <Panel
          title="Preview"
          actions={
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              Picker
              <input type="color" value={opaqueHex} onChange={(e) => edit("hex")(e.target.value)} aria-label="Pick a colour" className="h-7 w-9 cursor-pointer rounded border bg-transparent p-0.5" />
            </label>
          }
        >
          <div className="bg-checker h-28 overflow-hidden rounded-lg border lg:h-full lg:min-h-28">
            <div className="h-full w-full" style={{ background: summary ? summary.rgbText : "transparent" }} />
          </div>
        </Panel>
      </div>

      {summary ? (
        <>
          <ResultList>
            <ResultRow label="HEX" value={summary.hex} />
            {translucent ? <ResultRow label="HEX without alpha" value={opaqueHex} /> : null}
            <ResultRow label="HEX uppercase" value={formatHex(summary.rgb, true)} />
            <ResultRow label="RGB" value={summary.rgbText} />
            <ResultRow label="RGB, comma form" value={formatRgb(summary.rgb, true)} hint="The older syntax, for tools that do not read the space-separated form." />
            <ResultRow label="HSL" value={summary.hslText} />
            <ResultRow label="HSL, comma form" value={formatHsl(summary.hsl, true)} />
            <ResultRow label="OKLCH" value={summary.oklchText} hint="Lightness, chroma and hue in a perceptually even space." />
            <ResultRow label="RGB as numbers" value={`${Math.round(summary.rgb.r)}, ${Math.round(summary.rgb.g)}, ${Math.round(summary.rgb.b)}`} />
          </ResultList>

          <Panel title="Contrast" meta="WCAG 2 ratio, for this colour as text or as a background">
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { name: "white", other: "#ffffff", ratio: summary.contrastOnWhite },
                { name: "black", other: "#000000", ratio: summary.contrastOnBlack },
              ].map((pair) => {
                const grade = wcag(pair.ratio);
                return (
                  <div key={pair.name} className="overflow-hidden rounded-lg border">
                    <div className="grid grid-cols-2 text-center text-sm font-medium">
                      <div className="px-2 py-3" style={{ background: pair.other, color: opaqueHex }}>
                        {pair.name === "white" ? "Text on white" : "Text on black"}
                      </div>
                      <div className="px-2 py-3" style={{ background: opaqueHex, color: pair.other }}>
                        {pair.name === "white" ? "White text on it" : "Black text on it"}
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t px-3 py-2 text-sm">
                      <span className="tabular font-mono">{pair.ratio.toFixed(2)} : 1</span>
                      <Badge tone={grade.tone}>{grade.label}</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
            {translucent ? <p className="mt-3 text-xs text-muted-foreground">Contrast is measured for the colour at full opacity; what shows through a translucent colour changes the real figure.</p> : null}
          </Panel>
        </>
      ) : null}
    </div>
  );
}
