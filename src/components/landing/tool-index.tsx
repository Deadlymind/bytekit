"use client";

import { t, plural } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { ToolIcon } from "@/components/site/tool-icon";
import { CATEGORIES, TOOLS, searchTools, toolHref, toolsInCategory, type Tool } from "@/lib/tools";

const hexIndex = (tool: Tool) => `0x${(TOOLS.indexOf(tool) + 1).toString(16).toUpperCase().padStart(2, "0")}`;

function ToolCard({ tool }: { tool: Tool }) {
  return (
    <Link
      href={toolHref(tool.slug)}
      className="group relative flex h-full gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-brand/60 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand transition-colors group-hover:bg-brand group-hover:text-brand-foreground">
        <ToolIcon name={tool.icon} className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="font-heading text-[15px] font-semibold tracking-tight">{tool.name}</span>
          <span className="font-mono text-[10px] text-muted-foreground/70" aria-hidden="true">
            {hexIndex(tool)}
          </span>
        </span>
        <span className="mt-1 block text-sm leading-snug text-muted-foreground">{tool.summary}</span>
      </span>
    </Link>
  );
}

/** The searchable grid of every tool, grouped by category until you start typing. */
export function ToolIndex({ autoFocus = false }: { autoFocus?: boolean }) {
  useLocale();
  const [query, setQuery] = useState("");
  const router = useRouter();
  const results = searchTools(query, t);
  const searching = query.trim() !== "";

  return (
    <div>
      <div className="relative max-w-xl">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          type="search"
          value={query}
          autoFocus={autoFocus}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && searching && results[0]) router.push(toolHref(results[0].slug));
            if (e.key === "Escape") setQuery("");
          }}
          placeholder="Filter the tools: base64, sha256, jwt, cron…"
          aria-label="Filter the tools"
          spellCheck={false}
          autoComplete="off"
          className="h-11 w-full rounded-xl border bg-card pr-4 pl-10 text-base outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm [&::-webkit-search-cancel-button]:appearance-none"
        />
      </div>
      <p className="mt-2 text-xs text-muted-foreground" aria-live="polite" translate="no">
        {searching
          ? results.length === 0
            ? t("No tool matches “{query}”.", { query: query.trim() })
            : plural(results.length, "{count} tool matches. Press Enter to open the first.", "{count} tools match. Press Enter to open the first.")
          : t(`${TOOLS.length} tools. Press / or Ctrl K anywhere to jump to one.`)}
      </p>

      {searching ? (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {results.map((tool) => (
            <li key={tool.slug}>
              <ToolCard tool={tool} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-8 space-y-10">
          {CATEGORIES.map((category) => (
            <section key={category.id} aria-labelledby={`cat-${category.id}`}>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 id={`cat-${category.id}`} className="text-lg font-semibold">
                  {category.label}
                </h2>
                <p className="text-sm text-muted-foreground">{category.blurb}</p>
              </div>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {toolsInCategory(category.id).map((tool) => (
                  <li key={tool.slug}>
                    <ToolCard tool={tool} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
