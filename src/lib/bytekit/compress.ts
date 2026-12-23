import { concatBytes } from "./bytes";
import { InputError } from "./input-error";
// Gzip, zlib and raw deflate with the browser's own streams.

/** What goes around the compressed data. "deflate" is the zlib wrapper, as HTTP and the browsers call it. */
export type Wrapper = "gzip" | "deflate" | "deflate-raw";

export class CompressError extends InputError {}

/** Larger results are cut off here: a few kilobytes can unpack to gigabytes on purpose. */
export const UNPACK_LIMIT = 64_000_000;

/** Reads the wrapper off the first bytes. Raw deflate has none, so it cannot be told from other data. */
export function sniffWrapper(bytes: Uint8Array): Exclude<Wrapper, "deflate-raw"> | null {
  if (bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b && bytes[2] === 8) return "gzip";
  if (bytes.length > 2 && (bytes[0] & 15) === 8 && bytes[0] >> 4 <= 7 && ((bytes[0] << 8) | bytes[1]) % 31 === 0) return "deflate";
  return null;
}

export type GzipHeader = { name: string | null; modified: number | null };

/** What the packing program wrote into the header: the name of the file and when it was changed. */
export function gzipHeader(bytes: Uint8Array): GzipHeader | null {
  if (sniffWrapper(bytes) !== "gzip" || bytes.length < 18) return null;
  const flags = bytes[3];
  const seconds = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true);
  let at = 10;
  if (flags & 4) at += 2 + bytes[10] + (bytes[11] << 8);
  let name: string | null = null;
  if (flags & 8) {
    const end = bytes.indexOf(0, at);
    if (end > at) name = new TextDecoder("latin1").decode(bytes.subarray(at, end));
  }
  return { name, modified: seconds ? seconds * 1000 : null };
}

async function collect(stream: ReadableStream<Uint8Array>, limit: number): Promise<{ bytes: Uint8Array; cut: boolean; error: unknown }> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return { bytes: concatBytes(...chunks), cut: false, error: null };
      if (size + value.length > limit) {
        chunks.push(value.subarray(0, limit - size));
        void reader.cancel().catch(() => undefined);
        return { bytes: concatBytes(...chunks), cut: true, error: null };
      }
      chunks.push(value);
      size += value.length;
    }
  } catch (error) {
    // What came out before the fault still helps to see what it was.
    return { bytes: concatBytes(...chunks), cut: false, error };
  }
}

const streamOf = (bytes: Uint8Array): ReadableStream<Uint8Array<ArrayBuffer>> =>
  new ReadableStream({
    start(controller) {
      if (bytes.length) controller.enqueue(new Uint8Array(bytes));
      controller.close();
    },
  });

export async function compress(bytes: Uint8Array, wrapper: Wrapper): Promise<Uint8Array> {
  const { bytes: packed, error } = await collect(streamOf(bytes).pipeThrough(new CompressionStream(wrapper)), Number.POSITIVE_INFINITY);
  if (error) throw new CompressError("The browser could not compress this.");
  return packed;
}

export type Unpacked = {
  bytes: Uint8Array;
  wrapper: Wrapper;
  /** The result was larger than the limit, and only its beginning is here. */
  cut: boolean;
  /** The data broke off or was damaged, and this is what came out before that. */
  damaged: boolean;
};

export async function decompress(bytes: Uint8Array, wrapper: Wrapper | "auto" = "auto", limit = UNPACK_LIMIT): Promise<Unpacked> {
  if (!bytes.length) throw new CompressError("There is nothing to unpack yet.");
  const found = sniffWrapper(bytes);
  const tries: Wrapper[] = wrapper === "auto" ? (found ? [found, "deflate-raw"] : ["deflate-raw"]) : [wrapper];
  let best: Unpacked | null = null;
  for (const one of tries) {
    const { bytes: result, cut, error } = await collect(streamOf(bytes).pipeThrough(new DecompressionStream(one)), limit);
    if (!error) return { bytes: result, wrapper: one, cut, damaged: false };
    // Without a wrapper anything may look like a beginning, so a broken one is only shown for data that says what it is.
    if (one !== "deflate-raw" && result.length && !best) best = { bytes: result, wrapper: one, cut: false, damaged: true };
  }
  if (best) return best;
  if (wrapper !== "auto" && found && found !== wrapper) throw new CompressError(found === "gzip" ? "This is gzip data. Choose gzip, or let the format be found." : "This is zlib data. Choose zlib, or let the format be found.");
  if (found) throw new CompressError(found === "gzip" ? "This starts like gzip data, but the rest is missing or damaged." : "This starts like zlib data, but the rest is missing or damaged.");
  throw new CompressError("This is not gzip, zlib or deflate data.");
}
