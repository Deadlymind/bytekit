"use client";

import { useMemo } from "react";
import { useTool } from "@/components/bench/bench";
import { Output, Panes, Remark, Writing } from "@/components/bench/parts";
import { useStep } from "@/components/bench/use-outcome";
import { errorText } from "@/components/say/said";
import { plural, t } from "@/i18n";
import { run } from "@/lib/bench/run/json";
import { JsonError, readJson } from "@/lib/bytekit/json";
import { useLocale } from "@/use-locale";

const kinds = { object: "An object", list: "A list", text: "A text", number: "A number", word: "One word" } as const;

export default function Json() {
  const lang = useLocale();
  const { state, set } = useTool("json");
  const { result, error, pending } = useStep(run, state);
  const text = result?.text ?? "";
  const facts = useMemo(() => (text ? readJson(text).facts : null), [text]);
  const place = error instanceof JsonError ? error : null;
  return (
    <Panes>
      <Writing
        label="JSON"
        value={state.input}
        placeholder='Paste JSON such as {"deck": "nine", "cards": [29, 80]}'
        error={error ? `${errorText(error)}${place ? ` ${t("Line {line}, column {column}.", { line: place.line, column: place.column })}` : ""}` : null}
        errorAt={place?.at}
        onChange={(input) => set({ input })}
      />
      <Output label={state.indent === "none" ? "On one line" : "Formatted"} text={text} pending={pending} file={{ name: "formatted", ending: "json", type: "application/json" }} waiting={error ? "The result appears here as soon as the text on the other side is valid JSON." : "The result appears here."}>
        {facts?.repeated.length ? (
          <Remark level="warn">{t("These keys appear twice in the same object, and most programs only see the last one: {keys}", { keys: facts.repeated.slice(0, 8).join(", ") })}</Remark>
        ) : null}
        {facts ? (
          <Remark level="good">
            {new Intl.ListFormat(lang, { type: "unit" }).format([
              t(kinds[facts.kind]),
              ...(facts.kind === "object" || facts.kind === "list" ? [plural(facts.size, "{count} entry", "{count} entries")] : []),
              plural(facts.values, "{count} value", "{count} values"),
              ...(facts.depth ? [plural(facts.depth, "{count} level deep", "{count} levels deep")] : []),
            ])}
          </Remark>
        ) : null}
      </Output>
    </Panes>
  );
}
