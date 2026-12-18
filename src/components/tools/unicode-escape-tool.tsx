"use client";

import { useMemo } from "react";
import { Choice, InputPanel, Notice, OptionSwitch, OutputPanel, Panel, Segmented, SwapButton, Toolbar, TwoPane } from "@/components/kit/ui";
import { useToolState } from "@/components/kit/store";
import { UNICODE_FORMATS, decodeHexDump, describeCodePoints, unicodeDecode, unicodeEncode, type UnicodeFormat } from "@/lib/bytekit/unicode";

type Mode = "encode" | "decode";
type DecodeAs = "escapes" | "utf-8" | "utf-16";

const FORMAT_OPTIONS = UNICODE_FORMATS.map((f) => ({ value: f.id, label: f.label }));
const DECODE_OPTIONS: { value: DecodeAs; label: string }[] = [
  { value: "escapes", label: "Escape sequences (\\u, \\x, U+)" },
  { value: "utf-8", label: "UTF-8 bytes in hex" },
  { value: "utf-16", label: "UTF-16 code units in hex" },
];

const SAMPLE_PLAIN = "Zażółć gęślą jaźń ✓ 😀";
const SAMPLE_ESCAPED = "Caf\\u00e9 \\u2713 \\uD83D\\uDE00 \\u{1F680} U+2764";
const TABLE_LIMIT = 120;

export default function UnicodeEscapeTool() {
  const [mode, setMode] = useToolState<Mode>("mode", "encode");
  const [format, setFormat] = useToolState<UnicodeFormat>("format", "js");
  const [decodeAs, setDecodeAs] = useToolState<DecodeAs>("decodeAs", "escapes");
  const [keepAscii, setKeepAscii] = useToolState("keepAscii", true);
  const [lowercase, setLowercase] = useToolState("lowercase", false);
  const [input, setInput] = useToolState("input", "");

  const listFormat = format === "codepoints" || format === "utf8-hex" || format === "utf16-hex";

  const result = useMemo(() => {
    if (input === "") return { text: "", error: null as string | null, note: null as string | null };
    if (mode === "encode") return { text: unicodeEncode(input, format, { keepAscii, lowercase }), error: null, note: null };
    if (decodeAs === "escapes") {
      const { text, decoded } = unicodeDecode(input);
      return { text, error: null, note: decoded === 0 ? "No escape sequences were found, so the text is unchanged." : `${decoded} ${decoded === 1 ? "sequence" : "sequences"} decoded.` };
    }
    const text = decodeHexDump(input, decodeAs);
    if (text === null) return { text: "", error: decodeAs === "utf-8" ? "Expected hex bytes, such as e2 9c 93 or 0xE2,0x9C,0x93." : "Expected hex code units of up to four digits, such as d83d de00.", note: null };
    return { text, error: null, note: text.includes("\uFFFD") ? "Some bytes were not valid and are shown as \uFFFD." : null };
  }, [mode, format, decodeAs, keepAscii, lowercase, input]);

  // The plain text is the input when encoding and the output when decoding.
  const plain = mode === "encode" ? input : result.text;
  const characters = useMemo(() => describeCodePoints(plain, TABLE_LIMIT), [plain]);
  const total = useMemo(() => Array.from(plain).length, [plain]);

  return (
    <div className="space-y-4">
      <Toolbar>
        <Segmented label="Direction" value={mode} onChange={setMode} options={[{ value: "encode", label: "Encode" }, { value: "decode", label: "Decode" }]} />
        {mode === "encode" ? (
          <>
            <Choice label="Format" value={format} onChange={setFormat} options={FORMAT_OPTIONS} className="min-w-64" />
            <OptionSwitch label="Leave ASCII as it is" checked={keepAscii && !listFormat} onChange={setKeepAscii} disabled={listFormat} />
            <OptionSwitch label="Lowercase hex" checked={lowercase} onChange={setLowercase} />
          </>
        ) : (
          <Choice label="Input is" value={decodeAs} onChange={setDecodeAs} options={DECODE_OPTIONS} className="min-w-64" />
        )}
      </Toolbar>
      <TwoPane>
        <InputPanel
          title={mode === "encode" ? "Text" : "Escaped"}
          value={input}
          onChange={setInput}
          invalid={!!result.error}
          placeholder={mode === "encode" ? "Type or paste text…" : decodeAs === "escapes" ? "Paste text with \\uXXXX, \\u{…}, \\xXX or U+XXXX in it…" : "Paste hex, separated by spaces or commas…"}
          onSample={() => setInput(mode === "encode" ? SAMPLE_PLAIN : decodeAs === "escapes" ? SAMPLE_ESCAPED : unicodeEncode(SAMPLE_PLAIN, decodeAs === "utf-8" ? "utf8-hex" : "utf16-hex", { lowercase: true }))}
        >
          {result.error ? <Notice tone="error" className="mt-3">{result.error}</Notice> : null}
        </InputPanel>
        <OutputPanel
          title={mode === "encode" ? "Escaped" : "Text"}
          value={result.text}
          actions={
            mode === "encode" && format === "css" ? null : (
              <SwapButton
                disabled={result.text === ""}
                onClick={() => {
                  if (mode === "encode") setDecodeAs(format === "utf8-hex" ? "utf-8" : format === "utf16-hex" ? "utf-16" : "escapes");
                  setInput(result.text);
                  setMode(mode === "encode" ? "decode" : "encode");
                }}
              />
            )
          }
        >
          {result.note ? <p className="mt-2 text-xs text-muted-foreground">{result.note}</p> : null}
        </OutputPanel>
      </TwoPane>

      {characters.length > 0 ? (
        <Panel title="Character by character" meta={total > TABLE_LIMIT ? `first ${TABLE_LIMIT} of ${total.toLocaleString("en-US")}` : `${total} ${total === 1 ? "character" : "characters"}`}>
          <div className="-m-3 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="border-b text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Character</th>
                  <th scope="col" className="px-3 py-2 font-medium">Code point</th>
                  <th scope="col" className="px-3 py-2 font-medium">UTF-8 bytes</th>
                  <th scope="col" className="px-3 py-2 font-medium">UTF-16 units</th>
                  <th scope="col" className="px-3 py-2 font-medium">Kind</th>
                </tr>
              </thead>
              <tbody className="font-mono text-[13px]">
                {characters.map((c, i) => (
                  <tr key={i} className="border-b last:border-b-0">
                    <td className="px-3 py-1.5">
                      <span className="inline-flex min-w-7 items-center justify-center rounded border bg-muted/40 px-1.5 py-0.5 font-sans text-base leading-none">
                        {/^\s$/.test(c.char) || c.codePoint < 32 || (c.codePoint >= 127 && c.codePoint < 160) ? "\u00a0" : c.char}
                      </span>
                    </td>
                    <td className="px-3 py-1.5">{c.notation}</td>
                    <td className="px-3 py-1.5">{c.utf8}</td>
                    <td className="px-3 py-1.5">{c.utf16}</td>
                    <td className="px-3 py-1.5 font-sans text-muted-foreground">{c.category}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}
    </div>
  );
}
