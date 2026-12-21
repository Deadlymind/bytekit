"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useEffect, useId, useMemo } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Choice, CodeArea, CopyButton, DownloadButton, InputPanel, Notice, Panel, ResultList, ResultRow, Segmented, Toolbar } from "@/components/kit/ui";
import { useClientReady, useNow, useToolState } from "@/components/kit/store";
import { NANOID_PRESETS, createUlidGenerator, createUuidV7Generator, inspectId, nanoid, nanoidEntropy, styleUuid, uuidV4, type UuidStyle } from "@/lib/bytekit/ids";
import { humanInZone, relativeTime } from "@/lib/bytekit/time";

type Kind = "uuid4" | "uuid7" | "ulid" | "nanoid";

const KINDS: { value: Kind; label: string }[] = [
  { value: "uuid4", label: "UUID v4" },
  { value: "uuid7", label: "UUID v7" },
  { value: "ulid", label: "ULID" },
  { value: "nanoid", label: "NanoID" },
];

const KIND_NOTES: Record<Kind, string> = {
  uuid4: "122 random bits. The usual choice when an ID only has to be unique.",
  uuid7: "A 48-bit millisecond timestamp followed by random bits, so IDs sort by creation time. Good for database keys.",
  ulid: "26 characters of Crockford Base32: a 48-bit timestamp and 80 random bits. Sorts by time and has no ambiguous letters.",
  nanoid: "A short random string from an alphabet you choose. Size and alphabet decide how collision-resistant it is.",
};

const STYLES: { value: UuidStyle; label: string }[] = [
  { value: "lower", label: "lowercase" },
  { value: "upper", label: "UPPERCASE" },
  { value: "nodash", label: "No dashes" },
  { value: "braces", label: "{Braces}" },
  { value: "urn", label: "urn:uuid:" },
];

const MAX_COUNT = 1000;

interface Settings {
  kind: Kind;
  count: number;
  style: UuidStyle;
  size: number;
  preset: string;
}

function generate(settings: Settings): string {
  const count = Math.min(MAX_COUNT, Math.max(1, Math.floor(settings.count) || 1));
  const out: string[] = [];
  if (settings.kind === "uuid4") {
    for (let i = 0; i < count; i++) out.push(styleUuid(uuidV4(), settings.style));
  } else if (settings.kind === "uuid7") {
    const next = createUuidV7Generator();
    for (let i = 0; i < count; i++) out.push(styleUuid(next(), settings.style));
  } else if (settings.kind === "ulid") {
    const next = createUlidGenerator();
    for (let i = 0; i < count; i++) out.push(next());
  } else {
    const alphabet = NANOID_PRESETS.find((p) => p.id === settings.preset)?.alphabet ?? NANOID_PRESETS[0].alphabet;
    const size = Math.min(128, Math.max(2, Math.floor(settings.size) || 21));
    for (let i = 0; i < count; i++) out.push(nanoid(size, alphabet));
  }
  return out.join("\n");
}

function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={id} className="text-sm font-normal whitespace-nowrap text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(e.target.value === "" ? Number.NaN : Number(e.target.value))}
        onBlur={() => {
          // Only when leaving the field changes the number: otherwise a click elsewhere made new IDs.
          const next = Math.min(max, Math.max(min, Math.floor(value) || min));
          if (next !== value) onChange(next);
        }}
        className="h-8 w-24 font-mono text-[13px] md:text-[13px]"
      />
    </div>
  );
}

