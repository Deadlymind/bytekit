"use client";

import { ArrowLeftRight } from "lucide-react";
import { useDeferredValue, useMemo } from "react";
import { useBench, useTool } from "@/components/bench/bench";
import { FileCard, Output, Panes, Remark, Writing } from "@/components/bench/parts";
import { attempt, useOutcome } from "@/components/bench/use-outcome";
import { errorText } from "@/components/say/said";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import type { Opened } from "@/components/bench/bench";
import type { States } from "@/lib/bench/states";
import { type Result, runStep } from "@/lib/bench/steps";
import { base64Encode, sniffFileType, utf8Decode } from "@/lib/bytekit/bytes";
import { byteCount, characters } from "@/lib/bytekit/display";
import { useLocale } from "@/use-locale";
import { FirstBytes, Picture } from "./picture";
import own from "./tools.module.css";

const typeOf = ({ file, bytes }: Opened) => file.type || sniffFileType(bytes)?.mime || "application/octet-stream";

/** A file is encoded byte by byte. When decoding, it holds the Base64 text. */
function work(state: States["base64"], opened: Opened | null): Result | Promise<Result> {
  if (!opened) return runStep("base64", state);
  if (state.mode === "decode") return runStep("base64", { ...state, input: utf8Decode(opened.bytes) });
  const { urlSafe, padding, wrap, dataUrl } = state;
  const text = dataUrl ? `data:${typeOf(opened)};base64,${base64Encode(opened.bytes)}` : base64Encode(opened.bytes, { urlSafe, padding, wrap: Number(wrap) });
  return { text, notes: [] };
}

export default function Base64() {
  useLocale();
  const { state, set } = useTool("base64");
  const { opened } = useBench();
  const [slow, file] = [useDeferredValue(state), useDeferredValue(opened)];
  const { result, error, pending } = useOutcome(useMemo(() => attempt(() => work(slow, file)), [slow, file]));
  const encode = state.mode === "encode";
  const text = result?.text ?? "";
  const bytes = encode ? undefined : result?.bytes;
  const found = useMemo(() => (bytes?.length ? sniffFileType(bytes) : null), [bytes]);
  const binary = !encode && !text && bytes?.length ? bytes : null;
  const picture = opened && encode ? sniffFileType(opened.bytes) : null;
  return (
    <Panes>
      <Writing
        label={encode ? (opened ? "File" : "Text") : "Base64"}
        value={state.input}
        placeholder={encode ? "Type or paste a text to encode, or drop a file" : "Paste Base64 or a data: URL to decode"}
        error={error ? errorText(error) : null}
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
        meta={binary ? byteCount(binary.length) : text ? characters(text.length) : undefined}
        file={encode ? { name: opened ? `${opened.file.name}.b64` : "encoded", ending: "txt" } : { name: "decoded", ending: found?.extension ?? (binary ? "bin" : "txt"), type: found?.mime ?? (binary ? "application/octet-stream" : undefined), bytes }}
        why={binary ? "This is not text, so it can only be saved" : undefined}
        waiting={error ? "The result appears here as soon as the text on the other side is valid Base64." : "The result appears here."}
        actions={
          opened ? null : (
            <Button kind="quiet" icon={ArrowLeftRight} disabled={!text} title={t("Use the result as the new text and go the other way")} onClick={() => set({ input: text, mode: encode ? "decode" : "encode" }, "turn")}>
              {t("Reverse")}
            </Button>
          )
        }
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
