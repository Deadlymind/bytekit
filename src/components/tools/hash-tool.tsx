"use client";

import { byteCount } from "@/lib/bytekit/display";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge, Choice, CopyButton, FileDrop, InputPanel, Notice, OptionSwitch, Panel, Segmented, Toolbar } from "@/components/kit/ui";
import { useAsync, useSampleInput, useToolState } from "@/components/kit/store";
import { base64Decode, base64Encode, fromHex, toHex, utf8Encode } from "@/lib/bytekit/bytes";
import { HASH_ALGORITHMS, HASH_INFO, algorithmsForHash, digest, hashFile, normalizeExpectedHash, type HashAlgorithm } from "@/lib/bytekit/hash";

type OutputFormat = "hex" | "HEX" | "base64";
type KeyEncoding = "text" | "hex" | "base64";
type Digests = Partial<Record<HashAlgorithm, Uint8Array>>;

const FORMATS: { value: OutputFormat; label: string }[] = [
  { value: "hex", label: "hex" },
  { value: "HEX", label: "HEX" },
  { value: "base64", label: "Base64" },
];

/** Files up to this size are read whole and hashed with Web Crypto; larger ones are streamed. */
const WHOLE_FILE_LIMIT = 32 * 1024 * 1024;

function format(bytes: Uint8Array, as: OutputFormat): string {
  if (as === "base64") return base64Encode(bytes);
  return toHex(bytes, as === "HEX");
}

function parseKey(text: string, encoding: KeyEncoding): { key: Uint8Array | null; error: string | null } {
  if (encoding === "text") return { key: utf8Encode(text), error: null };
  if (text.trim() === "") return { key: new Uint8Array(0), error: null };
  if (encoding === "hex") {
    const key = fromHex(text);
    return key ? { key, error: null } : { key: null, error: "The key is not valid hex (it needs an even number of hex digits)." };
  }
  try {
    return { key: base64Decode(text), error: null };
  } catch {
    return { key: null, error: "The key is not valid Base64." };
  }
}

function Results({ digests, as, expected, pending }: { digests: Digests | null; as: OutputFormat; expected: string; pending?: boolean }) {
  const lang = useLocale();
  const wanted = normalizeExpectedHash(expected);
  const candidates = wanted ? algorithmsForHash(wanted) : [];
  const matches = (algorithm: HashAlgorithm): boolean => {
    const bytes = digests?.[algorithm];
    if (!bytes || !wanted) return false;
    return toHex(bytes) === wanted.toLowerCase() || base64Encode(bytes) === wanted || base64Encode(bytes, { padding: false }) === wanted.replace(/=+$/, "") || base64Encode(bytes, { urlSafe: true }) === wanted.replace(/=+$/, "");
  };
  const matched = HASH_ALGORITHMS.find(matches);

  return (
    <div className="space-y-3">
      <div className={`overflow-hidden rounded-xl border bg-card ${pending ? "opacity-60" : ""}`} aria-busy={pending || undefined}>
        {HASH_ALGORITHMS.map((algorithm) => {
          const bytes = digests?.[algorithm];
          const text = bytes ? format(bytes, as) : "";
          const isMatch = matches(algorithm);
          return (
            <div key={algorithm} className={`flex items-start gap-3 border-b px-3 py-2.5 last:border-b-0 ${isMatch ? "bg-emerald-500/10" : ""}`}>
              <div className="w-24 shrink-0 sm:w-40">
                <div className="font-mono text-sm font-semibold">{algorithm}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  <Badge>{HASH_INFO[algorithm].bits} bits</Badge>
                  {HASH_INFO[algorithm].broken ? <Badge tone="warn">not for security</Badge> : null}
                  {isMatch ? <Badge tone="ok">matches</Badge> : null}
                </div>
              </div>
              <output className="min-w-0 flex-1 pt-0.5 font-mono text-[13px] break-all" translate="no" dir="ltr" aria-label={t("{algorithm} hash", { algorithm })}>
                {text || <span className="text-muted-foreground">—</span>}
              </output>
              <CopyButton value={text} label={`Copy ${algorithm}`} className="shrink-0" />
            </div>
          );
        })}
      </div>
      {wanted && digests ? (
        matched ? (
          <Notice tone="ok">
            {t("The expected hash matches the {algorithm} result.", { algorithm: matched })}
            {HASH_INFO[matched].broken ? " " + t("{algorithm} detects accidental corruption only, not deliberate tampering.", { algorithm: matched }) : ""}
          </Notice>
        ) : (
          <Notice tone="error">
            The expected hash does not match any result.
            {candidates.length > 0 ? " " + t("Its length fits {algorithms}, so the data differs from what was hashed.", { algorithms: new Intl.ListFormat(lang, { type: "disjunction" }).format(candidates) }) : " Its length does not fit any of these algorithms, so check that all of it was pasted."}
          </Notice>
        )
      ) : null}
    </div>
  );
}

