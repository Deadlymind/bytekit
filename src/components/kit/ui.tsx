"use client";

import { InputError } from "@/lib/bytekit/input-error";
import { useLocale } from "@/use-locale";
import { t } from "@/i18n";
import { useId, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowDownUp, Check, CircleAlert, CircleCheck, Copy, Download, Eraser, FileUp, Info, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** Writes to the clipboard, falling back to a hidden textarea where the async API is unavailable. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path.
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export function CopyButton({
  value,
  label = "Copy",
  withText = false,
  className,
  variant = "ghost",
}: {
  value: string;
  label?: string;
  withText?: boolean;
  className?: string;
  variant?: "ghost" | "outline" | "secondary";
}) {
  useLocale();
  const action = label.startsWith("Copy ") && t(label) === label
    ? t("Copy {label}", { label: t(label.slice(5)) })
    : t(label);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const disabled = value === "";
  const onClick = async () => {
    const ok = await copyText(value);
    if (!ok) {
      toast.error(t("Could not copy. Select the text and copy it by hand."));
      return;
    }
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1400);
  };
  const icon = copied ? <Check className="text-brand" /> : <Copy />;
  if (withText) {
    return (
      <Button type="button" variant={variant} size="sm" onClick={onClick} disabled={disabled} className={className}>
        {icon}
        <span aria-live="polite">{copied ? t("Copied") : action}</span>
      </Button>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant={variant} size="icon-sm" onClick={onClick} disabled={disabled} aria-label={copied ? t("Copied") : action} className={className}>
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{copied ? t("Copied") : action}</TooltipContent>
    </Tooltip>
  );
}

export function downloadBlob(data: BlobPart, fileName: string, type = "text/plain;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DownloadButton({ getData, fileName, type, label = "Download", disabled }: { getData: () => BlobPart; fileName: string; type?: string; label?: string; disabled?: boolean }) {
  return (
    <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => downloadBlob(getData(), fileName, type)}>
      <Download />
      {label}
    </Button>
  );
}

/** Small text buttons used in panel headers. */
export function ActionButton({ icon, children, ...props }: { icon: "sample" | "clear" | "swap"; children: ReactNode } & React.ComponentProps<typeof Button>) {
  const Icon = icon === "sample" ? Sparkles : icon === "clear" ? Eraser : ArrowDownUp;
  return (
    <Button type="button" variant="ghost" size="sm" {...props}>
      <Icon />
      {children}
    </Button>
  );
}

/** A titled box: label on the left, actions on the right, content below. */
export function Panel({
  title,
  htmlFor,
  actions,
  meta,
  children,
  className,
}: {
  title: ReactNode;
  htmlFor?: string;
  actions?: ReactNode;
  meta?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-xl border bg-card", className)}>
      <header className="flex min-h-10 flex-wrap items-center gap-x-2 gap-y-1 border-b px-3 py-1">
        {htmlFor ? (
          <Label htmlFor={htmlFor} className="font-mono text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {title}
          </Label>
        ) : (
          <h2 className="font-mono text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h2>
        )}
        {meta ? <span className="tabular max-w-full text-xs text-muted-foreground [overflow-wrap:anywhere]">{meta}</span> : null}
        <div className="ms-auto flex flex-wrap items-center gap-0.5">{actions}</div>
      </header>
      <div className="flex min-w-0 flex-1 flex-col p-3">{children}</div>
    </section>
  );
}

export function CodeArea({ className, invalid, ...props }: React.ComponentProps<typeof Textarea> & { invalid?: boolean }) {
  return (
    <Textarea
      dir="auto"
      spellCheck={false}
      autoCapitalize="off"
      autoCorrect="off"
      autoComplete="off"
      aria-invalid={invalid || undefined}
      className={cn("max-h-[28rem] min-h-36 resize-y overflow-auto font-mono text-[13px] leading-relaxed break-all md:text-[13px]", className)}
      {...props}
    />
  );
}

