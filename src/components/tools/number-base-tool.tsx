"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useId, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionButton, Choice, CopyButton, Notice, OptionSwitch, Panel, ResultList, ResultRow, Toolbar, ValidationMessage } from "@/components/kit/ui";
import { useToolState } from "@/components/kit/store";
import { BIT_WIDTHS, BaseParseError, asciiOf, bitLength, bitView, fitWidth, formatInBase, parseInBase, toggleBit } from "@/lib/bytekit/bases";
import { cn } from "@/lib/utils";

const FIELDS: { base: number; label: string; placeholder: string; group: number }[] = [
  { base: 10, label: "Decimal", placeholder: "255", group: 3 },
  { base: 16, label: "Hexadecimal", placeholder: "ff", group: 4 },
  { base: 2, label: "Binary", placeholder: "1111 1111", group: 4 },
  { base: 8, label: "Octal", placeholder: "377", group: 3 },
];

const MAX_BIT_VIEW = 1024;
const widthOptions = () => [{ value: "auto", label: "Fit the value" }, ...BIT_WIDTHS.map((w) => ({ value: String(w), label: `${w} ${t("bits")}` }))];
const customBases = () => Array.from({ length: 35 }, (_, i) => i + 2)
  .filter((b) => ![2, 8, 10, 16].includes(b))
  .map((b) => ({ value: String(b), label: `${t("Base")} ${b}` }));

function BaseField({ label, value, placeholder, invalid, onChange }: { label: React.ReactNode; value: string; placeholder?: string; invalid?: boolean; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
          {label}
        </Label>
        <CopyButton value={value} label="Copy" className="-my-1" />
      </div>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        aria-invalid={invalid || undefined}
        className="font-mono text-sm md:text-sm"
      />
    </div>
  );
}

