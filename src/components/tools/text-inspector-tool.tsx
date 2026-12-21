"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ActionButton, Badge, CodeArea, CopyButton, DownloadButton, FileDrop, Notice, Panel, ResultList, ResultRow } from "@/components/kit/ui";
import { useSampleInput } from "@/components/kit/store";
import { byteCount, characters } from "@/lib/bytekit/display";
import {
  ENCODING_LABELS,
  LINE_ENDING_LABELS,
  convertLineEndings,
  inspectBytes,
  inspectText,
  stripBom,
  stripHidden,
  trimTrailingWhitespace,
  visualize,
  type ByteInspection,
  type LineEnding,
} from "@/lib/bytekit/inspect";
import { cn } from "@/lib/utils";

const SAMPLE = "\uFEFFname,price\r\nCaf\u00e9\u00a0au lait,3.50  \r\nzero\u200bwidth,1\n\tindented\twith tabs\r\n  two spaces then “curly quotes”\r\nlast line without a newline";
const MAX_FILE = 5 * 1024 * 1024;

const MARK_STYLES = {
  space: "text-muted-foreground/50",
  tab: "text-sky-600 dark:text-sky-400",
  eol: "text-muted-foreground/70",
  hidden: "rounded-sm bg-amber-500/20 px-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300",
} as const;

interface FileInfo {
  name: string;
  info: Omit<ByteInspection, "text">;
}

