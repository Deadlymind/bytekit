"use client";

import { useRouter } from "next/navigation";
import { t } from "@/i18n";
import { useCommands } from "@/kit";
import { getTool, SLUGS, toolHref } from "@/lib/tools";
import { useLocale } from "@/use-locale";

/** Every tool in the command palette, also under the other words people know it by. */
export function ToolCommands() {
  useLocale();
  const router = useRouter();
  useCommands(
    SLUGS.map((slug) => {
      const { name, title, keywords, punch } = getTool(slug);
      return { id: `tool-${slug}`, title: t(name), group: t("Tools"), also: [punch, title, t(title), ...keywords].join(" "), run: () => router.push(toolHref(slug)) };
    }),
  );
  return null;
}
