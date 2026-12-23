"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { ButtonLink } from "@/components/ui/button";
import { t } from "@/i18n";
import { cardDrawing } from "@/lib/punch";
import { searchTools, type Tool, toolHref } from "@/lib/tools";
import { useLocale } from "@/use-locale";
import s from "./pages.module.css";

const never = () => () => undefined;
const drawing = { stock: "var(--stock)", ink: "var(--ink)", line: "var(--red-on-stock)", hole: "var(--hole)" };

/** Tools whose name shares a word with the address that does not exist. */
function guesses(path: string): Tool[] {
  const words = path
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 2 && !["tools", "tool", "html", "index"].includes(word));
  return [...new Set(words.flatMap((word) => searchTools(word, t).slice(0, 3)))].slice(0, 3);
}

/** A broken address shows the way it came. */
function readable(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}

/** The address that was asked for, punched into a card that no machine can file. */
export function Lost() {
  useLocale();
  const path = useSyncExternalStore(
    never,
    () => readable(window.location.pathname),
    () => "",
  );
  const meant = guesses(path);
  return (
    <div className={s.lost}>
      <div className={s.lostCard} data-family="hash" aria-hidden="true" data-user-content="" dangerouslySetInnerHTML={{ __html: cardDrawing(path || "404", drawing) }} />
      <h1>{t("This page could not be found")}</h1>
      <p>{t("The link may be broken, or the page may have moved.")}</p>
      {meant.length ? (
        <>
          <h2>{t("Perhaps you were looking for")}</h2>
          <ul>
            {meant.map((tool) => (
              <li key={tool.slug}>
                <Link href={toolHref(tool.slug)}>{t(tool.title)}</Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <p className={s.ways}>
        <ButtonLink kind="main" href="/">
          {t("Home")}
        </ButtonLink>
        <ButtonLink kind="plain" href="/tools/">
          {t("Browse the tools")}
        </ButtonLink>
      </p>
    </div>
  );
}
