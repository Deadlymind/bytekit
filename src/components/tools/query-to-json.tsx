"use client";

import { useTool } from "@/components/bench/bench";
import { Converter } from "@/components/bench/converter";
import { run } from "@/lib/bench/run/query-to-json";

export default function QueryToJson() {
  const { state } = useTool("query-to-json");
  const json = state.mode === "to-json";
  return (
    <Converter
      slug="query-to-json"
      run={run}
      input={json ? "Address, query or form data" : "JSON object"}
      output={json ? "JSON" : "Query"}
      placeholder={json ? "Paste an address, a query (a=1&b=2), a form body or lines like “key: value”" : 'Paste a JSON object such as {"page": 2, "tags": ["a", "b"]}'}
      file={json ? { name: "query", ending: "json", type: "application/json" } : { name: "query", ending: "txt" }}
      turn={{ mode: json ? "to-query" : "to-json" }}
    />
  );
}