function GenerateTab() {
  useLocale();
  const [kind, setKind] = useToolState<Kind>("kind", "uuid4");
  const [count, setCount] = useToolState("count", 5);
  const [style, setStyle] = useToolState<UuidStyle>("style", "lower");
  const [size, setSize] = useToolState("size", 21);
  const [preset, setPreset] = useToolState("preset", "default");
  // Generated IDs are never written to storage.
  const [output, setOutput] = useToolState("output", "", { secret: true });
  const ready = useClientReady();
  const settings: Settings = { kind, count, style, size, preset };

  const run = (changes: Partial<Settings> = {}) => setOutput(generate({ ...settings, ...changes }));

  useEffect(() => {
    if (ready && output === "") setOutput(generate(settings));
    // Only for the first batch after the page loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const alphabet = NANOID_PRESETS.find((p) => p.id === preset)?.alphabet ?? NANOID_PRESETS[0].alphabet;
  const entropy = nanoidEntropy(Math.min(128, Math.max(2, Math.floor(size) || 21)), alphabet);
  const lines = output === "" ? 0 : output.split("\n").length;

  return (
    <div className="space-y-4">
      <Toolbar>
        <Segmented
          label="Kind of ID"
          value={kind}
          onChange={(next) => {
            setKind(next);
            run({ kind: next });
          }}
          options={KINDS}
        />
        <NumberField
          label="How many"
          value={count}
          min={1}
          max={MAX_COUNT}
          onChange={(next) => {
            setCount(next);
            if (Number.isFinite(next)) run({ count: next });
          }}
        />
        {kind === "uuid4" || kind === "uuid7" ? (
          <Choice
            label="Format"
            value={style}
            onChange={(next) => {
              setStyle(next);
              run({ style: next });
            }}
            options={STYLES}
          />
        ) : null}
        {kind === "nanoid" ? (
          <>
            <NumberField
              label="Length"
              value={size}
              min={2}
              max={128}
              onChange={(next) => {
                setSize(next);
                if (Number.isFinite(next)) run({ size: next });
              }}
            />
            <Choice
              label="Alphabet"
              value={preset}
              onChange={(next) => {
                setPreset(next);
                run({ preset: next });
              }}
              options={NANOID_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
              className="min-w-52"
            />
          </>
        ) : null}
      </Toolbar>

      <p className="text-sm text-muted-foreground">
        {KIND_NOTES[kind]}
        {kind === "nanoid" ? " " + t("About {bits} random bits per ID.", { bits: Math.round(entropy) }) + (entropy < 64 ? " " + t("Low entropy. Use only where collisions are harmless.") : "") : ""}
      </p>

      <Panel
        title="Generated"
        meta={t("IDs: {count}", { count: lines })}
        actions={
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => run()}>
              <RefreshCw />
              Generate again
            </Button>
            <DownloadButton getData={() => output + "\n"} fileName={`${kind}.txt`} disabled={output === ""} />
            <CopyButton value={output} label="Copy all" withText />
          </>
        }
      >
        <CodeArea value={output} readOnly aria-label="Generated IDs" placeholder="Generating…" className="min-h-44 bg-muted/40 break-normal whitespace-pre" />
      </Panel>
      <p className="text-xs text-muted-foreground">Random bits come from your browser&apos;s cryptographic generator (crypto.getRandomValues), never from Math.random.</p>
    </div>
  );
}

function InspectTab() {
  const lang = useLocale();
  const [input, setInput] = useToolState("inspect", "");
  const now = useNow(1000);
  const ready = useClientReady();
  const info = useMemo(() => (input.trim() === "" ? null : inspectId(input, lang === "en" ? undefined : t)), [input, lang]);
  const zone = ready ? Intl.DateTimeFormat().resolvedOptions().timeZone : "UTC";

  return (
    <div className="space-y-4">
      <InputPanel
        title="UUID or ULID"
        value={input}
        onChange={setInput}
        invalid={input.trim() !== "" && !info}
        placeholder="Paste a UUID (any version, with or without dashes) or a ULID…"
        areaClassName="min-h-16"
        onSample={() => setInput(createUuidV7Generator()())}
      >
        {input.trim() !== "" && !info ? (
          <Notice tone="error" className="mt-3">
            This is neither a UUID (32 hex digits) nor a ULID (26 Crockford Base32 characters).
          </Notice>
        ) : null}
      </InputPanel>
      {info ? (
        <>
          <Notice tone="info">{info.summary}</Notice>
          <ResultList>
            <ResultRow label="Canonical form" value={info.canonical} />
            {info.kind === "uuid" ? <ResultRow label="Version" value={info.version === null ? "" : String(info.version)} /> : null}
            {info.timestamp !== null ? <ResultRow label={t("Created ({zone})", { zone })} value={humanInZone(info.timestamp, zone, lang === "en" ? "en-GB" : lang)} mono={false} hint={now ? relativeTime(info.timestamp, now, lang) : undefined} /> : null}
            {info.fields.map((field) => (
              <ResultRow key={field.label} label={field.label} value={field.label === "Variant" || field.label === "Meaning" || field.label === "Random bits" || field.value === "out of range" ? t(field.value) : field.value} />
            ))}
          </ResultList>
        </>
      ) : null}
    </div>
  );
}

export default function UuidTool() {
  const [tab, setTab] = useToolState("tab", "generate");
  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList>
        <TabsTrigger value="generate" className="px-3">Generate</TabsTrigger>
        <TabsTrigger value="inspect" className="px-3">Inspect</TabsTrigger>
      </TabsList>
      <TabsContent value="generate" className="mt-3">
        <GenerateTab />
      </TabsContent>
      <TabsContent value="inspect" className="mt-3">
        <InspectTab />
      </TabsContent>
    </Tabs>
  );
}