export default function NumberBaseTool() {
  const lang = useLocale();
  // Whichever field was typed in last is the source of truth; the others are derived from it.
  const [sourceBase, setSourceBase] = useToolState("base", 10);
  const [sourceText, setSourceText] = useToolState("text", "");
  const [customBase, setCustomBase] = useToolState("custom", "36");
  const [uppercase, setUppercase] = useToolState("uppercase", false);
  const [grouped, setGrouped] = useToolState("grouped", true);
  const [widthChoice, setWidthChoice] = useToolState("width", "auto");

  const parsed = useMemo(() => {
    if (sourceText.trim() === "") return { value: null as bigint | null, error: null as string | null };
    try {
      return { value: parseInBase(sourceText, sourceBase), error: null };
    } catch (error) {
      return { value: null, error: error instanceof BaseParseError ? error : "This is not a valid number in that base." };
    }
  }, [sourceText, sourceBase]);

  const value = parsed.value;
  const shown = (base: number, group: number) => {
    if (base === sourceBase) return sourceText;
    if (value === null) return "";
    return formatInBase(value, base, { uppercase, group: grouped ? group : 0 });
  };
  const edit = (base: number) => (text: string) => {
    setSourceBase(base);
    setSourceText(text);
  };

  const width = value === null ? 8 : widthChoice === "auto" ? fitWidth(value) : Number(widthChoice);
  // Beyond this the grid of bit buttons stops being useful and gets slow to draw.
  const tooWide = width > MAX_BIT_VIEW;
  const view = useMemo(() => (value === null || tooWide ? null : bitView(value, width)), [value, width, tooWide]);
  const ascii = value === null ? null : asciiOf(value);
  const custom = Number(customBase);

  const flip = (indexFromLsb: number) => {
    if (!view) return;
    let next = toggleBit(view.unsigned, indexFromLsb);
    // Keep a negative number negative-capable: read the bits back as two's complement.
    if (value !== null && value < 0n && next >= 1n << BigInt(width - 1)) next -= 1n << BigInt(width);
    setSourceBase(10);
    setSourceText(next.toString());
  };

  return (
    <div className="space-y-4">
      <Panel
        title="Number"
        meta="type in any field"
        actions={
          <>
            <ActionButton icon="sample" onClick={() => edit(16)("DEADBEEF")}>
              Sample
            </ActionButton>
            <ActionButton icon="clear" onClick={() => setSourceText("")} disabled={sourceText === ""}>
              Clear
            </ActionButton>
          </>
        }
      >
        <div className="grid gap-x-4 gap-y-3 md:grid-cols-2">
          {FIELDS.map((field) => (
            <BaseField key={field.base} label={t("{label} (base {base})", { label: t(field.label), base: field.base })} value={shown(field.base, field.group)} placeholder={field.placeholder} invalid={field.base === sourceBase && !!parsed.error} onChange={edit(field.base)} />
          ))}
          <div className="md:col-span-2">
            <BaseField
              label={
                <span className="flex items-center gap-2">
                  Another base
                  <Choice label="Base" hideLabel value={customBase} onChange={(next) => {
                    if (sourceBase === custom) setSourceBase(Number(next));
                    setCustomBase(next);
                  }} options={customBases()} className="h-7 min-w-24" />
                </span>
              }
              value={shown(custom, 0)}
              placeholder="digits 0–9 then a–z"
              invalid={custom === sourceBase && !!parsed.error}
              onChange={edit(custom)}
            />
          </div>
        </div>
        {parsed.error ? <Notice tone="error" className="mt-3"><ValidationMessage error={parsed.error} /></Notice> : null}
        <Toolbar className="mt-3">
          <OptionSwitch label="Group digits" checked={grouped} onChange={setGrouped} />
          <OptionSwitch label="Uppercase letters" checked={uppercase} onChange={setUppercase} />
        </Toolbar>
        <p className="mt-3 text-xs text-muted-foreground">Integers of any size are exact (BigInt). Prefixes such as 0x, 0b and 0o, a leading minus sign, spaces and underscores are accepted.</p>
      </Panel>

      {value !== null && tooWide ? <Notice tone="info">{t("This number needs {bits} bits. The bit view covers values up to {max} bits. The conversions above are still exact.", { bits: bitLength(value).toLocaleString(lang), max: MAX_BIT_VIEW })}</Notice> : null}
      {view && value !== null ? (
        <>
          <Panel
            title="Bits"
            meta={t("{count} of {width} set · click a bit to flip it", { count: view.setBits, width: view.width })}
            actions={<Choice label="Width" value={widthChoice} onChange={setWidthChoice} options={widthOptions()} />}
          >
            {view.truncated ? (
              <Notice tone="warn" className="mb-3">
                {t("The value needs more than {width} bits, so the high bits are cut off in this view.", { width: view.width })}
              </Notice>
            ) : null}
            <div className="flex flex-wrap gap-x-3 gap-y-2" role="group" aria-label="Bits, most significant first">
              {view.bytes.map((byte, byteIndex) => {
                const start = byteIndex * 8;
                return (
                  <div key={byteIndex} className="flex flex-col items-center gap-1">
                    <div className="flex gap-px">
                      {view.bits.slice(start, start + 8).map((bit, i) => {
                        const fromLsb = view.width - 1 - (start + i);
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={() => flip(fromLsb)}
                            aria-label={t("Bit {index}, {value}", { index: fromLsb, value: bit ? 1 : 0 })}
                            aria-pressed={bit === 1}
                            className={cn(
                              "flex h-7 w-5 items-center justify-center rounded-sm border font-mono text-xs outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                              bit ? "border-brand bg-brand text-background" : "border-border bg-muted/40 text-muted-foreground hover:bg-muted",
                              i === 3 && "mr-0.5",
                            )}
                          >
                            {bit}
                          </button>
                        );
                      })}
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {uppercase ? byte.toUpperCase() : byte} · {view.width - 1 - start}–{view.width - 8 - start}
                    </span>
                  </div>
                );
              })}
            </div>
          </Panel>

          <ResultList>
            <ResultRow label={t("Unsigned {width}-bit", { width: view.width })} value={view.unsigned.toString()} />
            <ResultRow label={t("Signed {width}-bit", { width: view.width })} value={view.signed.toString()} hint="Two's complement" />
            <ResultRow label="Bytes (big-endian)" value={view.bytes.map((b) => (uppercase ? b.toUpperCase() : b)).join(" ")} />
            <ResultRow label="Bytes (little-endian)" value={[...view.bytes].reverse().map((b) => (uppercase ? b.toUpperCase() : b)).join(" ")} />
            <ResultRow label="Bits needed" value={String(bitLength(value))} hint={value < 0n ? "Magnitude only; a sign bit comes on top." : undefined} />
            {ascii !== null ? <ResultRow label="As ASCII text" value={ascii} /> : null}
          </ResultList>
        </>
      ) : null}
    </div>
  );
}
