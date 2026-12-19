import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { CATEGORIES, toolHref, toolsInCategory } from "@/lib/tools";
import { LogoMark } from "./logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/60">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <nav className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-5" aria-label="All tools">
          {CATEGORIES.map((category) => (
            <div key={category.id}>
              <div className="font-mono text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{category.label}</div>
              <ul className="mt-2 space-y-1.5 text-sm">
                {toolsInCategory(category.id).map((tool) => (
                  <li key={tool.slug}>
                    <Link href={toolHref(tool.slug)} className="text-muted-foreground hover:text-foreground">
                      {tool.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="mt-10 flex flex-col gap-4 border-t border-border/60 pt-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 font-heading font-semibold">
              <LogoMark className="size-6" /> ByteKit
            </div>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <ShieldCheck className="size-4 shrink-0 text-brand" aria-hidden="true" /> Free, private, and processed entirely in your browser.
            </p>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground" aria-label="Footer">
            <Link href="/tools/" className="hover:text-foreground">All tools</Link>
            <Link href="/faq/" className="hover:text-foreground">FAQ</Link>
            <Link href="/privacy/" className="hover:text-foreground">Privacy</Link>
            <a href="/sitemap.xml" className="hover:text-foreground">Sitemap</a>
            <a href="https://deadlymind.com/loadout" className="hover:text-foreground">More free tools</a>
            <a href="https://github.com/Deadlymind/bytekit" className="hover:text-foreground">Source on GitHub</a>
          </nav>
        </div>
      </div>
    </footer>
  );
}
