"use client";

import { byteCount, characters } from "@/lib/bytekit/display";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useEffect, useMemo, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Choice, CopyButton, DownloadButton, FileDrop, InputPanel, Notice, OptionSwitch, OutputPanel, Panel, Segmented, SwapButton, Toolbar, TwoPane, CodeArea, ValidationMessage } from "@/components/kit/ui";
import { useSampleInput, useToolState } from "@/components/kit/store";
import { Base64Error, base64Decode, base64Encode, dataUrlMediaType, looksLikeText, sniffFileType, toHex, utf8Decode, utf8Encode } from "@/lib/bytekit/bytes";
import { SAMPLE_IMAGE } from "./sample-image";

type Mode = "encode" | "decode";
type Wrap = "0" | "64" | "76";

const SAMPLE_TEXT = "ByteKit says héllo, wörld ✓ 👋";

function ImagePreview({ bytes, mime, alt }: { bytes: Uint8Array; mime: string; alt: string }) {
  const [state, setState] = useState<{ url: string; size: string } | null>(null);
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mime }));
    const image = new Image();
    let cancelled = false;
    image.onload = () => {
      if (!cancelled) setState({ url, size: `${image.naturalWidth} × ${image.naturalHeight} px` });
    };
    image.onerror = () => {
      if (!cancelled) setState({ url, size: "" });
    };
    image.src = url;
    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [bytes, mime]);
  if (!state) return null;
  return (
    <figure className="mt-3">
      <div className="bg-checker flex max-h-80 items-center justify-center overflow-hidden rounded-lg border p-3">
        {/* A blob URL of the user's own data: next/image has nothing to optimise here. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={state.url} alt={alt} className="max-h-72 max-w-full object-contain [image-rendering:auto]" />
      </div>
      {state.size ? <figcaption className="mt-1.5 text-xs text-muted-foreground">{state.size}</figcaption> : null}
    </figure>
  );
}

function TextTab() {
  const [mode, setMode] = useToolState<Mode>("mode", "encode");
  const [input, setInput, loadSample] = useSampleInput<Mode>("input", (mode) => mode === "encode" ? t(SAMPLE_TEXT) : SAMPLE_IMAGE);
  const [urlSafe, setUrlSafe] = useToolState("urlSafe", false);
  const [padding, setPadding] = useToolState("padding", true);
  const [wrap, setWrap] = useToolState<Wrap>("wrap", "0");

  const result = useMemo(() => {
    if (input === "") return { output: "", error: null as string | null, bytes: null as Uint8Array | null };
    if (mode === "encode") {
      const bytes = utf8Encode(input);
      return { output: base64Encode(bytes, { urlSafe, padding, wrap: Number(wrap) }), error: null, bytes };
    }
    try {
      const bytes = base64Decode(input);
      return { output: "", error: null, bytes };
    } catch (error) {
      return { output: "", error: error instanceof Base64Error ? error : "This is not valid Base64.", bytes: null };
    }
  }, [input, mode, urlSafe, padding, wrap]);

  const decoded = useMemo(() => {
    if (mode !== "decode" || !result.bytes) return null;
    const bytes = result.bytes;
    const sniffed = sniffFileType(bytes);
    const declared = dataUrlMediaType(input);
    const isText = !sniffed?.image && looksLikeText(bytes);
    return { bytes, sniffed, declared, isText, text: isText ? utf8Decode(bytes) : "" };
  }, [mode, result.bytes, input]);

  const output = mode === "encode" ? result.output : (decoded?.text ?? "");

  return (
    <div className="space-y-4">
      <Toolbar>
        <Segmented label="Direction" value={mode} onChange={setMode} options={[{ value: "encode", label: "Encode" }, { value: "decode", label: "Decode" }]} />
        {mode === "encode" ? (
          <>
            <OptionSwitch label="URL-safe (- and _)" checked={urlSafe} onChange={setUrlSafe} />
            <OptionSwitch label="Padding (=)" checked={padding} onChange={setPadding} />
            <Choice label="Line wrap" value={wrap} onChange={setWrap} options={[{ value: "0", label: "None" }, { value: "64", label: "64 (PEM)" }, { value: "76", label: "76 (MIME)" }]} />
          </>
        ) : (
          <span className="text-sm text-muted-foreground">Standard and URL-safe are both accepted. Padding and line breaks are optional.</span>
        )}
      </Toolbar>
      <TwoPane>
        <InputPanel
          title={mode === "encode" ? "Text" : "Base64"}
          value={input}
          onChange={setInput}
          invalid={!!result.error}
          placeholder={mode === "encode" ? "Type or paste text to encode…" : "Paste Base64 or a data: URL to decode…"}
          meta={input ? byteCount(utf8Encode(input).length) : undefined}
          onSample={() => loadSample(mode)}
        >
          {result.error ? <Notice tone="error" className="mt-3"><ValidationMessage error={result.error} /></Notice> : null}
        </InputPanel>
        <OutputPanel
          title={mode === "encode" ? "Base64" : "Decoded"}
          value={output}
          meta={mode === "encode" ? (output ? characters(output.length) : undefined) : decoded ? byteCount(decoded.bytes.length) : undefined}
          placeholder={mode === "decode" && decoded && !decoded.isText ? "The decoded data is not text. See below." : undefined}
          actions={
            <>
              {mode === "decode" && decoded ? (
                <DownloadButton
                  getData={() => decoded.bytes as Uint8Array<ArrayBuffer>}
                  fileName={`decoded.${decoded.sniffed?.extension ?? (decoded.isText ? "txt" : "bin")}`}
                  type={decoded.sniffed?.mime ?? (decoded.isText ? "text/plain;charset=utf-8" : "application/octet-stream")}
                />
              ) : null}
              <SwapButton
                disabled={output === ""}
                onClick={() => {
                  setInput(output);
                  setMode(mode === "encode" ? "decode" : "encode");
                }}
              />
            </>
          }
        >
          {decoded && !decoded.isText ? (
            <div className="mt-3 space-y-3">
              <Notice tone="info">
                {decoded.sniffed ? t("This decodes to a {type} ({mime}).", { type: t(decoded.sniffed.label), mime: decoded.sniffed.mime }) : "This decodes to binary data, not text."} Use Download to save it.
              </Notice>
              {decoded.sniffed?.image ? (
                <ImagePreview bytes={decoded.bytes} mime={decoded.sniffed.mime} alt="Preview of the decoded image" />
              ) : (
                <div>
                  <div className="mb-1 text-xs text-muted-foreground">First bytes, in hex</div>
                  <code className="block rounded-lg border bg-muted/40 p-2.5 font-mono text-xs break-all">
                    {toHex(decoded.bytes.subarray(0, 96)).replace(/(..)/g, "$1 ").trim()}
                    {decoded.bytes.length > 96 ? " …" : ""}
                  </code>
                </div>
              )}
            </div>
          ) : null}
        </OutputPanel>
      </TwoPane>
    </div>
  );
}

const MAX_FILE = 64 * 1024 * 1024;

function FileTab() {
  useLocale();
  const [file, setFile] = useState<{ name: string; type: string; bytes: Uint8Array } | null>(null);
  const [error, setError] = useState<string | number | null>(null);
  const [busy, setBusy] = useState(false);
  const [urlSafe, setUrlSafe] = useToolState("fileUrlSafe", false);
  const [dataUrl, setDataUrl] = useToolState("fileDataUrl", false);

  const onFile = async (picked: File) => {
    setError(null);
    if (picked.size > MAX_FILE) {
      setFile(null);
      setError(picked.size);
      return;
    }
    setBusy(true);
    try {
      const bytes = new Uint8Array(await picked.arrayBuffer());
      setFile({ name: picked.name, type: picked.type, bytes });
    } catch {
      setFile(null);
      setError("The file could not be read.");
    } finally {
      setBusy(false);
    }
  };

  const sniffed = useMemo(() => (file ? sniffFileType(file.bytes) : null), [file]);
  const mime = file ? file.type || sniffed?.mime || "application/octet-stream" : "";
  const encoded = useMemo(() => {
    if (!file) return "";
    if (dataUrl) return `data:${mime};base64,${base64Encode(file.bytes)}`;
    return base64Encode(file.bytes, { urlSafe });
  }, [file, dataUrl, urlSafe, mime]);
  // Very long strings make a text box sluggish, so only the start is shown; Copy and Download use all of it.
  const shown = encoded.length > 200_000 ? `${encoded.slice(0, 200_000)}…` : encoded;

  return (
    <div className="space-y-4">
      <FileDrop onFile={onFile} busy={busy} hint="The file is read by your browser and encoded on your device. It is not uploaded." />
      {error ? <Notice tone="error">{typeof error === "number" ? t("File size {size} exceeds the {limit} limit.", { size: byteCount(error), limit: byteCount(MAX_FILE) }) : error}</Notice> : null}
      {file ? (
        <>
          <Toolbar>
            <OptionSwitch label="As a data: URL" checked={dataUrl} onChange={setDataUrl} />
            <OptionSwitch label="URL-safe alphabet" checked={urlSafe && !dataUrl} onChange={setUrlSafe} disabled={dataUrl} />
          </Toolbar>
          <Panel
            title="Base64"
            meta={<bdi translate="no">{file.name} · {byteCount(file.bytes.length)} → {characters(encoded.length)}</bdi>}
            actions={
              <>
                <DownloadButton getData={() => encoded} fileName={`${file.name}.b64.txt`} />
                <CopyButton value={encoded} withText />
              </>
            }
          >
            <CodeArea readOnly value={shown} aria-label="Base64 of the file" className="bg-muted/40" />
            {encoded.length > 200_000 ? <p className="mt-2 text-xs text-muted-foreground">Showing the first 200,000 characters. Copy and Download give you all of it.</p> : null}
            {sniffed?.image || mime.startsWith("image/") ? <ImagePreview bytes={file.bytes} mime={mime} alt={t("Preview of {file}", { file: file.name })} /> : null}
          </Panel>
        </>
      ) : null}
    </div>
  );
}

export default function Base64Tool() {
  const [tab, setTab] = useToolState("tab", "text");
  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList>
        <TabsTrigger value="text" className="px-3">Text</TabsTrigger>
        <TabsTrigger value="file" className="px-3">File</TabsTrigger>
      </TabsList>
      <TabsContent value="text" className="mt-3">
        <TextTab />
      </TabsContent>
      <TabsContent value="file" className="mt-3">
        <FileTab />
      </TabsContent>
    </Tabs>
  );
}
