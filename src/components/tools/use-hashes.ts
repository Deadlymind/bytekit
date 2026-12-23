"use client";

import { useEffect, useMemo, useState } from "react";
import { type Attempt, attempt, type Outcome, useOutcome } from "@/components/bench/use-outcome";
import { digest, hashBytes, hashFile, hmacBytes } from "@/lib/bytekit/hash";
import { HASH_ALGORITHMS, type HashAlgorithm } from "@/lib/bytekit/lists";
import { utf8Encode } from "@/lib/bytekit/bytes";

export type Digests = Record<HashAlgorithm, Uint8Array>;

/** Short texts are answered at once, by the same code that reads large files. */
const AT_ONCE = 100_000;
/** Files up to this size are read whole and hashed by the browser itself, larger ones piece by piece. */
const WHOLE = 32_000_000;

const all = (hash: (algorithm: HashAlgorithm) => Uint8Array): Digests => Object.fromEntries(HASH_ALGORITHMS.map((algorithm) => [algorithm, hash(algorithm)])) as Digests;
async function allLater(bytes: Uint8Array, key: Uint8Array | null, signal?: { aborted: boolean }): Promise<Digests | null> {
  const digests: Partial<Digests> = {};
  for (const algorithm of HASH_ALGORITHMS) {
    digests[algorithm] = await digest(algorithm, bytes, key ?? undefined);
    if (signal?.aborted) return null;
  }
  return digests as Digests;
}

/** All five hashes of a text. Without a usable key there are none. */
export function useTextHashes(text: string, key: Uint8Array | null, ready: boolean): Outcome<Digests> {
  const first = useMemo((): Attempt<Digests> => {
    if (!ready) return { result: null, error: null, pending: false };
    const bytes = utf8Encode(text);
    if (bytes.length <= AT_ONCE) return attempt(() => all((algorithm) => (key ? hmacBytes(algorithm, key, bytes) : hashBytes(algorithm, bytes))));
    return attempt(() => allLater(bytes, key) as Promise<Digests>);
  }, [text, key, ready]);
  return useOutcome(first);
}

export type FileJob = { file: File; key: Uint8Array | null; done: number; digests: Digests | null; failed: boolean };

/** Reads a file of any size and says how far it is. Another file or key starts anew. */
export function useFileHashes(file: File | null, key: Uint8Array | null, ready: boolean): FileJob | null {
  const [job, setJob] = useState<FileJob | null>(null);
  useEffect(() => {
    if (!file || !ready) return;
    const signal = { aborted: false };
    const tell = (change: Partial<FileJob>) => {
      if (!signal.aborted) setJob({ file, key, done: 0, digests: null, failed: false, ...change });
    };
    const read = async () => {
      if (file.size <= WHOLE) return allLater(new Uint8Array(await file.arrayBuffer()), key, signal);
      let told = 0;
      const digests = await hashFile(file, HASH_ALGORITHMS, {
        key: key ?? undefined,
        signal,
        onProgress: (done) => {
          const now = performance.now();
          if (now - told < 80) return;
          told = now;
          tell({ done });
        },
        yieldToUi: () => new Promise((resolve) => setTimeout(resolve, 0)),
      });
      return digests as Digests | null;
    };
    read().then(
      (digests) => {
        if (digests) tell({ done: file.size, digests });
      },
      () => tell({ failed: true }),
    );
    return () => {
      signal.aborted = true;
    };
  }, [file, key, ready]);
  return job && job.file === file && job.key === key ? job : null;
}
