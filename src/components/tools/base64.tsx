"use client";

import { useDeferredValue, useMemo } from "react";
import { useBench, useTool, useTurn } from "@/components/bench/bench";
import { FileCard, Output, Panes, Remark, Writing } from "@/components/bench/parts";
import { attempt, useOutcome } from "@/components/bench/use-outcome";
import { errorText } from "@/components/say/said";
import { t } from "@/i18n";
import type { Opened } from "@/components/bench/bench";
import { run } from "@/lib/bench/run/base64";
import type { States } from "@/lib/bench/states";
import type { Result } from "@/lib/bench/steps";
import { Base64Error, base64Encode, sniffFileType, utf8Decode } from "@/lib/bytekit/bytes";
import { byteCount, characters } from "@/lib/bytekit/display";
import { useLocale } from "@/use-locale";
import { FirstBytes, Picture } from "./picture";
import own from "./tools.module.css";

const typeOf = ({ file, bytes }: Opened) => file.type || sniffFileType(bytes)?.mime || "application/octet-stream";

/** A file is encoded byte by byte. When decoding, it holds the Base64 text. */
function work(state: States["base64"], opened: Opened | null): Result | Promise<Result> {
  if (!opened) return run(state);
  if (state.mode === "decode") return run({ ...state, input: utf8Decode(opened.bytes) });
  const { urlSafe, padding, wrap, dataUrl } = state;
  const text = dataUrl ? `data:${typeOf(opened)};base64,${base64Encode(opened.bytes)}` : base64Encode(opened.bytes, { urlSafe, padding, wrap: Number(wrap) });
  return { text, notes: [] };
}

export default function Base64() {
  useLocale();
  const { state, set } = useTool("base64");
  const { opened } = useBench();
  const [slow, file] = [useDeferredValue(state), useDeferredValue(opened)];
  const { result, error, pending: working } = useOutcome(useMemo(() => attempt(() => work(slow, file)), [slow, file]));
  const pending = working || slow !== state || file !== opened;
  const encode = state.mode === "encode";
  const text = result?.text ?? "";
  useTurn(text && !opened ? () => set({ input: text, mode: encode ? "decode" : "encode" }, "turn") : null, pending);
  const bytes = encode ? undefined : result?.bytes;
  const found = useMemo(() => (bytes?.length ? sniffFileType(bytes) : null), [bytes]);
  const binary = !encode && !text && bytes?.length ? bytes : null;
  const wrong = error instanceof Base64Error ? error.values.position : undefined;
  const picture = opened && encode ? sniffFileType(opened.bytes) : null;
  return (
    <Panes>
      <Writing
        label={encode ? (opened ? "File" : "Text") : "Base64"}
        value={state.input}
        placeholder={encode ? "Type or paste a text to encode, or drop a file" : "Paste Base64 or a data: URL to decode"}
        error={error ? errorText(error) : null}
        errorAt={typeof wrong === "number" ? wrong - 1 : undefined}
        onChange={(input) => set({ input })}
        file={
          <FileCard>
            {picture?.image && opened ? <Picture bytes={opened.bytes} mime={picture.mime} alt={t("Preview of {name}", { name: opened.file.name })} /> : null}
            {error ? <p>{errorText(error)}</p> : null}
          </FileCard>
        }
      />
      <Output
        label={encode ? "Base64" : "Decoded"}
        text={text}
        pending={pending}
        meta={binary ? byteCount(binary.length) : text ? characters(text) : undefined}
        file={encode ? { name: opened ? `${opened.file.name}.b64` : "encoded", ending: "txt" } : { name: "decoded", ending: found?.extension ?? (binary ? "bin" : "txt"), type: found?.mime ?? (binary ? "application/octet-stream" : undefined), bytes }}
        why={binary ? "This is not text, so it can only be saved" : undefined}
        waiting={error ? "The result appears here as soon as the text on the other side is valid Base64." : "The result appears here."}
        instead={
          binary ? (
            <div className={own.binary}>
              {found?.image ? <Picture bytes={binary} mime={found.mime} alt={t("The decoded picture")} /> : <FirstBytes bytes={binary} />}
            </div>
          ) : undefined
        }
        notes={result?.notes}
      >
        {binary ? <Remark>{t("Save keeps every byte as it is.")}</Remark> : null}
      </Output>
    </Panes>
  );
}
