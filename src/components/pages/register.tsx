"use client";

import { Search, Star } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toggleStar, useRecent, useStars } from "@/components/bench/store";
import { Button } from "@/components/ui/button";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { FAMILIES, getTool, searchTools, type Slug, toolHref } from "@/lib/tools";
import { useLocale } from "@/use-locale";
import s from "./pages.module.css";
import { ToolCard } from "./tool-card";

/** The edges of some cards. The row keeps its place when it is empty, so nothing moves when the list is read. */
function Edges({ title, slugs, empty }: { title: string; slugs: Slug[]; empty: string }) {
  useLocale();
  return (
    <div className={s.edges}>
      <h2>{t(title)}</h2>
      {slugs.length ? (
        <ul>
          {slugs.map((slug) => (
            <li key={slug} data-family={getTool(slug).family}>
              <Link href={toolHref(slug)}>{t(getTool(slug).name)}</Link>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t(empty)}</p>
      )}
    </div>
  );
}

/** Every card, laid out on the table by family, with a search and the ones people use most. */
export function Register() {
  useLocale();
  const [query, setQuery] = useState("");
  const stars = useStars();
  const recent = useRecent();
  const found = searchTools(query, t);
  const families = FAMILIES.map((family) => ({ ...family, tools: found.filter((tool) => tool.family === family.id) })).filter(({ tools }) => tools.length);
  const star = (slug: Slug) => {
    if (!toggleStar(slug)) toast.error(t("This browser does not store anything, so favourites are gone when you leave."), { id: "star" });
  };
  return (
    <>
      <div className={s.shelf}>
        <label className={s.search}>
          <Search size={20} aria-hidden="true" />
          <span className="sr">{t("Search the tools")}</span>
          <input type="search" data-search-field value={query} placeholder={t("Search the tools")} autoComplete="off" spellCheck={false} onChange={(event) => setQuery(event.target.value)} />
        </label>
        <Edges title="Favourites" slugs={stars} empty="Press the star on a card, and it stays here." />
        <Edges title="Last used" slugs={recent} empty="The tools you open show up here." />
        <p className="sr" role="status">
          {query ? plural(found.length, "{count} tool found", "{count} tools found") : ""}
        </p>
      </div>
      {families.map(({ id, label, tools }) => (
        <section key={id} className={s.family} data-family={id} aria-labelledby={`family-${id}`}>
          <h2 id={`family-${id}`}>{t(label)}</h2>
          <ul className={s.cards}>
            {tools.map((tool) => {
              const starred = stars.includes(tool.slug);
              return (
                <ToolCard key={tool.slug} tool={tool}>
                  <Button kind="quiet" bare icon={Star} className={s.star} aria-pressed={starred} onClick={() => star(tool.slug)}>
                    {starred ? t("Remove “{tool}” from the favourites", { tool: t(tool.name) }) : t("Add “{tool}” to the favourites", { tool: t(tool.name) })}
                  </Button>
                </ToolCard>
              );
            })}
          </ul>
        </section>
      ))}
      {families.length ? null : (
        <p className={s.none}>
          {t("No tool is called that.")} <Link href="/">{t("Paste the text itself, and ByteKit finds the tool")}</Link>
        </p>
      )}
    </>
  );
}
