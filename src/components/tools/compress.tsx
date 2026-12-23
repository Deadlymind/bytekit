"use client";

import { ArrowLeftRight } from "lucide-react";
import { type CSSProperties, useDeferredValue, useMemo } from "react";
import { type Opened, useBench, useTool } from "@/components/bench/bench";
import { Output, Panes, Remark, Writing } from "@/components/bench/parts";
import { attempt, useOutcome } from "@/components/bench/use-outcome";
import { dateInWords, errorText } from "@/components/say/said";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import type { States } from "@/lib/bench/states";
import { bytesOf, type Result, runStep } from "@/lib/bench/steps";
import { base64Encode, looksLikeText, sniffFileType, toHex, utf8Decode, utf8Encode } from "@/lib/bytekit/bytes";
import { compress, decompress, type GzipHeader, gzipHeader } from "@/lib/bytekit/compress";
import { byteCount } from "@/lib/bytekit/display";
import { useLocale } from "@/use-locale";
import { FirstBytes } from "./picture";
import own from "./tools.module.css";

/** Packed files up to this size are also shown as text. */
const AS_TEXT = 1_000_000;

type Packed = Result & { before: number; after: number; header: GzipHeader | null };

async function work(state: States["compress"], opened: Opened | null): Promise<Packed> {
  const { mode, wrapper, show, input } = state;
  if (mode === "pack") {
    if (!opened) {
      const result = await runStep("compress", state);
      return { ...result, before: utf8Encode(input).length, after: result.bytes?.length ?? 0, header: null };
    }
    const bytes = await compress(opened.bytes, wrapper);
    const text = bytes.length > AS_TEXT ? "" : show === "hex" ? toHex(bytes) : base64Encode(bytes);
    return { text, bytes, notes: [], before: opened.bytes.length, after: bytes.length, header: null };
  }
  if (!opened) {
    const packed = input.trim() ? bytesOf(input) : new Uint8Array();
    const result = await runStep("compress", state);
    return { ...result, before: packed.length, after: result.bytes?.length ?? 0, header: gzipHeader(packed) };
  }
  const { bytes, cut, damaged } = await decompress(opened.bytes);
  const readable = !sniffFileType(bytes)?.image && looksLikeText(bytes);
  const notes: Result["notes"] = [];
  if (damaged) notes.push({ level: "warn", says: { text: "The data breaks off. This is what could be read before that." } });
  if (cut) notes.push({ level: "warn", says: { text: "The result is larger than 64 MB. This is only its beginning." } });
  return { text: readable ? utf8Decode(bytes) : "", bytes, notes, before: opened.bytes.length, after: bytes.length, header: gzipHeader(opened.bytes) };
}

const share = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);

/** Two strips of card, as long as the data. */
function Sizes({ before, after, packed }: { before: number; after: number; packed: boolean }) {
  useLocale();
  const largest = Math.max(before, after, 1);
  const strip = (size: number) => ({ "--part": `${(size / largest) * 100}%` }) as CSSProperties;
  const [small, large] = packed ? [after, before] : [before, after];
  return (
    <div className={own.sizes}>
      <p style={strip(before)}>
        <span>{t("Before")}</span>
        <b>{byteCount(before)}</b>
      </p>
      <p style={strip(after)}>
        <span>{t("After")}</span>
        <b>{byteCount(after)}</b>
      </p>
      <p className={own.saving}>
        {small <= large
          ? t("Compressed, it has {share} % of its size.", { share: share(small, large) })
          : t("Compressing makes this larger. Short texts and files that are already compressed, such as pictures and archives, cannot get smaller.")}
      </p>
    </div>
  );
}

const endings = { gzip: "gz", deflate: "zz", "deflate-raw": "deflate" } as const;

export default function Compress() {
  const lang = useLocale();
  const { state, set } = useTool("compress");
  const { opened } = useBench();
  const [slow, file] = [useDeferredValue(state), useDeferredValue(opened)];
  const { result, error, pending } = useOutcome(useMemo(() => attempt(() => work(slow, file)), [slow, file]));
  const pack = state.mode === "pack";
  const text = result?.text ?? "";
  const bytes = result?.bytes;
  const only = !text && bytes?.length ? bytes : null;
  const found = !pack && bytes ? sniffFileType(bytes) : null;
  const base = opened?.file.name ?? "text.txt";
  const unpacked = result?.header?.name ?? (opened ? base.replace(/\.(gz|gzip|zz|deflate)$/i, "") : "unpacked.txt");
  const dot = unpacked.lastIndexOf(".");
  const saved = pack
    ? { name: base, ending: endings[state.wrapper], type: state.wrapper === "gzip" ? "application/gzip" : "application/octet-stream", bytes }
    : { name: dot > 0 ? unpacked.slice(0, dot) : unpacked, ending: dot > 0 ? unpacked.slice(dot + 1) : (found?.extension ?? (only ? "bin" : "txt")), type: found?.mime ?? "application/octet-stream", bytes };
  return (
    <Panes>
      <Writing label={pack ? (opened ? "File" : "Text") : "Compressed data"} value={state.input} placeholder={pack ? "Type or paste a text to compress, or drop a file" : "Paste compressed data as Base64 or hex, or drop a .gz file"} error={error ? errorText(error) : null} onChange={(input) => set({ input })}>
        {error && opened ? <Remark level="bad">{errorText(error)}</Remark> : null}
        {result?.before ? <Sizes before={result.before} after={result.after} packed={pack} /> : null}
      </Writing>
      <Output
        label={pack ? "Compressed" : "Unpacked"}
        text={text}
        pending={pending}
        meta={result?.after ? byteCount(result.after) : undefined}
        file={saved}
        why={only ? "This is not shown as text, so it can only be saved" : undefined}
        waiting={error ? "The result appears here as soon as the data can be read." : "The result appears here."}
        instead={
          only ? (
            <div className={own.binary}>
              <FirstBytes bytes={only} />
            </div>
          ) : undefined
        }
        notes={result?.notes}
        actions={
          opened ? null : (
            <Button kind="quiet" icon={ArrowLeftRight} disabled={!text} title={t("Use the result as the new text and go the other way")} onClick={() => set({ input: text, mode: pack ? "unpack" : "pack" }, "turn")}>
              {t("Reverse")}
            </Button>
          )
        }
      >
        {result?.header?.modified ? <Remark>{t("Packed on {date}, says its header.", { date: dateInWords(result.header.modified, lang) })}</Remark> : null}
      </Output>
    </Panes>
  );
}
