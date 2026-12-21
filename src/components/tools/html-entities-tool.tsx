"use client";

import { t } from "@/i18n";
import { useMemo } from "react";
import { Choice, InputPanel, Notice, OptionSwitch, OutputPanel, Segmented, SwapButton, Toolbar, TwoPane } from "@/components/kit/ui";
import { useSampleInput, useToolState } from "@/components/kit/store";
import { decodeEntities, encodeEntities, type EntityScope } from "@/lib/bytekit/entities";

type Mode = "encode" | "decode";

const SCOPES: { value: EntityScope; label: string }[] = [
  { value: "minimal", label: "Special characters only (& < > \" ')" },
  { value: "non-ascii", label: "Special and non-ASCII characters" },
  { value: "all", label: "Every character" },
];

const SAMPLE_PLAIN = `<a href="/menu?lang=fr&v=2">Crème brûlée — €6.50 © Café "Été"</a>`;
const SAMPLE_ENCODED = "&lt;p&gt;Caf&eacute; &amp; cr&egrave;me &mdash; &euro;6.50 &copy; 2025 &#128512; &NotEqual; &#x2713;&lt;/p&gt;";

/** Asks the browser's HTML parser about a named entity. Only the bare `&name;` token is parsed, never markup. */
function resolveWithBrowser(name: string): string | null {
  if (typeof DOMParser === "undefined" || !/^[A-Za-z][A-Za-z0-9]*$/.test(name)) return null;
  const token = `&${name};`;
  const text = new DOMParser().parseFromString(token, "text/html").documentElement.textContent ?? "";
  return text !== "" && text !== token ? text : null;
}

export default function HtmlEntitiesTool() {
  const [mode, setMode] = useToolState<Mode>("mode", "encode");
  const [scope, setScope] = useToolState<EntityScope>("scope", "minimal");
  const [named, setNamed] = useToolState("named", true);
  const [hex, setHex] = useToolState("hex", false);
  const [input, setInput, loadSample] = useSampleInput<Mode>("input", (mode, lang) => {
    if (lang === "en") return mode === "encode" ? SAMPLE_PLAIN : SAMPLE_ENCODED;
    const sample = `<a href="/menu?lang=${lang}&v=2">${t("Dessert & coffee")} — €6.50 © "ByteKit" ✓</a>`;
    return mode === "encode" ? sample : encodeEntities(sample, { scope: "non-ascii" });
  });

  const result = useMemo(() => {
    if (mode === "encode") return { text: encodeEntities(input, { scope, named, hex }), decoded: 0, unknown: [] as string[] };
    return decodeEntities(input, resolveWithBrowser);
  }, [mode, scope, named, hex, input]);

  return (
    <div className="space-y-4">
      <Toolbar>
        <Segmented label="Direction" value={mode} onChange={setMode} options={[{ value: "encode", label: "Encode" }, { value: "decode", label: "Decode" }]} />
        {mode === "encode" ? (
          <>
            <Choice label="Encode" value={scope} onChange={setScope} options={SCOPES} className="min-w-64" />
            <OptionSwitch label={"Use names (&copy;)"} checked={named} onChange={setNamed} />
            <OptionSwitch label={"Hex numbers (&#xA9;)"} checked={hex} onChange={setHex} />
          </>
        ) : (
          <span className="text-sm text-muted-foreground">Named (&amp;copy;), decimal (&amp;#169;) and hex (&amp;#xA9;) references are all decoded.</span>
        )}
      </Toolbar>
      <TwoPane>
        <InputPanel
          title={mode === "encode" ? "Text or HTML" : "With entities"}
          value={input}
          onChange={setInput}
          placeholder={mode === "encode" ? "Type or paste text to escape…" : "Paste text containing entities such as &amp; or &#169;…"}
          onSample={() => loadSample(mode)}
        />
        <OutputPanel
          title={mode === "encode" ? "Escaped" : "Decoded"}
          value={result.text}
          meta={mode === "decode" && input ? t("Decoded: {count}", { count: result.decoded }) : undefined}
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
          {result.unknown.length > 0 ? (
            <Notice tone="warn" className="mt-3">
              Not recognised as entities and left unchanged: <span className="font-mono">{result.unknown.slice(0, 8).join(" ")}</span>
              {result.unknown.length > 8 ? " " + t("and {count} more", { count: result.unknown.length - 8 }) : ""}
            </Notice>
          ) : null}
        </OutputPanel>
      </TwoPane>
    </div>
  );
}