export default function TextInspectorTool() {
  const lang = useLocale();
  // The exact characters being inspected, carriage returns included.
  const [text, setText, loadSample] = useSampleInput<"inspector">("text", (_, lang) =>
    lang === "en" ? SAMPLE : `\uFEFF${t("Name")},${t("Price")}\r\n${t("Dessert & coffee").replace(/ /g, "\u00a0")},3.50  \r\n${t("Zero-width space")}\u200b,1\n\t${t("Indentation")}\t${t("Tab")}\r\n  “${t("Hello, world!")}”\r\n${t("No final newline")}`,
  );
  const [file, setFile] = useState<FileInfo | null>(null);
  const [fileError, setFileError] = useState<string | File | null>(null);
  const [busy, setBusy] = useState(false);
  const id = useId();

  const report = useMemo(() => inspectText(text), [text]);
  const view = useMemo(() => {
    const result = visualize(text);
    // Text that ends with a line break has no further line to show.
    const lines = result.lines.length > 1 && result.lines[result.lines.length - 1].length === 0 ? result.lines.slice(0, -1) : result.lines;
    return { lines, truncated: result.truncated };
  }, [text]);
  const empty = text === "";
  // A textarea only holds LF line breaks, so it is given the text in that form.
  const shown = useMemo(() => text.replace(/\r\n?/g, "\n"), [text]);

  const replace = (next: string) => {
    setText(next);
    setFileError(null);
  };

  // A textarea always reports LF line breaks. When the text so far is consistently CRLF or CR,
  // put that style back after an edit so typing does not silently convert the file.
  const onEdit = (value: string) => {
    const style = report.lineEnding;
    replace(style === "crlf" || style === "cr" ? convertLineEndings(value, style) : value);
  };

  const openFile = async (picked: File) => {
    setFileError(null);
    if (picked.size > MAX_FILE) {
      setFileError(picked);
      return;
    }
    setBusy(true);
    try {
      const { text: decoded, ...info } = inspectBytes(new Uint8Array(await picked.arrayBuffer()));
      setFile({ name: picked.name, info });
      setText(decoded);
    } catch {
      setFileError("The file could not be read.");
    } finally {
      setBusy(false);
    }
  };

  const lineEndingText = report.lineEnding === "none" ? "No line breaks" : report.lineEnding === "mixed" ? "Mixed" : LINE_ENDING_LABELS[report.lineEnding];
  const counts = [report.lf ? `${report.lf} LF` : "", report.crlf ? `${report.crlf} CRLF` : "", report.cr ? `${report.cr} CR` : ""].filter(Boolean).join(", ");
  const indent =
    report.tabIndentedLines + report.spaceIndentedLines + report.mixedIndentLines === 0
      ? t("No indented lines")
      : [report.tabIndentedLines ? t("{count} with tabs", { count: report.tabIndentedLines }) : "", report.spaceIndentedLines ? t("{count} with spaces", { count: report.spaceIndentedLines }) : "", report.mixedIndentLines ? t("{count} mixing both", { count: report.mixedIndentLines }) : ""].filter(Boolean).join(", ");
  const hiddenTotal = report.hidden.reduce((sum, h) => sum + h.count, 0);
  const convert = (to: LineEnding) => replace(convertLineEndings(text, to));

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel
          title="Text"
          htmlFor={id}
          meta={file ? <bdi translate="no">{file.name}</bdi> : undefined}
          actions={
            <>
              <ActionButton
                icon="sample"
                onClick={() => {
                  setFile(null);
                  setFileError(null);
                  loadSample("inspector");
                }}
              >
                Sample
              </ActionButton>
              <ActionButton
                icon="clear"
                disabled={empty}
                onClick={() => {
                  setFile(null);
                  replace("");
                }}
              >
                Clear
              </ActionButton>
            </>
          }
        >
          <CodeArea
            id={id}
            value={shown}
            onChange={(e) => onEdit(e.target.value)}
            onPaste={(e) => {
              // The clipboard still has the original line endings; the textarea would normalise them.
              const area = e.currentTarget;
              const wholeBox = area.value === "" || (area.selectionStart === 0 && area.selectionEnd === area.value.length);
              const pasted = e.clipboardData.getData("text/plain");
              if (!wholeBox) setText(text);
              if (wholeBox && pasted !== "") {
                e.preventDefault();
                setFile(null);
                replace(pasted);
              }
            }}
            placeholder="Paste text here, or open a file to check its exact bytes…"
            className="min-h-44 break-normal"
          />
          <p className="mt-2 text-xs text-muted-foreground">Pasting into the empty box keeps the original line endings; typing afterwards keeps a consistent style but turns mixed endings into LF. For an exact check of encoding and byte order mark, open the file itself.</p>
        </Panel>
        <div className="space-y-3">
          <FileDrop onFile={(picked) => void openFile(picked)} busy={busy} hint="Read on your device, up to 5 MB. Nothing is uploaded." />
          {fileError ? <Notice tone="error">{typeof fileError === "string" ? fileError : <bdi translate="no">{fileError.name} · {t("File size {size} exceeds the {limit} limit.", { size: byteCount(fileError.size), limit: byteCount(MAX_FILE) })}</bdi>}</Notice> : null}
        </div>
      </div>

      {empty ? null : (
        <>
          {file?.info.encoding === "binary" ? <Notice tone="warn">This file looks like binary data rather than text, so the figures below mean little.</Notice> : null}
          {file?.info.encoding === "windows-1252" ? <Notice tone="warn">The bytes are not valid UTF-8. They are shown decoded as Windows-1252, which is a guess: re-save the file as UTF-8 to be safe.</Notice> : null}
          {report.lineEnding === "mixed" ? <Notice tone="warn">Line endings are mixed ({counts}). Version control and some parsers treat that as a change on every line.</Notice> : null}
          {hiddenTotal > 0 ? (
            <Notice tone="warn">
              {t("Hidden or unusual characters highlighted below: {count}.", { count: hiddenTotal })}
            </Notice>
          ) : null}

          <ResultList>
            {file ? <ResultRow label="Encoding" value={t(ENCODING_LABELS[file.info.encoding])} mono={false} hint={file.info.confidence === "certain" ? "Certain." : file.info.confidence === "likely" ? "Very likely, judging by the bytes." : "A guess: single-byte encodings cannot be told apart reliably."} /> : null}
            <ResultRow
              label="Byte order mark"
              value={report.hasBom ? (file?.info.bom ? `${file.info.bom.name} (${file.info.bom.bytes})` : t("Yes (U+FEFF at the start)")) : t("None")}
              mono={false}
              tone={report.hasBom ? "warn" : undefined}
              hint={report.hasBom ? "A BOM is invisible but breaks shebang lines, JSON parsers and CSV headers." : undefined}
            />
            <ResultRow label="Line endings" value={t(lineEndingText)} mono={false} tone={report.lineEnding === "mixed" ? "warn" : undefined} hint={counts || undefined} />
            <ResultRow label="Final newline" value={t(report.endsWithNewline ? "Yes" : "No")} mono={false} hint={report.endsWithNewline ? undefined : "POSIX tools expect the last line to end with a line break."} />
            <ResultRow label="Size" value={`${characters(report.characters)}, ${byteCount(file ? file.info.size : report.utf8Bytes)} ${t(file ? "on disk" : "as UTF-8")}`} mono={false} />
            <ResultRow label="Lines" value={t("{lines} (longest: {length})", { lines: report.lines.toLocaleString(lang), length: characters(report.longestLine) })} mono={false} />
            <ResultRow label="Indentation" value={indent} mono={false} tone={report.mixedIndentLines > 0 || (report.tabIndentedLines > 0 && report.spaceIndentedLines > 0) ? "warn" : undefined} />
            <ResultRow label="Trailing whitespace" value={report.trailingWhitespaceLines === 0 ? t("None") : t("Affected lines: {count}", { count: report.trailingWhitespaceLines })} mono={false} tone={report.trailingWhitespaceLines > 0 ? "warn" : undefined} />
            <ResultRow label="Non-ASCII characters" value={report.nonAscii.toLocaleString(lang)} mono={false} />
          </ResultList>

          {report.hidden.length > 0 ? (
            <Panel title="Hidden and unusual characters" meta={t("Kinds: {count}", { count: report.hidden.length })}>
              <div className="-m-3 overflow-x-auto">
                <table className="w-full min-w-[30rem] text-left text-sm">
                  <thead className="border-b text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">Code point</th>
                      <th scope="col" className="px-3 py-2 font-medium">Name</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">Count</th>
                      <th scope="col" className="px-3 py-2 font-medium">First seen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.hidden.map((hidden) => (
                      <tr key={hidden.codePoint} className="border-b last:border-b-0">
                        <td className="px-3 py-1.5 font-mono text-[13px]">{hidden.notation}</td>
                        <td className="px-3 py-1.5">{hidden.name}</td>
                        <td className="tabular px-3 py-1.5 text-right font-mono text-[13px]">{hidden.count}</td>
                        <td className="px-3 py-1.5 text-muted-foreground">
                          {t("line {line}, column {column}", { line: hidden.line, column: hidden.column })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          ) : null}

          <Panel
            title="Everything made visible"
            meta={view.truncated ? "first 20,000 characters" : undefined}
            actions={
              <span className="hidden flex-wrap items-center gap-1 sm:flex">
                <Badge>· space</Badge>
                <Badge>→ tab</Badge>
                <Badge>LF / CRLF line end</Badge>
              </span>
            }
          >
            <div className="max-h-96 overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-[13px] leading-relaxed" tabIndex={0} role="region" aria-label="Text with whitespace and hidden characters shown">
              {view.lines.map((line, lineIndex) => (
                <div key={lineIndex} className="flex gap-3">
                  <span className="tabular w-8 shrink-0 text-right text-muted-foreground/60 select-none">{lineIndex + 1}</span>
                  <span translate="no" dir="ltr" className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {line.map((token, i) =>
                      token.type === "text" ? (
                        token.value
                      ) : (
                        <span key={i} title={token.title.replace(/^(U\+[0-9A-F]+ )?(.+)$/, (_, prefix, label) => (prefix ?? "") + t(label))} className={cn("select-none", MARK_STYLES[token.kind])}>
                          {token.label}
                        </span>
                      ),
                    )}
                  </span>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Fix it" actions={<><DownloadButton getData={() => text} fileName={file ? file.name : "text.txt"} label="Download as UTF-8" /><CopyButton value={text} label="Copy text" withText /></>}>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" disabled={report.crlf + report.cr === 0} onClick={() => convert("lf")}>
                Convert to LF
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={report.lf + report.cr === 0} onClick={() => convert("crlf")}>
                Convert to CRLF
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={!report.hasBom} onClick={() => replace(stripBom(text))}>
                Remove the BOM
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={hiddenTotal === 0} onClick={() => replace(stripHidden(text))}>
                Remove hidden characters
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={report.trailingWhitespaceLines === 0} onClick={() => replace(trimTrailingWhitespace(text))}>
                Trim trailing whitespace
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={report.endsWithNewline} onClick={() => replace(text + (report.lineEnding === "crlf" ? "\r\n" : report.lineEnding === "cr" ? "\r" : "\n"))}>
                Add a final newline
              </Button>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Each fix rewrites the text above. Downloads are saved as UTF-8 with the line endings shown, and with a BOM only if the text still starts with one.</p>
          </Panel>
        </>
      )}
    </div>
  );
}
