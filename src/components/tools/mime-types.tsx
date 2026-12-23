"use client";

import { useMemo } from "react";
import { useTool } from "@/components/bench/bench";
import s from "@/components/bench/bench.module.css";
import { CopyBit, Facts, Line, Pane, Panes, Remark, ResultActions } from "@/components/bench/parts";
import { loose } from "@/components/say/loose";
import { t } from "@/i18n";
import { contentTypeHeader, MIME_TYPES, mimeForExtension, mimeForType, searchMime } from "@/lib/bytekit/mime";
import { useLocale } from "@/use-locale";
import { quoted } from "./http-status";
import own from "./tools.module.css";

export default function MimeTypes() {
  const lang = useLocale();
  const { state, set } = useTool("mime-types");
  const { query, category } = state;
  const exact = useMemo(() => {
    const wanted = query.trim();
    return wanted ? (wanted.includes("/") ? mimeForType(wanted) : mimeForExtension(wanted)) : undefined;
  }, [query]);
  const { found, elsewhere } = useMemo(() => {
    const matches = searchMime(query, lang === "en" ? undefined : t);
    // A file name such as photo.JPG is matched by its extension, which the word search does not see.
    const all = exact && !matches.includes(exact) ? [exact, ...matches] : matches;
    const wanted = category === "all" ? all : all.filter((entry) => entry.category === category);
    return { found: wanted, elsewhere: all.length - wanted.length };
  }, [query, category, exact, lang]);
  const endings = (extensions: string[]) => extensions.map((ending) => `.${ending}`).join(" ");
  return (
    <Panes single>
      <Line label="Ending, file name or type" value={query} placeholder="photo.webp, .csv, application/json, font" actions={<ResultActions why="Search for one type to copy it" text={exact?.type ?? ""} />} onChange={(next) => set({ query: next })}>
        {exact ? (
          <Facts
            facts={[
              { label: "Media type", value: exact.type, hint: t(exact.label) },
              { label: "File name extensions", value: endings(exact.extensions) },
              { label: "Content-Type header", value: `Content-Type: ${contentTypeHeader(exact)}` },
              { label: "Compress it?", value: t(exact.compressible ? "Yes: gzip or Brotli helps" : "No: it is already compressed or binary"), words: true, copies: false, hint: exact.note ? t(exact.note) : undefined },
            ]}
          />
        ) : null}
      </Line>
      <Pane label="Types" meta={t("{count} of {total} types", { count: found.length, total: MIME_TYPES.length })}>
        {found.length ? (
          <div className={s.scroll} tabIndex={0} role="group" aria-label={t("Types")}>
            <table className={`${s.table} ${own.types}`}>
              <thead>
                <tr>
                  <th scope="col">{t("Media type")}</th>
                  <th scope="col">{t("Extensions")}</th>
                  <th scope="col">{t("What it is")}</th>
                  <th scope="col">
                    <span className="sr">{t("Copy")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {found.map(({ type, extensions, label, note }) => (
                  <tr key={type}>
                    <th scope="row" className="print" translate="no" dir="ltr">
                      {loose(type)}
                    </th>
                    <td className="print" translate="no" dir="ltr">
                      {endings(extensions)}
                    </td>
                    <td>
                      {t(label)}
                      {note ? <small>{t(note)}</small> : null}
                    </td>
                    <td>
                      <CopyBit text={type} name={type} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Remark>
            {t("Nothing matches “{query}”. Unknown binary data is conventionally served as application/octet-stream.", { query: quoted(query) })}{" "}
            {elsewhere ? (
              <button type="button" onClick={() => set({ category: "all" })}>
                {t("Look in all of them")}
              </button>
            ) : null}
          </Remark>
        )}
      </Pane>
    </Panes>
  );
}
