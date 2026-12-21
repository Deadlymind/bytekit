"use client";

import { t } from "@/i18n";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Choice, InputPanel, Notice, OptionSwitch, OutputPanel, Segmented, SwapButton, Toolbar, TwoPane } from "@/components/kit/ui";
import { useSampleInput, useToolState } from "@/components/kit/store";
import { urlDecode, urlEncode, type UrlEncodeMode } from "@/lib/bytekit/url";

type Mode = "encode" | "decode";

const VARIANTS: { value: UrlEncodeMode; label: string; hint: string }[] = [
  { value: "component", label: "A value (encodeURIComponent)", hint: "For one query parameter or path segment. Encodes everything with a special meaning, including & = / ? and #." },
  { value: "uri", label: "A whole URL (encodeURI)", hint: "Keeps the characters that give a URL its structure (: / ? # & =) and encodes the rest." },
  { value: "form", label: "Form data (+ for space)", hint: "application/x-www-form-urlencoded, as HTML forms send it: spaces become +." },
  { value: "all", label: "Every character", hint: "Writes every byte as %XX, including letters and digits." },
];

const SAMPLE_PLAIN = "https://example.com/search?q=crème brûlée & coffee&lang=fr#résultats";
const SAMPLE_ENCODED = "https%3A%2F%2Fexample.com%2Fsearch%3Fq%3Dcr%C3%A8me%20br%C3%BBl%C3%A9e%20%26%20coffee%26lang%3Dfr%23r%C3%A9sultats";

export default function UrlEncodeTool() {
  const [mode, setMode] = useToolState<Mode>("mode", "encode");
  const [variant, setVariant] = useToolState<UrlEncodeMode>("variant", "component");
  const [plus, setPlus] = useToolState("plus", false);
  const [input, setInput, loadSample] = useSampleInput<Mode>("input", (mode, lang) => {
    if (lang === "en") return mode === "encode" ? SAMPLE_PLAIN : SAMPLE_ENCODED;
    const url = `https://example.com/search?q=${t("Dessert & coffee")}&lang=${lang}#${t("Results")}`;
    return mode === "encode" ? url : urlEncode(url, "component");
  });

  const result = useMemo(() => {
    if (mode === "encode") return { text: urlEncode(input, variant), invalid: 0 };
    return urlDecode(input, { plusAsSpace: plus });
  }, [mode, variant, plus, input]);

  const stillEncoded = mode === "decode" && /%[0-9a-fA-F]{2}/.test(result.text) && result.invalid === 0;
  const variantInfo = VARIANTS.find((v) => v.value === variant)!;

  return (
    <div className="space-y-4">
      <Toolbar>
        <Segmented label="Direction" value={mode} onChange={setMode} options={[{ value: "encode", label: "Encode" }, { value: "decode", label: "Decode" }]} />
        {mode === "encode" ? (
          <Choice label="Encode as" value={variant} onChange={setVariant} options={VARIANTS} className="min-w-56" />
        ) : (
          <OptionSwitch label="Treat + as a space" checked={plus} onChange={setPlus} />
        )}
      </Toolbar>
      {mode === "encode" ? <p className="text-sm text-muted-foreground">{variantInfo.hint}</p> : null}
      <TwoPane>
        <InputPanel
          title={mode === "encode" ? "Text" : "Encoded"}
          value={input}
          onChange={setInput}
          placeholder={mode === "encode" ? "Type or paste text to encode…" : "Paste percent-encoded text to decode…"}
          onSample={() => loadSample(mode)}
        />
        <OutputPanel
          title={mode === "encode" ? "Encoded" : "Decoded"}
          value={result.text}
          actions={
            <SwapButton
              disabled={result.text === ""}
              onClick={() => {
                setInput(result.text);
                setMode(mode === "encode" ? "decode" : "encode");
              }}
            />
          }
        >
          {result.invalid > 0 ? (
            <Notice tone="warn" className="mt-3">
              {t("Invalid percent-encoded sequences left unchanged: {count}. Check for a % without two hex digits or invalid UTF-8 bytes.", { count: result.invalid })}
            </Notice>
          ) : null}
          {stillEncoded ? (
            <Notice tone="info" className="mt-3">
              The result still contains encoded sequences, so the input was probably encoded twice.{" "}
              <Button type="button" variant="link" className="h-auto p-0 align-baseline" onClick={() => setInput(result.text)}>
                Decode again
              </Button>
            </Notice>
          ) : null}
        </OutputPanel>
      </TwoPane>
    </div>
  );
}
