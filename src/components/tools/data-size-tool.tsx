"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useId, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { ActionButton, Choice, CopyButton, Notice, Panel, ResultList, ResultRow, Toolbar, ValidationMessage } from "@/components/kit/ui";
import { useToolState } from "@/components/kit/store";
import { SIZE_UNITS, UnitParseError, convertSize, humanSize, parseSize, type SizeUnit } from "@/lib/bytekit/units";
import { compactDuration } from "@/lib/bytekit/units";

const GROUPS: { title: string; note: string; systems: SizeUnit["system"][] }[] = [
  { title: "Decimal bytes (SI)", note: "Powers of 1000. Used by drive makers, macOS and network tools.", systems: ["base", "si"] },
  { title: "Binary bytes (IEC)", note: "Powers of 1024. What Windows calls KB, MB and GB, and what RAM is sold in.", systems: ["iec"] },
  { title: "Bits", note: "Network speeds are quoted in bits per second.", systems: ["si-bit", "iec-bit"] },
];

const unitOptions = () => SIZE_UNITS.map((u) => ({
  value: u.id,
  label: `${u.id} (${t(u.label)})`,
  group: u.system === "base" || u.system === "si" ? "Decimal" : u.system === "iec" ? "Binary" : "Bits",
}));

const SPEEDS: { id: string; label: string; bitsPerSecond: number }[] = [
  { id: "10", label: "10 Mbit/s", bitsPerSecond: 10e6 },
  { id: "50", label: "50 Mbit/s", bitsPerSecond: 50e6 },
  { id: "100", label: "100 Mbit/s", bitsPerSecond: 100e6 },
  { id: "1000", label: "1 Gbit/s", bitsPerSecond: 1e9 },
];

export default function DataSizeTool() {
  useLocale();
  const [input, setInput] = useToolState("input", "");
  const [unit, setUnit] = useToolState("unit", "MB");
  const id = useId();

  const parsed = useMemo(() => {
    if (input.trim() === "") return { size: null, error: null as string | null };
    try {
      return { size: parseSize(input, unit), error: null };
    } catch (error) {
      return { size: null, error: error instanceof UnitParseError ? error : "Enter a size such as 1.5 GB." };
    }
  }, [input, unit]);

  const size = parsed.size;
  const rows = useMemo(() => (size ? convertSize(size.bits) : []), [size]);
  const typedUnit = size && size.unit.id !== unit && /[a-z]/i.test(input) ? size.unit : null;

  return (
    <div className="space-y-4">
      <Panel
        title="Size"
        htmlFor={id}
        actions={
          <>
            <ActionButton icon="sample" onClick={() => setInput("4.7 GB")}>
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
            onChange={(e) => setInput(e.target.value)}
            placeholder="1.5 GiB, 512MB, 100 Mbit or just a number"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={!!parsed.error || undefined}
            className="max-w-sm min-w-52 flex-1 font-mono text-sm md:text-sm"
          />
          <Choice label="Unit for a bare number" value={unit} onChange={setUnit} options={unitOptions()} className="min-w-44" />
        </Toolbar>
        {parsed.error ? <Notice tone="error" className="mt-3"><ValidationMessage error={parsed.error} /></Notice> : null}
        {typedUnit ? <p className="mt-3 text-xs text-muted-foreground">{t("Read as {unit}, from the unit typed with the number.", { unit: t(typedUnit.label) })}</p> : null}
      </Panel>

      {size ? (
        <>
          <ResultList>
            <ResultRow label="Decimal (SI)" value={humanSize(size.bits, "si")} hint="1 kB = 1000 bytes" />
            <ResultRow label="Binary (IEC)" value={humanSize(size.bits, "iec")} hint="1 KiB = 1024 bytes" />
            <ResultRow label="Exact bytes" value={(size.bits / 8).toLocaleString("en-US", { maximumFractionDigits: 3 })} />
          </ResultList>

          <div className="grid gap-4 lg:grid-cols-3">
            {GROUPS.map((group) => (
              <Panel key={group.title} title={group.title}>
                <p className="mb-2 text-xs text-muted-foreground">{group.note}</p>
                <dl className="-mx-3 -mb-3">
                  {rows
                    .filter((row) => group.systems.includes(row.unit.system))
                    .map((row) => (
                      <div key={row.unit.id} className="flex items-center gap-2 border-t px-3 py-1.5">
                        <dt className="w-14 shrink-0 font-mono text-xs text-muted-foreground" title={row.unit.label}>
                          {row.unit.id}
                        </dt>
                        <dd className="tabular min-w-0 flex-1 truncate text-right font-mono text-[13px]" title={row.text}>
                          {row.text}
                        </dd>
                        <CopyButton value={row.text.replace(/,/g, "")} label={`Copy ${row.unit.label}`} />
                      </div>
                    ))}
                </dl>
              </Panel>
            ))}
          </div>

          <Panel title="Transfer time" meta="at a steady speed, with no overhead">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {SPEEDS.map((speed) => (
                <div key={speed.id} className="rounded-lg border bg-muted/40 px-3 py-2">
                  <div className="text-xs text-muted-foreground">{speed.label}</div>
                  <div className="tabular font-mono text-sm">{compactDuration((size.bits / speed.bitsPerSecond) * 1e9)}</div>
                </div>
              ))}
            </div>
          </Panel>
        </>
      ) : null}
    </div>
  );
}
