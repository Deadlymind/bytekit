"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice, Panel, ResultList, ResultRow, ValidationMessage } from "@/components/kit/ui";
import { useToolState } from "@/components/kit/store";
import { BITS, CLASSES, COMMON_MODES, ChmodParseError, SETGID, SETUID, STICKY, describeMode, hasBit, parseMode, setBit, toClauses, toOctal, toSymbolic } from "@/lib/bytekit/chmod";

const CLASS_LABELS = { owner: "Owner (u)", group: "Group (g)", other: "Others (o)" } as const;
const BIT_LABELS = { read: "Read", write: "Write", execute: "Execute" } as const;
const SPECIAL = [
  { bit: SETUID, label: "setuid" },
  { bit: SETGID, label: "setgid" },
  { bit: STICKY, label: "sticky" },
];

export default function ChmodTool() {
  const lang = useLocale();
  const [mode, setMode] = useToolState("mode", 0o644);
  // What is being typed in the text box; null means "show the current mode".
  const [draft, setDraft] = useToolState<string | null>("draft", null);
  const [fileName, setFileName] = useToolState("file", "");
  const id = useId();

  let draftError: Error | string | null = null;
  if (draft !== null && draft.trim() !== "") {
    try {
      parseMode(draft);
    } catch (error) {
      draftError = error instanceof ChmodParseError ? error : "Not a mode ByteKit can read.";
    }
  }

  const update = (next: number) => {
    setMode(next & 0o7777);
    setDraft(null);
  };
  const octal = toOctal(mode);
  const symbolic = toSymbolic(mode);
  const info = describeMode(mode, lang === "en" ? undefined : (rights) => new Intl.ListFormat(lang).format(rights.map((right) => t(right[0].toUpperCase() + right.slice(1)))));
  const target = fileName.trim() === "" ? "file" : /[\s'"$`\\!*?&|;<>()]/.test(fileName) ? `'${fileName.replace(/'/g, "'\\''")}'` : fileName;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Permissions">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th scope="col" className="pb-2 font-medium">
                  <span className="sr-only">Who</span>
                </th>
                {BITS.map((bit) => (
                  <th key={bit} scope="col" className="pb-2 text-center font-medium">
                    {BIT_LABELS[bit]}
                  </th>
                ))}
                <th scope="col" className="pb-2 text-right font-medium">Digit</th>
              </tr>
            </thead>
            <tbody>
              {CLASSES.map((who, index) => (
                <tr key={who} className="border-t">
                  <th scope="row" className="py-2 text-left font-medium">
                    {CLASS_LABELS[who]}
                  </th>
                  {BITS.map((bit) => (
                    <td key={bit} className="py-2 text-center">
                      <Checkbox checked={hasBit(mode, who, bit)} onCheckedChange={(on) => update(setBit(mode, who, bit, on === true))} aria-label={`${t(CLASS_LABELS[who])}: ${t(BIT_LABELS[bit])}`} />
                    </td>
                  ))}
                  <td className="py-2 text-right font-mono">{toOctal(mode & 0o777)[index]}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 border-t pt-3">
            {SPECIAL.map((special) => (
              <div key={special.label} className="flex items-center gap-2">
                <Checkbox id={`${id}-${special.label}`} checked={(mode & special.bit) !== 0} onCheckedChange={(on) => update(on === true ? mode | special.bit : mode & ~special.bit)} />
                <Label htmlFor={`${id}-${special.label}`} className="font-mono text-sm font-normal">
                  {special.label}
                </Label>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Mode">
          <Label htmlFor={`${id}-mode`} className="mb-1.5 text-xs font-medium text-muted-foreground">
            Octal, symbolic or clauses
          </Label>
          <Input
            id={`${id}-mode`}
            value={draft ?? octal}
            onChange={(e) => {
              const text = e.target.value;
              setDraft(text);
              try {
                setMode(parseMode(text));
              } catch {
                // Keep the last valid mode while the text is incomplete.
              }
            }}
            onBlur={() => {
              if (!draftError) setDraft(null);
            }}
            placeholder="755, rwxr-xr-x or u=rwx,go=rx"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={!!draftError || undefined}
            className="font-mono text-sm md:text-sm"
          />
          {draftError ? <Notice tone="error" className="mt-3"><ValidationMessage error={draftError} /></Notice> : null}
          <Label htmlFor={`${id}-file`} className="mt-3 mb-1.5 text-xs font-medium text-muted-foreground">
            File name for the commands (optional)
          </Label>
          <Input id={`${id}-file`} value={fileName} onChange={(e) => setFileName(e.target.value)} placeholder="deploy.sh" spellCheck={false} autoComplete="off" className="font-mono text-sm md:text-sm" />
          <div className="mt-3 flex flex-wrap gap-1.5">
            {COMMON_MODES.map((preset) => (
              <Button key={preset.mode} type="button" variant={preset.mode === mode ? "secondary" : "outline"} size="sm" title={preset.label} aria-pressed={preset.mode === mode} onClick={() => update(preset.mode)} className="font-mono">
                {toOctal(preset.mode)}
              </Button>
            ))}
          </div>
          <p className="mt-2 min-h-4 text-xs text-muted-foreground">{COMMON_MODES.find((p) => p.mode === mode)?.label ?? "Hover a preset to see what it is for."}</p>
        </Panel>
      </div>

      {info.warnings.map((warning) => (
        <Notice key={warning} tone="warn">
          {warning}
        </Notice>
      ))}

      <ResultList>
        <ResultRow label="Octal" value={octal} />
        <ResultRow label="Symbolic" value={symbolic} hint="As shown by ls -l, after the file type character." />
        <ResultRow label="Command" value={`chmod ${octal} ${target}`} />
        <ResultRow label="Symbolic command" value={`chmod ${toClauses(mode)} ${target}`} hint="Sets the same mode whatever it was before." />
        <ResultRow label="Recursive" value={`chmod -R ${octal} ${target}`} hint="Applies to a directory and everything inside it." />
        <ResultRow label="umask" value={info.umask} hint="The umask that gives new directories this mode (and new files the same without execute)." />
      </ResultList>

      <Panel title="In plain words">
        <dl className="space-y-1.5 text-sm">
          {info.lines.map((line) => (
            <div key={line.who} className="flex gap-3">
              <dt className="w-16 shrink-0 font-medium">{line.who}</dt>
              <dd className="text-muted-foreground">{line.text}</dd>
            </div>
          ))}
        </dl>
        {info.special.length > 0 ? (
          <ul className="mt-3 list-disc space-y-1 border-t pt-3 pl-5 text-sm text-muted-foreground">
            {info.special.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : null}
      </Panel>
    </div>
  );
}
