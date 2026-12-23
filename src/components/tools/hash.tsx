"use client";

import { type CSSProperties, useDeferredValue, useMemo } from "react";
import { useBench, useTool } from "@/components/bench/bench";
import s from "@/components/bench/bench.module.css";
import { Facts, FileCard, Pane, Panes, Remark, ResultActions, Trouble, Writing } from "@/components/bench/parts";
import { attempt } from "@/components/bench/use-outcome";
import { errorText } from "@/components/say/said";
import { whole } from "@/components/say/whole";
import { Choice, Field } from "@/components/ui/fields";
import { t } from "@/i18n";
import { keyBytes, writeHash } from "@/lib/bench/run/result";
import { base64Encode, toHex, utf8Encode, withoutEnd } from "@/lib/bytekit/bytes";
import { byteCount } from "@/lib/bytekit/display";
import { algorithmsForHash, HASH_INFO, normalizeExpectedHash } from "@/lib/bytekit/hash";
import { HASH_ALGORITHMS } from "@/lib/bytekit/lists";
import { useLocale } from "@/use-locale";
import own from "./tools.module.css";
import { type Digests, useFileHashes, useTextHashes } from "./use-hashes";

/** The algorithm whose result is the wanted one, however it is written. */
function matching(digests: Digests, wanted: string) {
  const bare = withoutEnd(wanted, "=");
  return HASH_ALGORITHMS.find((algorithm) => {
    const bytes = digests[algorithm];
    return toHex(bytes) === wanted.toLowerCase() || base64Encode(bytes, { padding: false }) === bare || base64Encode(bytes, { urlSafe: true, padding: false }) === bare;
  });
}

function Compared({ digests, expected }: { digests: Digests; expected: string }) {
  const lang = useLocale();
  const wanted = normalizeExpectedHash(expected);
  if (!wanted) return null;
  const match = matching(digests, wanted);
  if (match) {
    return (
      <Remark level="good">
        {t("The expected hash matches the {algorithm} result.", { algorithm: match })}
        {HASH_INFO[match].broken ? ` ${t("{algorithm} detects accidental corruption only, not deliberate tampering.", { algorithm: match })}` : ""}
      </Remark>
    );
  }
  const candidates = algorithmsForHash(wanted);
  return (
    <Remark level="bad">
      {t("The expected hash does not match any result.")}{" "}
      {candidates.length ? t("Its length fits {algorithms}, so the data differs from what was hashed.", { algorithms: new Intl.ListFormat(lang, { type: "disjunction" }).format(candidates) }) : t("Its length does not fit any of these algorithms, so check that all of it was pasted.")}
    </Remark>
  );
}

export default function Hash() {
  useLocale();
  const { state, set } = useTool("hash");
  const { opened } = useBench();
  const { input, algorithm, format, hmac, key, keyEncoding, expected } = state;
  const { result: secret, error: keyError } = useMemo(() => attempt(() => (hmac ? keyBytes(key, keyEncoding) : null)), [hmac, key, keyEncoding]);
  const [text, usedKey] = [useDeferredValue(input), useDeferredValue(secret)];
  const ready = !hmac || (!keyError && secret !== null);
  const file = opened?.file ?? null;
  const ofText = useTextHashes(text, usedKey, ready && !file);
  const job = useFileHashes(file, usedKey, ready);
  const digests = !ready ? null : file ? (job?.digests ?? null) : ofText.result;
  const main = digests ? writeHash(digests[algorithm], format) : "";
  const pending = (!file && (ofText.pending || text !== input)) || usedKey !== secret;
  const percent = file?.size ? Math.floor(((job?.done ?? 0) / file.size) * 100) : 0;
  const { bits, broken } = HASH_INFO[algorithm];
  const size = useMemo(() => utf8Encode(text).length, [text]);
  return (
    <Panes lean>
      <Writing label={file ? "File" : "Text"} value={input} placeholder="Type or paste a text, or drop a file of any size. An empty text has a hash too." meta={file ? undefined : whole(t("{size} as UTF-8", { size: byteCount(size) }))} onChange={(next) => set({ input: next })} file={<FileCard />}>
        <div className={own.sheet}>
          {hmac ? (
            <>
              <Field print label="Secret key" value={key} placeholder={t("The shared secret")} hint={t("Never kept and never sent.")} onChange={(event) => set({ key: event.target.value })} />
              <Choice
                label="The key is"
                value={keyEncoding}
                options={[
                  { value: "text", label: "Text (UTF-8)" },
                  { value: "hex", label: "Hex" },
                  { value: "base64", label: "Base64" },
                ]}
                onChange={(next) => set({ keyEncoding: next })}
              />
            </>
          ) : null}
          <Field print label="Compare with a hash you were given" value={expected} placeholder={t("Paste a checksum")} onChange={(event) => set({ expected: event.target.value })} />
        </div>
        {hmac && keyError ? <Trouble>{errorText(keyError)}</Trouble> : null}
      </Writing>
      <Pane label={hmac ? `HMAC ${algorithm}` : algorithm} meta={t("{count} bits", { count: bits })} actions={<ResultActions text={main} pending={pending} file={file ? { name: file.name, ending: algorithm.toLowerCase().replace("-", "") } : { name: algorithm.toLowerCase(), ending: "txt" }} why={hmac && keyError ? "The key cannot be read" : undefined} />}>
        <div className={own.digest} aria-busy={pending || undefined}>
          {main ? (
            <output className={s.said} data-value="" dir="ltr">
              {main}
            </output>
          ) : file && job?.failed ? (
            <p>{t("{name} could not be read. It may have been moved or changed.", { name: file.name })}</p>
          ) : file && ready ? (
            <div className={own.progress} role="progressbar" aria-label={t("Reading the file")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} style={{ "--part": `${percent}%` } as CSSProperties}>
              <span>{t("Reading the file: {percent} %", { percent })}</span>
            </div>
          ) : (
            <p>{ready ? t("The hash appears here.") : t("The hash appears here as soon as the key can be read.")}</p>
          )}
        </div>
        {digests ? <Compared digests={digests} expected={expected} /> : null}
        {broken ? <Remark level="warn">{t("{algorithm} can be forged on purpose. Use it to notice accidents or to match an old checksum, not for anything that has to be safe.", { algorithm })}</Remark> : null}
        <Facts long pending={pending} facts={HASH_ALGORITHMS.filter((other) => other !== algorithm).map((other) => ({ label: other, value: digests ? writeHash(digests[other], format) : "" }))} />
        <Remark>{file ? t("The hashes are made from the bytes of the file. It is read here and not uploaded.") : t("Text is hashed as UTF-8, exactly as it stands. A space or a line break at the end changes every hash.")}</Remark>
      </Pane>
    </Panes>
  );
}
