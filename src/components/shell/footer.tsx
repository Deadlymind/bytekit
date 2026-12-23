import Link from "next/link";
import { siteConfig } from "@/lib/site";
import s from "./shell.module.css";

export function Footer() {
  return (
    <footer className={`${s.footer} on-bed`}>
      <div className={`${s.footerInside} wrap`}>
        <div>
          <p className={s.promise}>What you paste stays in this browser.</p>
          <p className={s.small}>No account, no upload, no tracking. It works without a connection too.</p>
        </div>
        <nav aria-label="Footer" className={s.links}>
          <Link href="/privacy/">Privacy</Link>
          <Link href="/faq/">FAQ</Link>
          <a href={siteConfig.source}>Source on GitHub</a>
          <a href={siteConfig.loadout}>Part of Loadout</a>
        </nav>
      </div>
    </footer>
  );
}
