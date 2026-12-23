"use client";

import { useTool } from "@/components/bench/bench";
import { Converter } from "@/components/bench/converter";
import { run } from "@/lib/bench/run/html-entities";

export default function HtmlEntities() {
  const { state } = useTool("html-entities");
  const encode = state.mode === "encode";
  return (
    <Converter
      slug="html-entities"
      run={run}
      input={encode ? "Text or HTML" : "With entities"}
      output={encode ? "Escaped" : "Decoded"}
      placeholder={encode ? "Type or paste the text to escape" : "Paste a text with entities such as &amp; or &#169; in it"}
      file={{ name: encode ? "escaped" : "decoded", ending: "txt" }}
      turn={{ mode: encode ? "decode" : "encode" }}
    />
  );
}
