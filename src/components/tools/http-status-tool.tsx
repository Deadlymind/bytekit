"use client";

import { useLocale } from "@/use-locale";
import { t, rtl } from "@/i18n";
import { useId, useMemo } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge, CopyButton, Notice, Segmented } from "@/components/kit/ui";
import { useToolState } from "@/components/kit/store";
import { HTTP_STATUSES, STATUS_CLASSES, searchStatuses } from "@/lib/bytekit/http-status";
import { cn } from "@/lib/utils";

type ClassFilter = "all" | "1" | "2" | "3" | "4" | "5";

const CLASS_OPTIONS: { value: ClassFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "1", label: "1xx" },
  { value: "2", label: "2xx" },
  { value: "3", label: "3xx" },
  { value: "4", label: "4xx" },
  { value: "5", label: "5xx" },
];

const CLASS_COLOURS: Record<number, string> = {
  1: "text-sky-700 dark:text-sky-400",
  2: "text-emerald-700 dark:text-emerald-400",
  3: "text-violet-700 dark:text-violet-400",
  4: "text-amber-700 dark:text-amber-400",
  5: "text-rose-700 dark:text-rose-400",
};

export default function HttpStatusTool() {
  const lang = useLocale();
  const [query, setQuery] = useToolState("query", "");
  const [filter, setFilter] = useToolState<ClassFilter>("class", "all");
  const id = useId();

  const results = useMemo(() => {
    const found = searchStatuses(query, lang === "en" ? undefined : t);
    return filter === "all" ? found : found.filter((s) => Math.floor(s.code / 100) === Number(filter));
  }, [query, filter, lang]);

  const groups = useMemo(() => {
    const byClass = new Map<number, typeof results>();
    for (const status of results) {
      const key = Math.floor(status.code / 100);
      byClass.set(key, [...(byClass.get(key) ?? []), status]);
    }
    return [...byClass.entries()].sort((a, b) => a[0] - b[0]);
  }, [results]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative max-w-md min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <label htmlFor={id} className="sr-only">
            Search status codes
          </label>
          <Input id={id} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="404, 4xx, redirect, rate limit…" autoComplete="off" spellCheck={false} className="pl-8" />
        </div>
        <Segmented label="Status class" value={filter} onChange={setFilter} options={CLASS_OPTIONS} />
        <span className="text-xs text-muted-foreground" aria-live="polite">
          {t("{count} of {total} codes", { count: results.length, total: HTTP_STATUSES.length })}
        </span>
      </div>

      {results.length === 0 ? <Notice tone="info"><span translate="no">{t("No status code matches “{query}”. Try 404, 5xx or a keyword.", { query: rtl() ? `\u2068${query}\u2069` : query })}</span></Notice> : null}

      {groups.map(([statusClass, statuses]) => (
        <section key={statusClass} aria-labelledby={`${id}-${statusClass}`}>
          <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
            <h2 id={`${id}-${statusClass}`} className={cn("font-mono text-sm font-semibold", CLASS_COLOURS[statusClass])}>
              {STATUS_CLASSES[statusClass].label}
            </h2>
            <p className="text-xs text-muted-foreground">{STATUS_CLASSES[statusClass].summary}</p>
          </div>
          <ul className="overflow-hidden rounded-xl border bg-card">
            {statuses.map((status) => (
              <li key={status.code} className="flex items-start gap-3 border-b px-3 py-2.5 last:border-b-0">
                <span className={cn("tabular w-10 shrink-0 pt-0.5 font-mono text-base font-semibold", CLASS_COLOURS[statusClass])}>{status.code}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h3 className="text-sm font-semibold" translate="no">{status.name}</h3>
                    {status.unofficial ? <Badge>rare or unofficial</Badge> : null}
                    <span className="text-xs text-muted-foreground">{status.spec}</span>
                  </div>
                  <p className="mt-0.5 text-sm text-muted-foreground">{status.description}</p>
                  {status.tip ? <p className="mt-1 text-sm">{status.tip}</p> : null}
                </div>
                <CopyButton value={`${status.code} ${status.name}`} label={`Copy ${status.code} ${status.name}`} className="shrink-0" />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
