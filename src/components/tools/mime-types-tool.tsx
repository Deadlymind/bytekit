"use client";

import { useLocale } from "@/use-locale";
import { t, rtl } from "@/i18n";
import { useId, useMemo } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge, Choice, CopyButton, Notice, ResultList, ResultRow } from "@/components/kit/ui";
import { useToolState } from "@/components/kit/store";
import { MIME_TYPES, contentTypeHeader, mimeForExtension, mimeForType, searchMime, type MimeEntry } from "@/lib/bytekit/mime";

const CATEGORIES = ["all", ...Array.from(new Set(MIME_TYPES.map((m) => m.category))).sort()];
const CATEGORY_OPTIONS = CATEGORIES.map((c) => ({ value: c, label: c === "all" ? "All categories" : c[0].toUpperCase() + c.slice(1) }));

export default function MimeTypesTool() {
  const lang = useLocale();
  const [query, setQuery] = useToolState("query", "");
  const [category, setCategory] = useToolState("category", "all");
  const id = useId();

  const exact: MimeEntry | undefined = useMemo(() => {
    const q = query.trim();
    if (q === "") return undefined;
    if (q.includes("/")) return mimeForType(q);
    return mimeForExtension(q);
  }, [query]);

  const results = useMemo(() => {
    const found = searchMime(query, lang === "en" ? undefined : t);
    // A file name such as photo.JPG is matched by its extension, which the word search does not see.
    const all = exact && !found.includes(exact) ? [exact, ...found] : found;
    return category === "all" ? all : all.filter((m) => m.category === category);
  }, [query, category, exact, lang]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative max-w-md min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <label htmlFor={id} className="sr-only">
            Search MIME types
          </label>
          <Input id={id} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder=".webp, photo.jpg, application/json, font…" autoComplete="off" spellCheck={false} className="pl-8" />
        </div>
        <Choice label="Category" hideLabel value={category} onChange={setCategory} options={CATEGORY_OPTIONS} className="min-w-40" />
        <span className="text-xs text-muted-foreground" aria-live="polite">
          {t("{count} of {total} types", { count: results.length, total: MIME_TYPES.length })}
        </span>
      </div>

      {exact ? (
        <ResultList>
          <ResultRow label="Media type" value={exact.type} hint={exact.label} />
          <ResultRow label="Extensions" value={exact.extensions.map((e) => `.${e}`).join("  ")} />
          <ResultRow label="Content-Type header" value={`Content-Type: ${contentTypeHeader(exact)}`} />
          <ResultRow label="Compress it?" value={t(exact.compressible ? "Yes: gzip or Brotli helps" : "No: it is already compressed or binary")} mono={false} hint={exact.note} />
        </ResultList>
      ) : null}

      {results.length === 0 ? (
        <Notice tone="info"><span translate="no">{t("Nothing matches “{query}”. Unknown binary data is conventionally served as application/octet-stream.", { query: rtl() ? `\u2068${query}\u2069` : query })}</span></Notice>
      ) : (
        <div className="relative overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="border-b text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Media type</th>
                <th scope="col" className="px-3 py-2 font-medium">Extensions</th>
                <th scope="col" className="px-3 py-2 font-medium">What it is</th>
                <th scope="col" className="w-10 px-3 py-2">
                  <span className="sr-only">Copy</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {results.map((entry) => (
                <tr key={entry.type} className="border-b align-top last:border-b-0">
                  <td className="px-3 py-2 font-mono text-[13px] break-all">{entry.type}</td>
                  <td className="px-3 py-2 font-mono text-[13px] text-muted-foreground">{entry.extensions.map((e) => `.${e}`).join(" ")}</td>
                  <td className="px-3 py-2">
                    <span>{entry.label}</span>
                    <span className="ml-2 inline-flex gap-1 align-middle">
                      <Badge>{entry.category}</Badge>
                      {entry.compressible ? <Badge tone="brand">compressible</Badge> : null}
                    </span>
                    {entry.note ? <p className="mt-0.5 text-xs text-muted-foreground">{entry.note}</p> : null}
                  </td>
                  <td className="px-3 py-1.5">
                    <CopyButton value={entry.type} label={`Copy ${entry.type}`} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
