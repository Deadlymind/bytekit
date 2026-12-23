"use client";

import { useMemo } from "react";
import { useTool } from "@/components/bench/bench";
import s from "@/components/bench/bench.module.css";
import { Converter } from "@/components/bench/converter";
import { Pane } from "@/components/bench/parts";
import { whole } from "@/components/say/whole";
import { t } from "@/i18n";
import { run } from "@/lib/bench/run/unicode-escape";
import { characters } from "@/lib/bytekit/display";
import { describeCodePoints } from "@/lib/bytekit/unicode";
import own from "./tools.module.css";

const MOST = 120;

/** One line for each character: its number, its bytes and what kind it is. */
function Letters({ text }: { text: string }) {
  const rows = useMemo(() => describeCodePoints(text, MOST), [text]);
  const total = useMemo(() => [...text].length, [text]);
  if (!rows.length) return null;
  return (
    <Pane wide label="Character by character" meta={total > MOST ? t("the first {limit} of {total}", { limit: MOST, total }) : characters(total)}>
      <div className={s.scroll} tabIndex={0} role="group" aria-label={t("Character by character")}>
        <table className={`${s.table} ${own.letters}`}>
          <thead>
            <tr>
              <th scope="col">{t("Character")}</th>
              <th scope="col">{t("Code point")}</th>
              <th scope="col">{whole(t("UTF-8 bytes"))}</th>
              <th scope="col">{whole(t("UTF-16 units"))}</th>
              <th scope="col">{t("Kind")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ char, codePoint, notation, utf8, utf16, category }, index) => (
              // A text may hold the same character many times.
              <tr key={index}>
                <td translate="no">{/^\s$/.test(char) || codePoint < 32 || (codePoint >= 127 && codePoint < 160) ? "\u00a0" : char}</td>
                <td translate="no">{notation}</td>
                <td translate="no">{utf8}</td>
                <td translate="no">{utf16}</td>
                <td>{t(category)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Pane>
  );
}

const back = { "utf8-hex": "utf-8", "utf16-hex": "utf-16" } as const;

export default function UnicodeEscape() {
  const { state } = useTool("unicode-escape");
  const encode = state.mode === "encode";
  const { format } = state;
  // CSS escapes read like any other text, so there is no way back from them.
  const turn = !encode ? { mode: "encode" as const } : format === "css" ? null : { mode: "decode" as const, decodeAs: format in back ? back[format as keyof typeof back] : ("escapes" as const) };
  return (
    <Converter
      slug="unicode-escape"
      run={run}
      input={encode ? "Text" : "Escaped"}
      output={encode ? "Escaped" : "Text"}
      placeholder={encode ? "Type or paste a text" : state.decodeAs === "escapes" ? "Paste a text with \\uXXXX, \\u{…}, \\xXX or U+XXXX in it" : "Paste hexadecimal digits with spaces or commas between them"}
      file={{ name: encode ? "escaped" : "text", ending: "txt" }}
      turn={turn}
      more={(result) => <Letters text={encode ? state.input : result} />}
    />
  );
}
