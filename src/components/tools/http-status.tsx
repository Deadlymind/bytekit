"use client";

import { useMemo } from "react";
import { useTool } from "@/components/bench/bench";
import { CopyBit, Line, Pane, Panes, Remark, ResultActions } from "@/components/bench/parts";
import { rtl, t } from "@/i18n";
import { HTTP_STATUSES, type HttpStatus as Status, searchStatuses, STATUS_CLASSES } from "@/lib/bytekit/http-status";
import { useLocale } from "@/use-locale";
import own from "./tools.module.css";

/** Words that were typed keep their direction inside a sentence of the other one. */
/** What was searched for, as part of a sentence. */
export function quoted(query: string): string {
  const letters = [...query.trim()];
  const text = letters.length > 60 ? `${letters.slice(0, 60).join("")}…` : letters.join("");
  return rtl() ? `\u2068${text}\u2069` : text;
}

function Code({ code, name, spec, description, tip, unofficial }: Status) {
  useLocale();
  return (
    <li>
      <b className="print" translate="no">
        {code}
      </b>
      <div>
        <h3 translate="no">{name}</h3>
        <p>{t(description)}</p>
        {tip ? <p>{t(tip)}</p> : null}
        <small>
          {spec}
          {unofficial ? ` (${t("rare or unofficial")})` : ""}
        </small>
      </div>
      <CopyBit text={`${code} ${name}`} name={`${code} ${name}`} />
    </li>
  );
}

export default function HttpStatus() {
  const lang = useLocale();
  const { state, set } = useTool("http-status");
  const { query, family } = state;
  const { found, elsewhere } = useMemo(() => {
    const all = searchStatuses(query, lang === "en" ? undefined : t);
    const wanted = family === "all" ? all : all.filter(({ code }) => String(code).startsWith(family));
    return { found: wanted, elsewhere: all.length - wanted.length };
  }, [query, family, lang]);
  const exact = found.length === 1 ? found[0] : (found.find(({ code }) => String(code) === query.trim()) ?? null);
  const groups = [1, 2, 3, 4, 5].map((group) => ({ group, codes: found.filter(({ code }) => Math.floor(code / 100) === group) })).filter(({ codes }) => codes.length);
  return (
    <Panes single>
      <Line label="Code or words" value={query} placeholder="404, redirect, rate limit" actions={<ResultActions why="Search for one code to copy it" text={exact ? `${exact.code} ${exact.name}` : ""} />} onChange={(next) => set({ query: next })} />
      <Pane label="Codes" meta={t("{count} of {total} codes", { count: found.length, total: HTTP_STATUSES.length })}>
        {found.length ? (
          groups.map(({ group, codes }) => (
            <section key={group} className={own.codes}>
              <header>
                <h3>{t(STATUS_CLASSES[group].label)}</h3>
                <p>{t(STATUS_CLASSES[group].summary)}</p>
              </header>
              <ul>
                {codes.map((status) => (
                  <Code key={status.code} {...status} />
                ))}
              </ul>
            </section>
          ))
        ) : (
          <Remark>
            {t("No status code matches “{query}”. Try 404, 5xx or a keyword.", { query: quoted(query) })}{" "}
            {elsewhere ? (
              <button type="button" onClick={() => set({ family: "all" })}>
                {t("Look in all of them")}
              </button>
            ) : null}
          </Remark>
        )}
      </Pane>
    </Panes>
  );
}
