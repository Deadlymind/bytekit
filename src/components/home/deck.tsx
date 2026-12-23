"use client";

import { FlipVertical2, Search } from "lucide-react";
import Link from "next/link";
import { type CSSProperties, useState } from "react";
import { Holes } from "@/components/card/holes";
import { Reading } from "@/components/card/reading";
import { whole } from "@/components/say/whole";
import { plural, t } from "@/i18n";
import { FAMILIES, searchTools, type Slug, type Tool, toolHref } from "@/lib/tools";
import { useLocale } from "@/use-locale";
import s from "./deck.module.css";

function Card({ tool, turned, onTurn }: { tool: Tool; turned: boolean; onTurn: () => void }) {
  useLocale();
  const name = t(tool.name);
  return (
    <li className={s.place} data-turned={turned || undefined}>
      <div className={s.card}>
        <div className={s.face} inert={turned}>
          <Link href={toolHref(tool.slug)} className={s.open}>
            <b data-long={name.length > 26 || undefined}>{name}</b>
            <span>{whole(t(tool.summary))}</span>
          </Link>
          <Holes text={tool.punch} columns={13} digits className={s.holes} />
        </div>
        <div className={s.back} inert={!turned}>
          <Reading text={tool.punch} />
          <Link href={toolHref(tool.slug)}>{t("Open {tool}", { tool: name })}</Link>
        </div>
      </div>
      <button type="button" className={s.turn} aria-expanded={turned} aria-label={t("Turn over the card “{tool}”", { tool: name })} title={t("Turn over")} onClick={onTurn}>
        <FlipVertical2 size={19} aria-hidden="true" />
      </button>
    </li>
  );
}

/** All cards, one wallet for each family. In every wallet one card can lie on its back. */
export function Deck() {
  useLocale();
  const [query, setQuery] = useState("");
  const [turned, setTurned] = useState<Partial<Record<string, Slug>>>({});
  const found = searchTools(query, t);
  const wallets = FAMILIES.map((family) => ({ ...family, tools: found.filter((tool) => tool.family === family.id) })).filter(({ tools }) => tools.length);
  return (
    <>
      <label className={s.search}>
        <Search size={20} aria-hidden="true" />
        <span className="sr">{t("Search the deck")}</span>
        <input type="search" data-search-field value={query} placeholder={t("Search the deck")} autoComplete="off" spellCheck={false} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <p className="sr" role="status">
        {query ? plural(found.length, "{count} card found", "{count} cards found") : ""}
      </p>
      {wallets.length ? (
        <div className={s.wallets}>
          {wallets.map(({ id, label, tools }) => (
            <section key={id} data-family={id} className={s.wallet} aria-labelledby={`family-${id}`}>
              <h3 id={`family-${id}`}>{t(label)}</h3>
              <ul className={`${s.stack} on-bed`} style={{ "--cards": tools.length } as CSSProperties}>
                {tools.map((tool) => (
                  <Card key={tool.slug} tool={tool} turned={turned[id] === tool.slug} onTurn={() => setTurned((all) => ({ ...all, [id]: all[id] === tool.slug ? undefined : tool.slug }))} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <p className={s.none}>
          {t("No card is called that. Paste the text itself into the slot at the top, and the cards that fit come up.")}
        </p>
      )}
    </>
  );
}
