"use client";

import { type ClipboardEvent, useDeferredValue, useMemo } from "react";
import { useBench, useTool } from "@/components/bench/bench";
import s from "@/components/bench/bench.module.css";
import { type Fact, FileCard, Facts, Pane, Panes, Remark, ResultActions, Writing } from "@/components/bench/parts";
import { useStep } from "@/components/bench/use-outcome";
import { Button } from "@/components/ui/button";
import { plural, t } from "@/i18n";
import { run } from "@/lib/bench/run/text-inspector";
import { byteCount, characters } from "@/lib/bytekit/display";
import { convertLineEndings, ENCODING_LABELS, inspectBytes, inspectText, LINE_ENDING_LABELS, type TextInspection, type VisibleToken, visualize } from "@/lib/bytekit/inspect";
import { useLocale } from "@/use-locale";
import own from "./tools.module.css";

/** The English names of characters stay in the tests; here they follow the language of the page. */
const titleOf = (title: string) => title.replace(/^(U\+[0-9A-F]+ )?(.+)$/, (_, code: string | undefined, name: string) => (code ?? "") + t(name));

function Visible({ text }: { text: string }) {
  const lang = useLocale();
  const { lines, shown } = useMemo(() => {
    const seen = visualize(text);
    // A text that ends with a line break has no further line to show.
    return { ...seen, lines: seen.lines.length > 1 && seen.lines.at(-1)?.length === 0 ? seen.lines.slice(0, -1) : seen.lines };
  }, [text]);
  const mark = (token: VisibleToken, index: number) =>
    token.type === "text" ? (
      token.value
    ) : (
      <span key={index} className={own.sign} data-kind={token.kind} title={titleOf(token.title)}>
        {token.label}
      </span>
    );
  return (
    <>
      <div className={own.visible} tabIndex={0} role="group" aria-label={t("The text with every hidden character shown")}>
        {text ? (
          <ol translate="no" dir="ltr">
            {lines.map((line, index) => (
              <li key={index}>{line.map(mark)}</li>
            ))}
          </ol>
        ) : (
          <p>{t("The text appears here with its spaces, line ends and hidden characters.")}</p>
        )}
      </div>
      {shown < text.length ? <Remark>{t("Here you see the first {count} characters. Copy and Save take all of them.", { count: shown.toLocaleString(lang) })}</Remark> : null}
    </>
  );
}

const listed = (parts: (string | false)[]) => parts.filter(Boolean).join(", ");

function findings(report: TextInspection, file: ReturnType<typeof inspectBytes> | null, lang: string): Fact[] {
  const { lineEnding, lf, crlf, cr, tabIndentedLines: tabs, spaceIndentedLines: spaces, mixedIndentLines: both, trailingWhitespaceLines: trailing } = report;
  return [
    ...(file
      ? [
          {
            label: "Encoding",
            value: t(ENCODING_LABELS[file.encoding]),
            words: true,
            level: file.encoding === "windows-1252" || file.encoding === "binary" ? ("warn" as const) : undefined,
            hint: file.confidence === "certain" ? t("Certain.") : file.confidence === "likely" ? t("Very likely, judging by the bytes.") : t("A guess: encodings with one byte for each character cannot be told apart for sure."),
          },
        ]
      : []),
    {
      label: "Line endings",
      value: lineEnding === "none" ? t("No line breaks") : lineEnding === "mixed" ? t("Mixed") : t(LINE_ENDING_LABELS[lineEnding]),
      words: true,
      level: lineEnding === "mixed" ? "warn" : undefined,
      hint: lineEnding === "mixed" ? listed([lf > 0 && `${lf} LF`, crlf > 0 && `${crlf} CRLF`, cr > 0 && `${cr} CR`]) : undefined,
    },
    {
      label: "Byte order mark",
      value: report.hasBom ? (file?.bom ? `${file.bom.name} (${file.bom.bytes})` : t("Yes (U+FEFF at the start)")) : t("None"),
      words: true,
      level: report.hasBom ? "warn" : undefined,
      hint: report.hasBom ? t("Nobody sees it, but it breaks the first line of scripts, JSON files and CSV headers.") : undefined,
    },
    { label: "Trailing whitespace", value: trailing ? plural(trailing, "On {count} line", "On {count} lines") : t("None"), words: true, level: trailing ? "warn" : undefined },
    { label: "Line break at the end", value: report.endsWithNewline ? t("Yes") : t("No"), words: true, hint: report.endsWithNewline ? undefined : t("Many Unix tools expect the last line to end with one.") },
    {
      label: "Indentation",
      value: tabs + spaces + both === 0 ? t("No indented lines") : listed([tabs > 0 && t("{count} with tabs", { count: tabs }), spaces > 0 && t("{count} with spaces", { count: spaces }), both > 0 && t("{count} mixing both", { count: both })]),
      words: true,
      level: both > 0 || (tabs > 0 && spaces > 0) ? "warn" : undefined,
    },
    { label: "Size", value: listed([characters(report.characters), byteCount(file?.size ?? report.utf8Bytes)]), words: true, hint: file ? t("As it lies on the disk.") : t("As UTF-8.") },
    { label: "Lines", value: report.lines.toLocaleString(lang), words: true, hint: plural(report.longestLine, "The longest has {count} character.", "The longest has {count} characters.") },
    { label: "Outside ASCII", value: characters(report.nonAscii), words: true },
  ];
}