function useHashOptions() {
  const baseId = useId();
  const [as, setAs] = useToolState<OutputFormat>("format", "hex");
  const [hmac, setHmac] = useToolState("hmac", false);
  const [keyText, setKeyText] = useToolState("key", "", { secret: true });
  const [keyEncoding, setKeyEncoding] = useToolState<KeyEncoding>("keyEncoding", "text");
  const [expected, setExpected] = useToolState("expected", "");
  const parsedKey = hmac ? parseKey(keyText, keyEncoding) : { key: null, error: null };

  return {
    as,
    hmac,
    key: hmac ? parsedKey.key : null,
    keyError: parsedKey.error,
    expected,
    controls: (
      <div className="space-y-3">
        <Toolbar>
          <Segmented label="Output format" value={as} onChange={setAs} options={FORMATS} />
          <OptionSwitch label="HMAC (keyed hash)" checked={hmac} onChange={setHmac} />
        </Toolbar>
        {hmac ? (
          <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3">
            <div className="min-w-56 flex-1">
              <Label htmlFor={`${baseId}-key`} className="mb-1.5 text-xs font-medium text-muted-foreground">
                Secret key
              </Label>
              <Input
                id={`${baseId}-key`}
                value={keyText}
                onChange={(e) => setKeyText(e.target.value)}
                placeholder="The shared secret"
                spellCheck={false}
                autoComplete="off"
                aria-invalid={!!parsedKey.error || undefined}
                className="font-mono text-[13px] md:text-[13px]"
              />
            </div>
            <Choice label="Key is" value={keyEncoding} onChange={setKeyEncoding} options={[{ value: "text", label: "Text (UTF-8)" }, { value: "hex", label: "Hex" }, { value: "base64", label: "Base64" }]} />
            <p className="w-full text-xs text-muted-foreground">The key stays in this tab&apos;s memory. It is never stored, even with “Remember input” on.</p>
            {parsedKey.error ? <Notice tone="error" className="w-full">{parsedKey.error}</Notice> : null}
          </div>
        ) : null}
        <div>
          <Label htmlFor={`${baseId}-expected`} className="mb-1.5 text-xs font-medium text-muted-foreground">
            Compare with an expected hash (optional)
          </Label>
          <Input
            id={`${baseId}-expected`}
            value={expected}
            onChange={(e) => setExpected(e.target.value)}
            placeholder="Paste a checksum to check it against the results"
            spellCheck={false}
            autoComplete="off"
            className="font-mono text-[13px] md:text-[13px]"
          />
        </div>
      </div>
    ),
  };
}

function TextTab() {
  const [input, setInput, loadSample] = useSampleInput<"fox">("input", () => t("The quick brown fox jumps over the lazy dog"));
  const options = useHashOptions();
  const keyHex = options.key ? toHex(options.key) : "none";
  const result = useAsync<Digests>(`${options.hmac}|${keyHex}|${input}`, async () => {
    const data = utf8Encode(input);
    const out: Digests = {};
    if (options.hmac && !options.key) return out;
    await Promise.all(
      HASH_ALGORITHMS.map(async (algorithm) => {
        out[algorithm] = await digest(algorithm, data, options.key ?? undefined);
      }),
    );
    return out;
  });
  const hasResult = result.value && Object.keys(result.value).length > 0;

  return (
    <div className="space-y-4">
      <InputPanel
        title="Text"
        value={input}
        onChange={setInput}
        placeholder="Type or paste text to hash. An empty input has a hash too."
        meta={`${byteCount(utf8Encode(input).length)} ${t("as UTF-8")}`}
        onSample={() => loadSample("fox")}
      />
      {options.controls}
      <Results digests={hasResult ? result.value : null} as={options.as} expected={options.expected} pending={result.pending} />
      <p className="text-xs text-muted-foreground">
        Text is hashed as UTF-8 bytes, exactly as typed. A trailing space or line break changes every hash.
      </p>
    </div>
  );
}

interface FileJob {
  name: string;
  size: number;
  done: number;
  digests: Digests | null;
  engine: string;
  error: string | null;
  seconds: number;
}

