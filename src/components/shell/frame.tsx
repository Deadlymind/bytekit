import type { ReactNode } from "react";
import { Footer } from "./footer";
import { Header } from "./header";
import { ToolCommands } from "./tool-commands";

/** What every page has in common. */
export function Frame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <>
      <a href="#content" className="skip">
        Skip to the content
      </a>
      <Header />
      <main id="content" tabIndex={-1} className={className}>
        {children}
      </main>
      <Footer />
      <ToolCommands />
    </>
  );
}