export default function TextInspector() {
  const lang = useLocale();
  const { state, set } = useTool("text-inspector");
  const { opened, close } = useBench();
  const file = useMemo(() => (opened ? inspectBytes(opened.bytes) : null), [opened]);
  const text = file?.text ?? state.text;
  const slow = useDeferredValue(text);
  const { result, pending } = useStep(run, useMemo(() => ({ ...state, text: slow }), [state, slow]));
  const report = useMemo(() => inspectText(slow), [slow]);
  const tidy = result?.text ?? "";
  const hidden = report.hidden.reduce((sum, { count }) => sum + count, 0);

  // A text field only knows LF. When the text so far has one other kind throughout, an edit keeps that kind.
  const write = (value: string) => {
    const kind = inspectText(state.text).lineEnding;
    set({ text: kind === "crlf" || kind === "cr" ? convertLineEndings(value, kind) : value });
  };
  // The clipboard still has the original line ends, which the field would change.
  const paste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const { value, selectionStart, selectionEnd } = event.currentTarget;
    const pasted = event.clipboardData.getData("text/plain");
    if (!pasted || (value !== "" && (selectionStart !== 0 || selectionEnd !== value.length))) return;
    event.preventDefault();
    set({ text: pasted }, "paste");
  };
  const name = opened?.file.name ?? "text.txt";
  const dot = name.lastIndexOf(".");
  return (
    <Panes>
      <Writing
        label={opened ? "File" : "Text"}
        value={state.text.replace(/\r\n?/g, "\n")}
        // The field hides that a line can end with two characters. They count.
        meta={opened || !text ? undefined : characters(report.characters)}
        placeholder="Paste a text, or open a file to look at its exact bytes"
        onChange={write}
        onPaste={paste}
        file={
          <FileCard>
            <Button
              kind="plain"
              disabled={file?.encoding === "binary"}
              title={file?.encoding === "binary" ? t("This file does not look like text") : undefined}
              onClick={() => {
                set({ text }, "file");
                close();
              }}
            >
              {t("Edit it as text")}
            </Button>
          </FileCard>
        }
      >
        {file?.encoding === "binary" ? <Remark level="warn">{t("This file does not look like text, so what is said about it here means little.")}</Remark> : null}
        {file?.encoding === "windows-1252" ? <Remark level="warn">{t("These bytes are not valid UTF-8. They are read as Windows-1252, which is a guess. Save the result to have it as UTF-8.")}</Remark> : null}
      </Writing>
      <Pane
        label="Everything made visible"
        meta={tidy === slow ? undefined : t("after tidying")}
        actions={<ResultActions text={tidy} pending={pending || slow !== text} file={{ name: dot > 0 ? name.slice(0, dot) : name, ending: dot > 0 ? name.slice(dot + 1) : "txt" }} />}
      >
        <Visible text={tidy} />
      </Pane>
      <Pane label="What was found" wide meta={tidy === slow ? undefined : t("before tidying")}>
        <Facts columns={2} facts={text ? findings(report, file, lang).map((fact) => ({ ...fact, copies: false })) : []} />
        {report.hidden.length ? (
          <div className={s.scroll} tabIndex={0} role="group" aria-label={t("Hidden and unusual characters")}>
            <table className={`${s.table} ${own.signs}`}>
              <caption className={own.caption}>{plural(hidden, "{count} hidden or unusual character", "{count} hidden or unusual characters")}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("Code point")}</th>
                  <th scope="col">{t("Name")}</th>
                  <th scope="col">{t("Count")}</th>
                  <th scope="col">{t("First seen")}</th>
                </tr>
              </thead>
              <tbody>
                {report.hidden.map(({ codePoint, notation, name: called, count, line, column }) => (
                  <tr key={codePoint}>
                    <th scope="row" className="print" translate="no">
                      {notation}
                    </th>
                    <td>{t(called)}</td>
                    <td>{count}</td>
                    <td>{t("Line {line}, column {column}.", { line, column })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Pane>
    </Panes>
  );
}
