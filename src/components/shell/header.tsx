"use client";

import { Menu as Lines } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LanguageMenu } from "@/app/language";
import { Menu } from "@/components/ui/menu";
import { DesignSwitch } from "@/design/DesignSwitch";
import { t } from "@/i18n";
import { LoadoutButton, PaletteButton } from "@/kit";
import { navLinks, siteConfig } from "@/lib/site";
import { useLocale } from "@/use-locale";
import { Mark } from "./logo";
import s from "./shell.module.css";
import { ThemeButton } from "./theme-button";

export function Header() {
  useLocale();
  const path = usePathname();
  const here = (href: string) => (path === href ? "page" : undefined);
  return (
    <header className={`${s.header} wrap`}>
      <Link href="/" className={s.brand} aria-current={path === "/" ? "page" : undefined}>
        <Mark />
        <span translate="no">{siteConfig.name}</span>
      </Link>
      <nav aria-label={t("Main")} className={s.nav}>
        {navLinks.map((link) => (
          <Link key={link.href} href={link.href} aria-current={here(link.href)}>
            {t(link.label)}
          </Link>
        ))}
      </nav>
      <div className={s.right}>
        <PaletteButton className={s.palette} />
        <DesignSwitch here="new" />
        <LanguageMenu />
        <ThemeButton />
        <div className={s.pages}>
          <Menu kind="quiet" caret={false} className={s.iconButton} name={t("Menu")} title={t("Menu")} label={<Lines size={22} aria-hidden="true" />}>
            {(close) => (
              <>
                {navLinks.map((link) => (
                  <Link key={link.href} href={link.href} aria-current={here(link.href)} onClick={close}>
                    {t(link.label)}
                  </Link>
                ))}
                <DesignSwitch here="new" row />
              </>
            )}
          </Menu>
        </div>
        <LoadoutButton />
      </div>
    </header>
  );
}