/** The standard editable input box with Sample and Clear. */
export function InputPanel({
  title = "Input",
  value,
  onChange,
  placeholder,
  onSample,
  actions,
  invalid,
  rows,
  meta,
  areaClassName,
  children,
}: {
  title?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onSample?: () => void;
  actions?: ReactNode;
  invalid?: boolean;
  rows?: number;
  meta?: ReactNode;
  areaClassName?: string;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <Panel
      title={title}
      htmlFor={id}
      meta={meta}
      actions={
        <>
          {actions}
          {onSample ? (
            <ActionButton icon="sample" onClick={onSample}>
              Sample
            </ActionButton>
          ) : null}
          <ActionButton icon="clear" onClick={() => onChange("")} disabled={value === ""}>
            Clear
          </ActionButton>
        </>
      }
    >
      {/* Pasting identical text may not fire change. Detach sample ownership on paste too. */}
      <CodeArea id={id} value={value} onPaste={() => onChange(value)} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} invalid={invalid} rows={rows} className={areaClassName} />
      {children}
    </Panel>
  );
}

/** A read-only result box with Copy. */
export function OutputPanel({
  title = "Output",
  value,
  placeholder = "The result appears here as you type.",
  actions,
  meta,
  areaClassName,
  children,
}: {
  title?: ReactNode;
  value: string;
  placeholder?: string;
  actions?: ReactNode;
  meta?: ReactNode;
  areaClassName?: string;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <Panel
      title={title}
      htmlFor={id}
      meta={meta}
      actions={
        <>
          {actions}
          <CopyButton value={value} withText />
        </>
      }
    >
      <CodeArea id={id} value={value} readOnly placeholder={placeholder} className={cn("bg-muted/40", areaClassName)} />
      {children}
    </Panel>
  );
}

export function SwapButton({ onClick, disabled, label = "Use output as input" }: { onClick: () => void; disabled?: boolean; label?: string }) {
  return (
    <ActionButton icon="swap" onClick={onClick} disabled={disabled}>
      {label}
    </ActionButton>
  );
}

const NOTICE_STYLES = {
  info: { box: "border-border bg-muted/50 text-foreground", icon: Info, iconClass: "text-muted-foreground" },
  ok: { box: "border-emerald-600/30 bg-emerald-500/10 text-foreground", icon: CircleCheck, iconClass: "text-emerald-600 dark:text-emerald-400" },
  warn: { box: "border-amber-500/40 bg-amber-500/10 text-foreground", icon: AlertTriangle, iconClass: "text-amber-600 dark:text-amber-400" },
  error: { box: "border-destructive/40 bg-destructive/10 text-foreground", icon: CircleAlert, iconClass: "text-destructive" },
} as const;

export type Tone = keyof typeof NOTICE_STYLES;

export function Notice({ tone = "info", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  const style = NOTICE_STYLES[tone];
  const Icon = style.icon;
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex items-start gap-2 rounded-lg border px-3 py-2 text-sm", style.box, className)}>
      <Icon className={cn("mt-0.5 size-4 shrink-0", style.iconClass)} aria-hidden="true" />
      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">{children}</div>
    </div>
  );
}

/** Keep user-supplied values separate from the translation key, including on locale switches. */
export function ValidationMessage({ error }: { error: Error | string }) {
  const lang = useLocale();
  if (!(error instanceof InputError)) return <span translate="no">{t(typeof error === "string" ? error : error.message)}</span>;
  const values = { ...error.values };
  if (typeof values.field === "string") values.field = t(values.field);
  if (typeof values.where === "string") values.where = t(values.where);
  if (lang !== "en" && error.key === "Not valid JSON: {detail}") {
    const position = /position (\d+)/i.exec(String(values.detail));
    values.detail = t("parse error") + (position ? ` (${position[1]})` : "");
  }
  if (error.detail) values.detail = `: ${t(error.detail.key, error.detail.values)}`;
  if (lang !== "en" && typeof values.part === "string") values.part = t(values.part[0].toUpperCase() + values.part.slice(1));
  return <span translate="no">{t(error.key, values)}</span>;
}

