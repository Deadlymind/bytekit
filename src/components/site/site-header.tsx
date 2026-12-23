import { LanguageMenu } from "../../app/language";
import Link from "next/link";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { navLinks } from "@/lib/site";
import { CATEGORIES, toolHref, toolsInCategory } from "@/lib/tools";
import { CommandPalette } from "./command-palette";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4 sm:px-6">
        <Logo />
        {/* On a tablet the design button needs room. Outside English the search field gives it, so that the links stay on one line. */}
        <nav className="hidden items-center gap-1 md:flex md:max-lg:[html:not([lang=en])_&]:shrink-0" aria-label="Main">
          {navLinks.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1.5 md:max-lg:[html:not([lang=en])_&]:min-w-0">
          <CommandPalette />
          <LanguageMenu />
          <ThemeToggle />
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72 overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Menu</SheetTitle>
              </SheetHeader>
              <nav className="flex flex-col gap-1 px-4 pb-6" aria-label="Mobile menu">
                {navLinks.map((l) => (
                  <SheetClose asChild key={l.href}>
                    <Link href={l.href} className="rounded-md px-3 py-2 text-sm font-medium hover:bg-muted">
                      {l.label}
                    </Link>
                  </SheetClose>
                ))}
                {CATEGORIES.map((category) => (
                  <div key={category.id} className="mt-3">
                    <div className="px-3 pb-1 font-mono text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">{category.label}</div>
                    {toolsInCategory(category.id).map((tool) => (
                      <SheetClose asChild key={tool.slug}>
                        <Link href={toolHref(tool.slug)} className="block rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
                          {tool.name}
                        </Link>
                      </SheetClose>
                    ))}
                  </div>
                ))}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
