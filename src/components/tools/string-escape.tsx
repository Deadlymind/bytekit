"use client";

import { useTool } from "@/components/bench/bench";
import { Converter } from "@/components/bench/converter";
import { run } from "@/lib/bench/run/string-escape";

export default function StringEscape() {
  const { state } = useTool("string-escape");
  const escape = state.mode === "escape";
  return (
    <Converter
      slug="string-escape"
      run={run}
      input={escape ? "Raw text" : "Escaped string"}
      output={escape ? "Escaped" : "Raw text"}
      placeholder={escape ? "Type or paste the text exactly as it should end up" : "Paste an escaped string, with or without its quotes"}
      file={{ name: escape ? "escaped" : "text", ending: "txt" }}
      turn={{ mode: escape ? "unescape" : "escape" }}
    />
  );
}