/** A labelled value with its own copy button, for lists of results. */
export function ResultRow({ label, value, hint, mono = true, tone, children }: { label: ReactNode; value: string; hint?: ReactNode; mono?: boolean; tone?: Tone; children?: ReactNode }) {
  return (
    <div className="flex items-start gap-3 border-b px-3 py-2 last:border-b-0">
      <div className="w-28 shrink-0 pt-0.5 [overflow-wrap:anywhere] text-xs font-medium text-muted-foreground sm:w-36">{label}</div>
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            "text-sm [overflow-wrap:anywhere]",
            mono && "font-mono text-[13px]",
            tone === "error" && "text-destructive",
            tone === "ok" && "text-emerald-700 dark:text-emerald-400",
            tone === "warn" && "text-amber-700 dark:text-amber-400",
          )}
        >
          {children ?? (value === "" ? <span className="text-muted-foreground">—</span> : <bdi translate="no">{value}</bdi>)}
        </div>
        {hint ? <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div> : null}
      </div>
      <CopyButton value={value} label={`Copy ${typeof label === "string" ? label : "value"}`} className="-my-0.5 shrink-0" />
    </div>
  );
}

export function ResultList({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("overflow-hidden rounded-xl border bg-card", className)}>{children}</div>;
}

/** A row of mutually exclusive choices. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: ReactNode }[];
  label: string;
  className?: string;
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      spacing={0}
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as T);
      }}
      aria-label={label}
      className={cn("flex-wrap", className)}
    >
      {options.map((option) => (
        <ToggleGroupItem key={option.value} value={option.value} className="px-3 data-[state=on]:bg-foreground data-[state=on]:text-background data-[state=on]:hover:bg-foreground/90">
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function OptionSwitch({ label, checked, onChange, disabled }: { label: ReactNode; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Switch id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
      <Label htmlFor={id} className={cn("text-sm font-normal", disabled && "opacity-50")}>
        {label}
      </Label>
    </div>
  );
}

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  group?: string;
}

/** A labelled dropdown. */
export function Choice<T extends string>({
  label,
  value,
  onChange,
  options,
  className,
  hideLabel,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: ChoiceOption<T>[];
  className?: string;
  hideLabel?: boolean;
}) {
  const id = useId();
  const groups: { name: string | undefined; items: ChoiceOption<T>[] }[] = [];
  for (const option of options) {
    const last = groups[groups.length - 1];
    if (last && last.name === option.group) last.items.push(option);
    else groups.push({ name: option.group, items: [option] });
  }
  return (
    <div className="flex max-w-full flex-wrap items-center gap-x-2 gap-y-1">
      <Label htmlFor={id} className={cn("text-sm font-normal whitespace-nowrap text-muted-foreground", hideLabel && "sr-only")}>
        {label}
      </Label>
      <Select value={value} onValueChange={(next) => onChange(next as T)}>
        <SelectTrigger id={id} size="sm" className={cn("min-w-28", className)}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {groups.map((group, index) => (
            <SelectGroup key={group.name ?? index}>
              {group.name ? <SelectLabel>{group.name}</SelectLabel> : null}
              {group.items.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** The strip of options above a tool. */
export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-wrap items-center gap-x-5 gap-y-3", className)}>{children}</div>;
}

/** A file picker that also accepts a dropped file. The file is read locally. */
export function FileDrop({ onFile, hint, accept, busy }: { onFile: (file: File) => void; hint?: ReactNode; accept?: string; busy?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const file = e.dataTransfer.files[0];
        if (file) onFile(file);
      }}
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-8 text-center transition-colors",
        over ? "border-brand bg-brand-soft" : "border-border bg-muted/30",
      )}
    >
      <FileUp className="size-6 text-muted-foreground" aria-hidden="true" />
      <div className="text-sm">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
          Choose a file
        </Button>
        <span className="ml-2 text-muted-foreground">or drop one here</span>
      </div>
      {hint ? <p className="max-w-md text-xs text-muted-foreground">{hint}</p> : null}
      <input
        ref={input}
        type="file"
        accept={accept}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function Badge({ tone = "info", children }: { tone?: Tone | "brand"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] leading-none font-medium whitespace-nowrap",
        tone === "info" && "border-border bg-muted text-muted-foreground",
        tone === "brand" && "border-brand/30 bg-brand-soft text-brand",
        tone === "ok" && "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
        tone === "warn" && "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400",
        tone === "error" && "border-destructive/40 bg-destructive/10 text-destructive",
      )}
    >
      {children}
    </span>
  );
}

/** Two panels side by side on wide screens, stacked on narrow ones. */
export function TwoPane({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 lg:grid-cols-2">{children}</div>;
}
