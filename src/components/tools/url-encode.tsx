"use client";

import { useTool } from "@/components/bench/bench";
import { Converter } from "@/components/bench/converter";
import { Remark } from "@/components/bench/parts";
import { t } from "@/i18n";
import { run } from "@/lib/bench/run/url-encode";

export default function UrlEncode() {
  const { state, set } = useTool("url-encode");
  const encode = state.mode === "encode";
  return (
    <Converter
      slug="url-encode"
      run={run}
      input={encode ? "Text" : "Encoded"}
      output={encode ? "Encoded" : "Decoded"}
      placeholder={encode ? "Type or paste a text to encode" : "Paste percent-encoded text to decode"}
      file={{ name: encode ? "encoded" : "decoded", ending: "txt" }}
      turn={{ mode: encode ? "decode" : "encode", plus: encode && state.variant === "form" }}
      below={(text) =>
        !encode && /%[0-9a-f]{2}/i.test(text) ? (
          <Remark>
            {t("There are still encoded characters in the result. The text was probably encoded twice.")}{" "}
            <button type="button" onClick={() => set({ input: text }, "again")}>
              {t("Decode it again")}
            </button>
          </Remark>
        ) : null
      }
    />
  );
}
