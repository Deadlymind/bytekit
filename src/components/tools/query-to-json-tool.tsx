"use client";

import { t, plural } from "@/i18n";
import { useMemo } from "react";
import { Choice, InputPanel, Notice, OptionSwitch, OutputPanel, Segmented, SwapButton, Toolbar, TwoPane, ValidationMessage } from "@/components/kit/ui";
import { useSampleInput, useToolState } from "@/components/kit/store";
import { jsonToQuery, queryToJson, type ArrayStyle } from "@/lib/bytekit/query-json";

type Mode = "to-json" | "to-query";

const ARRAY_STYLES: { value: ArrayStyle; label: string }[] = [
  { value: "brackets", label: "tags[]=a&tags[]=b" },
  { value: "indices", label: "tags[0]=a&tags[1]=b" },
  { value: "repeat", label: "tags=a&tags=b" },
  { value: "comma", label: "tags=a,b" },
];

const SAMPLE_QUERY = "https://shop.example/search?q=running+shoes&page=2&in_stock=true&price[min]=40&price[max]=120&brand[]=asics&brand[]=saucony&sort=-rating";
const SAMPLE_JSON = JSON.stringify({ q: "running shoes", page: 2, in_stock: true, price: { min: 40, max: 120 }, brand: ["asics", "saucony"], sort: "-rating" }, null, 2);

export default function QueryToJsonTool() {
  const [mode, setMode] = useToolState<Mode>("mode", "to-json");
  const [nested, setNested] = useToolState("nested", true);
  const [dots, setDots] = useToolState("dots", false);
  const [coerce, setCoerce] = useToolState("coerce", false);
  const [style, setStyle] = useToolState<ArrayStyle>("style", "brackets");
  const [encode, setEncode] = useToolState("encode", true);
  const [input, setInput, loadSample] = useSampleInput<Mode>("input", (mode, lang) => {
    const shoes = t("running shoes");
    const query = SAMPLE_QUERY.replace("running+shoes", () => new URLSearchParams({ q: shoes }).toString().slice(2));
    return mode === "to-json" ? query : lang === "en" ? SAMPLE_JSON : JSON.stringify({ ...JSON.parse(SAMPLE_JSON), q: shoes }, null, 2);
  });

  const result = useMemo(() => {
    if (input.trim() === "") return { text: "", error: null as string | null, count: 0 };
    try {
      if (mode === "to-json") {
        const { json, count } = queryToJson(input, { nested, dots, coerce });
        return { text: json, error: null, count };
      }
      return { text: jsonToQuery(input, style, encode), error: null, count: 0 };
    } catch (error) {
      return { text: "", error: error instanceof Error ? error : "Could not convert this input.", count: 0 };
    }
  }, [mode, nested, dots, coerce, style, encode, input]);

  return (
    <div className="space-y-4">
      <Toolbar>
        <Segmented label="Direction" value={mode} onChange={setMode} options={[{ value: "to-json", label: "Query → JSON" }, { value: "to-query", label: "JSON → Query" }]} />
        {mode === "to-json" ? (
          <>
            <OptionSwitch label="Nest a[b] and a[]" checked={nested} onChange={setNested} />
            <OptionSwitch label="Nest a.b too" checked={dots && nested} onChange={setDots} disabled={!nested} />
            <OptionSwitch label="Detect numbers, true, false, null" checked={coerce} onChange={setCoerce} />
          </>
        ) : (
          <>
            <Choice label="Arrays as" value={style} onChange={setStyle} options={ARRAY_STYLES} className="min-w-48" />
            <OptionSwitch label="Percent-encode" checked={encode} onChange={setEncode} />
          </>
        )}
      </Toolbar>
      <TwoPane>
        <InputPanel
          title={mode === "to-json" ? "Query string or form data" : "JSON object"}
          value={input}
          onChange={setInput}
          invalid={!!result.error}
          placeholder={mode === "to-json" ? "Paste a URL, a query string (a=1&b=2), a form body, or “key: value” lines…" : 'Paste a JSON object, such as {"page": 2, "tags": ["a", "b"]}…'}
          onSample={() => loadSample(mode)}
        >
          {result.error ? <Notice tone="error" className="mt-3"><ValidationMessage error={result.error} /></Notice> : null}
        </InputPanel>
        <OutputPanel
          title={mode === "to-json" ? "JSON" : "Query string"}
          value={result.text}
          meta={mode === "to-json" && result.text ? plural(result.count, "{count} pair", "{count} pairs") : undefined}
          actions={
            <SwapButton
              disabled={result.text === ""}
              onClick={() => {
                setInput(result.text);
                setMode(mode === "to-json" ? "to-query" : "to-json");
              }}
            />
          }
        />
      </TwoPane>
    </div>
  );
}
