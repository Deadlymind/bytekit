"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { CornerDownLeft, FileQuestion, House, LayoutGrid, Monitor, Moon, Search, ShieldCheck, Sun, type LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { CATEGORIES, TOOLS, searchTools, toolHref, type Tool } from "@/lib/tools";
import { cn } from "@/lib/utils";
import { ToolIcon } from "./tool-icon";

interface Entry {
  id: string;
  label: string;
  detail: string;
  group: string;
  tool?: Tool;
  icon?: LucideIcon;
  href?: string;
  theme?: "light" | "dark" | "system";
  keywords: string;
}

const PAGES: Entry[] = [
  { id: "page-home", label: "Home", detail: "The ByteKit start page", group: "Pages", icon: House, href: "/", keywords: "home start landing" },
  { id: "page-tools", label: "All tools", detail: "The full tool index", group: "Pages", icon: LayoutGrid, href: "/tools/", keywords: "all tools index list" },
  { id: "page-faq", label: "FAQ", detail: "Common questions", group: "Pages", icon: FileQuestion, href: "/faq/", keywords: "faq help questions" },
  { id: "page-privacy", label: "Privacy", detail: "What happens to your data", group: "Pages", icon: ShieldCheck, href: "/privacy/", keywords: "privacy policy data" },
  { id: "theme-light", label: "Light theme", detail: "Switch appearance", group: "Appearance", icon: Sun, theme: "light", keywords: "theme light mode appearance" },
  { id: "theme-dark", label: "Dark theme", detail: "Switch appearance", group: "Appearance", icon: Moon, theme: "dark", keywords: "theme dark mode appearance night" },
  { id: "theme-system", label: "System theme", detail: "Follow the device setting", group: "Appearance", icon: Monitor, theme: "system", keywords: "theme system auto appearance" },
];

const CATEGORY_LABEL = new Map(CATEGORIES.map((c) => [c.id as string, c.label]));

function toolEntry(tool: Tool): Entry {
  return { id: `tool-${tool.slug}`, label: tool.name, detail: tool.summary, group: CATEGORY_LABEL.get(tool.category) ?? "Tools", tool, href: toolHref(tool.slug), keywords: "" };
}

function findEntries(query: string): Entry[] {
  const q = query.trim().toLowerCase();
  if (q === "") return [...TOOLS.map(toolEntry), ...PAGES];
  const words = q.split(/\s+/);
  const pages = PAGES.filter((p) => words.every((w) => `${p.label} ${p.keywords} ${t(p.label)} ${t(p.detail)}`.toLowerCase().includes(w)));
  return [...searchTools(query, t).map((tool) => ({ ...toolEntry(tool), group: "Tools" })), ...pages];
}

export function CommandPalette({ className }: { className?: string }) {
  useLocale();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const router = useRouter();
  const { setTheme } = useTheme();
  const listId = useId();

  const entries = findEntries(query);
  const index = entries.length === 0 ? -1 : Math.min(active, entries.length - 1);

  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (next) {
      setQuery("");
      setActive(0);
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
        setQuery("");
        setActive(0);
      } else if (event.key === "/" && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        setOpen(true);
        setQuery("");
        setActive(0);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open || index < 0) return;
    document.getElementById(`${listId}-${index}`)?.scrollIntoView({ block: "nearest" });
  }, [open, index, listId]);

  const run = (entry: Entry | undefined) => {
    if (!entry) return;
    if (entry.theme) setTheme(entry.theme);
    else if (entry.href) router.push(entry.href);
    setOpen(false);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (entries.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index + 1) % entries.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index - 1 + entries.length) % entries.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActive(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActive(entries.length - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      run(entries[index]);
    }
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label="Search tools"
          className={cn(
            "flex size-8 items-center justify-center gap-2 rounded-lg text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:h-8 md:w-56 md:justify-start md:border md:bg-background md:px-2.5 md:hover:border-foreground/30 md:hover:bg-background",
            // Outside English this field gives room to the links on a tablet: see site-header.tsx.
            "md:max-lg:[html:not([lang=en])_&]:min-w-8 md:max-lg:[html:not([lang=en])_&]:px-[7px]",
            className,
          )}
        >
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <span className="hidden flex-1 text-left md:inline md:max-lg:[html:not([lang=en])_&]:truncate">Search tools…</span>
          <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium md:inline md:max-lg:[html:not([lang=en])_&]:hidden">Ctrl K</kbd>
        </button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="top-[12%] max-w-[calc(100%-2rem)] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogTitle className="sr-only">Search tools</DialogTitle>
        <DialogDescription className="sr-only">Type to filter the tools, then press Enter to open one.</DialogDescription>
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            autoFocus
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={index >= 0 ? `${listId}-${index}` : undefined}
            aria-autocomplete="list"
            aria-label="Search tools"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search tools: base64, jwt, sha256, cron…"
            spellCheck={false}
            autoComplete="off"
            className="h-12 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm"
          />
          <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">Esc</kbd>
        </div>
        <div id={listId} role="listbox" aria-label="Results" className="max-h-[min(60vh,26rem)] overflow-y-auto p-1.5">
          {entries.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">No tool matches “<bdi translate="no">{query}</bdi>”.</p>
          ) : (
            entries.map((entry, i) => {
              const heading = i === 0 || entries[i - 1].group !== entry.group ? entry.group : null;
              const Icon = entry.icon;
              return (
                <div key={entry.id}>
                  {heading ? <div className="px-2.5 pt-2.5 pb-1 font-mono text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">{heading}</div> : null}
                  <div
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === index}
                    onMouseMove={() => i !== index && setActive(i)}
                    onClick={() => run(entry)}
                    className={cn("flex cursor-pointer items-center gap-3 rounded-md px-2.5 py-2", i === index ? "bg-accent text-accent-foreground" : "")}
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md border bg-background text-brand">
                      {entry.tool ? <ToolIcon name={entry.tool.icon} className="size-4" /> : Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{entry.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">{entry.detail}</span>
                    </span>
                    {i === index ? <CornerDownLeft className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" /> : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
        <div className="flex items-center gap-4 border-t px-3 py-2 text-[11px] text-muted-foreground">
          <span>
            <kbd className="font-mono">↑↓</kbd> move
          </span>
          <span>
            <kbd className="font-mono">Enter</kbd> open
          </span>
          <span className="ml-auto">
            <kbd className="font-mono">/</kbd> or <kbd className="font-mono">Ctrl K</kbd> from anywhere
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
