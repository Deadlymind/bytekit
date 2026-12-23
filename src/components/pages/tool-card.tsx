"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Holes } from "@/components/card/holes";
import { whole } from "@/components/say/whole";
import { t } from "@/i18n";
import { type Tool, toolHref } from "@/lib/tools";
import { useLocale } from "@/use-locale";
import s from "./pages.module.css";

/** A card that lies open: its name, what it does, and the holes that spell the name. */
export function ToolCard({ tool, children }: { tool: Tool; children?: ReactNode }) {
  useLocale();
  return (
    <li className={s.card} data-family={tool.family}>
      <Holes text={tool.punch} columns={13} className={s.holes} />
      <Link href={toolHref(tool.slug)}>
        <b>{t(tool.name)}</b>
        <span>{whole(t(tool.summary))}</span>
      </Link>
      {children}
    </li>
  );
}