function FileTab() {
  useLocale();
  const options = useHashOptions();
  const [job, setJob] = useState<FileJob | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const signal = useRef<{ aborted: boolean } | null>(null);
  const running = !!job && !job.digests && !job.error;

  const start = async (picked: File, key: Uint8Array | null) => {
    if (signal.current) signal.current.aborted = true;
    const mine = { aborted: false };
    signal.current = mine;
    setFile(picked);
    const started = performance.now();
    const base = { name: picked.name, size: picked.size, done: 0, digests: null, error: null, seconds: 0 };
    try {
      if (picked.size <= WHOLE_FILE_LIMIT) {
        setJob({ ...base, engine: "Web Crypto (MD5 built in)" });
        const data = new Uint8Array(await picked.arrayBuffer());
        const out: Digests = {};
        for (const algorithm of HASH_ALGORITHMS) {
          out[algorithm] = await digest(algorithm, data, key ?? undefined);
          if (mine.aborted) return;
        }
        setJob({ ...base, done: picked.size, digests: out, engine: "Web Crypto (MD5 built in)", seconds: (performance.now() - started) / 1000 });
        return;
      }
      setJob({ ...base, engine: "streamed in 2 MB chunks" });
      let lastPaint = 0;
      const out = await hashFile(picked, HASH_ALGORITHMS, {
        key: key ?? undefined,
        signal: mine,
        onProgress: (done) => {
          const now = performance.now();
          if (now - lastPaint > 80 || done === picked.size) {
            lastPaint = now;
            setJob((current) => (current && !mine.aborted ? { ...current, done } : current));
          }
        },
        yieldToUi: () => new Promise((resolve) => setTimeout(resolve, 0)),
      });
      if (!out || mine.aborted) return;
      setJob({ ...base, done: picked.size, digests: out, engine: "streamed in 2 MB chunks", seconds: (performance.now() - started) / 1000 });
    } catch {
      if (!mine.aborted) setJob({ ...base, engine: "", error: "The file could not be read. It may have been moved or changed." });
    }
  };

  const cancel = () => {
    if (signal.current) signal.current.aborted = true;
    setJob(null);
    setFile(null);
  };

  const keyReady = !options.hmac || !!options.key;
  const percent = job && job.size > 0 ? Math.floor((job.done / job.size) * 100) : 100;
  const [hashedWith, setHashedWith] = useState("");
  const keyId = options.hmac ? (options.key ? toHex(options.key) : "invalid") : "none";

  return (
    <div className="space-y-4">
      <FileDrop
        busy={running}
        onFile={(picked) => {
          setHashedWith(keyId);
          if (keyReady) void start(picked, options.key);
        }}
        hint="Any size. The file is read from your disk in pieces and hashed on your device; it is not uploaded."
      />
      {options.controls}
      {file && hashedWith !== keyId && !running ? (
        <Notice tone="info">
          The HMAC settings changed since this file was hashed.{" "}
          <Button
            type="button"
            variant="link"
            className="h-auto p-0 align-baseline"
            disabled={!keyReady}
            onClick={() => {
              setHashedWith(keyId);
              void start(file, options.key);
            }}
          >
            Hash it again
          </Button>
        </Notice>
      ) : null}
      {job ? (
        <Panel
          title={<bdi translate="no">{job.name}</bdi>}
          meta={`${byteCount(job.size)}${job.digests ? ` · ${job.seconds < 0.1 ? t("under 0.1") : job.seconds.toFixed(1)} s · ${t(job.engine)}` : ""}`}
          actions={
            running ? (
              <Button type="button" variant="ghost" size="sm" onClick={cancel}>
                Cancel
              </Button>
            ) : null
          }
        >
          {running ? (
            <div>
              <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Hashing progress">
                <div className="h-full bg-brand transition-[width] duration-100" style={{ width: `${percent}%` }} />
              </div>
              <p className="tabular mt-2 text-xs text-muted-foreground">
                {percent}% · {byteCount(job.done)} / {byteCount(job.size)}
              </p>
            </div>
          ) : job.error ? (
            <Notice tone="error">{job.error}</Notice>
          ) : (
            <p className="text-sm text-muted-foreground">Done. {options.hmac ? "These are HMAC values for the key above." : "These are the plain hashes of the file's bytes."}</p>
          )}
        </Panel>
      ) : null}
      <Results digests={job?.digests ?? null} as={options.as} expected={options.expected} />
    </div>
  );
}

export default function HashTool() {
  const lang = useLocale();
  const [tab, setTab] = useToolState("tab", "text");
  const note = useMemo(() => new Intl.ListFormat(lang).format(HASH_ALGORITHMS.filter((a) => HASH_INFO[a].broken)), [lang]);
  return (
    <div className="space-y-4">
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
      <Notice tone="warn">
        {t("{algorithms} are unsuitable for security because collisions can be created deliberately. Use them only to detect accidental corruption or to match a legacy checksum. Never use any of these functions on their own to store passwords.", { algorithms: note })}
      </Notice>
    </div>
  );
}
