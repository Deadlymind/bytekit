"use client";

import { useMemo } from "react";
import { useTool } from "@/components/bench/bench";
import { Pane, Panes, Remark, Remarks, ResultActions, Writing } from "@/components/bench/parts";
import { attempt } from "@/components/bench/use-outcome";
import { errorText, inWords } from "@/components/say/said";
import { plural, t } from "@/i18n";
import { type HeaderReading, readHeaders } from "@/lib/bytekit/headers";
import { useLocale } from "@/use-locale";
import own from "./tools.module.css";

/** So many headers are explained on the page. Copy and Save take all of them. */
const MOST = 200;

/** The explanation as plain text, for a ticket or a review. */
const report = (headers: HeaderReading[], lang: string): string =>
  headers
    .map(({ name, value, says, parts, notes }) =>
      [value ? `${name}: ${value}` : name, `  ${inWords(says, lang)}`, ...parts.map((part) => `  - ${[part.name, part.value].filter(Boolean).join("=")}: ${inWords(part.says, lang)}`), ...notes.map((note) => `  ! ${inWords(note.says, lang)}`)].join("\n"),
    )
    .join("\n\n");

export default function HttpHeaders() {
  const lang = useLocale();
  const { state, set } = useTool("http-headers");
  const { result, error } = useMemo(() => attempt(() => (state.input.trim() ? readHeaders(state.input) : null)), [state.input]);
  const headers = result?.headers ?? [];
  const count = headers.filter(({ opens }) => !opens).length;
  const doubts = headers.reduce((sum, { parts, notes }) => sum + [...parts, ...notes].filter(({ level }) => level === "warn" || level === "bad").length, 0);
  return (
    <Panes lean>
      <Writing stay label="Headers" value={state.input} placeholder="Paste the headers of an answer, or a single one such as Cache-Control: no-store" error={error ? errorText(error) : null} onChange={(input) => set({ input })}>
        {result?.ignored.length ? <Remark level="warn">{t("These lines are not headers and were left out: {lines}", { lines: result.ignored.slice(0, 4).join(" / ") })}</Remark> : null}
      </Writing>
      <Pane
        label="What they say"
        meta={headers.length > MOST ? t("the first {limit} of {total}", { limit: MOST, total: headers.length }) : doubts ? plural(doubts, "{count} thing to look at", "{count} things to look at") : count ? plural(count, "{count} header", "{count} headers") : undefined}
        actions={<ResultActions text={report(headers, lang)} file={{ name: "headers", ending: "txt" }} />}
      >
        {headers.length ? (
          <ul className={own.headers}>
            {headers.slice(0, MOST).map(({ name, value, says, parts, notes }, index) => (
              // The same header may come several times.
              <li key={index}>
                <h3 translate="no" dir="ltr">
                  {name}
                </h3>
                <p>{inWords(says, lang)}</p>
                {parts.length ? (
                  <dl>
                    {parts.map((part, at) => (
                      <div key={at} data-level={part.level}>
                        <dt data-user-content="" translate="no" dir="ltr">
                          {part.name}
                          {part.value ? <span>{part.value}</span> : null}
                        </dt>
                        <dd>{inWords(part.says, lang)}</dd>
                      </div>
                    ))}
                  </dl>
                ) : value ? (
                  <p className={own.raw} data-user-content="" translate="no" dir="ltr">
                    {value}
                  </p>
                ) : null}
                <Remarks notes={notes} />
              </li>
            ))}
          </ul>
        ) : (
          <p className={own.empty}>{error ? t("The explanation appears here as soon as a header can be read.") : t("The explanation appears here.")}</p>
        )}
      </Pane>
    </Panes>
  );
}
