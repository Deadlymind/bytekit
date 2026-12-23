/**
 * Incremental MD5, SHA-1, SHA-256, SHA-384 and SHA-512, plus HMAC over any of them.
 *
 * The browser's Web Crypto API hashes a whole buffer in one call, which is used for text and small files
 * (see {@link digest}). It cannot hash a stream and has no MD5, so large files and MD5 go through these
 * implementations instead, which accept data chunk by chunk.
 */

import { withoutEnd } from "./bytes";
import { HASH_ALGORITHMS, type HashAlgorithm } from "./lists";

export const HASH_INFO: Record<HashAlgorithm, { bits: number; blockSize: number; broken: boolean; note: string }> = {
  MD5: { bits: 128, blockSize: 64, broken: true, note: "Broken: collisions can be made in seconds. Fine for checksums against accidental corruption, not for security." },
  "SHA-1": { bits: 160, blockSize: 64, broken: true, note: "Broken: practical collisions exist. Do not use it for signatures, certificates or passwords." },
  "SHA-256": { bits: 256, blockSize: 64, broken: false, note: "The usual choice for file checksums and signatures." },
  "SHA-384": { bits: 384, blockSize: 128, broken: false, note: "SHA-512 with a different start value, cut to 384 bits." },
  "SHA-512": { bits: 512, blockSize: 128, broken: false, note: "The longest SHA-2 digest; fast on 64-bit hardware." },
};

export interface Hasher {
  update(data: Uint8Array): Hasher;
  /** Finishes the hash. The hasher must not be used afterwards. */
  digest(): Uint8Array;
}

/** Buffers input into fixed-size blocks and appends the Merkle–Damgård padding. */
abstract class BlockHasher implements Hasher {
  private readonly buffer: Uint8Array;
  private buffered = 0;
  private total = 0;
  private finished = false;

  protected constructor(
    private readonly blockSize: 64 | 128,
    private readonly littleEndianLength: boolean,
  ) {
    this.buffer = new Uint8Array(blockSize);
  }

  protected abstract compress(block: Uint8Array, offset: number): void;
  protected abstract output(): Uint8Array;

  update(data: Uint8Array): this {
    if (this.finished) throw new Error("digest() was already called");
    const size = this.blockSize;
    let pos = 0;
    this.total += data.length;
    if (this.buffered > 0) {
      const take = Math.min(size - this.buffered, data.length);
      this.buffer.set(data.subarray(0, take), this.buffered);
      this.buffered += take;
      pos = take;
      if (this.buffered < size) return this;
      this.compress(this.buffer, 0);
      this.buffered = 0;
    }
    while (pos + size <= data.length) {
      this.compress(data, pos);
      pos += size;
    }
    if (pos < data.length) {
      this.buffer.set(data.subarray(pos));
      this.buffered = data.length - pos;
    }
    return this;
  }

  digest(): Uint8Array {
    if (this.finished) throw new Error("digest() was already called");
    this.finished = true;
    const size = this.blockSize;
    const lengthBytes = size === 64 ? 8 : 16;
    const bitsHigh = Math.floor(this.total / 0x20000000) >>> 0;
    const bitsLow = ((this.total % 0x20000000) * 8) >>> 0;
    const buffer = this.buffer;
    buffer[this.buffered++] = 0x80;
    if (this.buffered > size - lengthBytes) {
      buffer.fill(0, this.buffered);
      this.compress(buffer, 0);
      this.buffered = 0;
    }
    buffer.fill(0, this.buffered);
    const view = new DataView(buffer.buffer);
    if (this.littleEndianLength) {
      view.setUint32(size - 8, bitsLow, true);
      view.setUint32(size - 4, bitsHigh, true);
    } else {
      view.setUint32(size - 8, bitsHigh, false);
      view.setUint32(size - 4, bitsLow, false);
    }
    this.compress(buffer, 0);
    return this.output();
  }
}

// ---------------------------------------------------------------------------------------------
// Constants. The SHA-2 round constants are the fractional parts of the cube roots of the first 80
// primes, and the start values are fractional parts of square roots of primes. They are derived
// here with exact integer arithmetic, and checked by the RFC test vectors in the unit tests.
// ---------------------------------------------------------------------------------------------

function integerRoot(n: bigint, k: 2 | 3): bigint {
  if (n < 2n) return n;
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / k));
  for (;;) {
    const y = k === 2 ? (x + n / x) >> 1n : (2n * x + n / (x * x)) / 3n;
    if (y >= x) return x;
    x = y;
  }
}

function firstPrimes(count: number): number[] {
  const primes: number[] = [];
  for (let n = 2; primes.length < count; n++) {
    if (primes.every((p) => n % p !== 0)) primes.push(n);
  }
  return primes;
}

const MASK64 = (1n << 64n) - 1n;
const PRIMES = firstPrimes(80);
const fracSqrt64 = (p: number) => integerRoot(BigInt(p) << 128n, 2) & MASK64;
const fracCbrt64 = (p: number) => integerRoot(BigInt(p) << 192n, 3) & MASK64;
const high32 = (v: bigint) => Number(v >> 32n) | 0;
const low32 = (v: bigint) => Number(v & 0xffffffffn) | 0;

const K512 = PRIMES.map(fracCbrt64);
const K512_HI = Int32Array.from(K512, high32);
const K512_LO = Int32Array.from(K512, low32);
const K256 = K512_HI.subarray(0, 64);
const INIT_512 = PRIMES.slice(0, 8).map(fracSqrt64);
const INIT_384 = PRIMES.slice(8, 16).map(fracSqrt64);
const INIT_256 = INIT_512.map(high32);

const MD5_K = Int32Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0);
const MD5_S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];

// ---------------------------------------------------------------------------------------------

class Md5 extends BlockHasher {
  private a = 0x67452301;
  private b = 0xefcdab89 | 0;
  private c = 0x98badcfe | 0;
  private d = 0x10325476;
  private readonly m = new Int32Array(16);

  constructor() {
    super(64, true);
  }

  protected compress(p: Uint8Array, o: number): void {
    const m = this.m;
    for (let i = 0; i < 16; i++, o += 4) m[i] = p[o] | (p[o + 1] << 8) | (p[o + 2] << 16) | (p[o + 3] << 24);
    let a = this.a;
    let b = this.b;
    let c = this.c;
    let d = this.d;
    for (let i = 0; i < 64; i++) {
      let f: number;
      let g: number;
      if (i < 16) {
        f = (b & c) | (~b & d);
        g = i;
      } else if (i < 32) {
        f = (d & b) | (~d & c);
        g = (5 * i + 1) & 15;
      } else if (i < 48) {
        f = b ^ c ^ d;
        g = (3 * i + 5) & 15;
      } else {
        f = c ^ (b | ~d);
        g = (7 * i) & 15;
      }
      const sum = (a + f + MD5_K[i] + m[g]) | 0;
      const s = MD5_S[((i >> 4) << 2) | (i & 3)];
      a = d;
      d = c;
      c = b;
      b = (b + ((sum << s) | (sum >>> (32 - s)))) | 0;
    }
    this.a = (this.a + a) | 0;
    this.b = (this.b + b) | 0;
    this.c = (this.c + c) | 0;
    this.d = (this.d + d) | 0;
  }

  protected output(): Uint8Array {
    const out = new Uint8Array(16);
    const view = new DataView(out.buffer);
    view.setInt32(0, this.a, true);
    view.setInt32(4, this.b, true);
    view.setInt32(8, this.c, true);
    view.setInt32(12, this.d, true);
    return out;
  }
}

class Sha1 extends BlockHasher {
  private readonly h = Int32Array.of(0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0);
  private readonly w = new Int32Array(80);

  constructor() {
    super(64, false);
  }

  protected compress(p: Uint8Array, o: number): void {
    const w = this.w;
    for (let i = 0; i < 16; i++, o += 4) w[i] = (p[o] << 24) | (p[o + 1] << 16) | (p[o + 2] << 8) | p[o + 3];
    for (let i = 16; i < 80; i++) {
      const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16];
      w[i] = (x << 1) | (x >>> 31);
    }
    const h = this.h;
    let a = h[0];
    let b = h[1];
    let c = h[2];
    let d = h[3];
    let e = h[4];
    for (let i = 0; i < 80; i++) {
      let f: number;
      let k: number;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) | 0;
      e = d;
      d = c;
      c = (b << 30) | (b >>> 2);
      b = a;
      a = t;
    }
    h[0] = (h[0] + a) | 0;
    h[1] = (h[1] + b) | 0;
    h[2] = (h[2] + c) | 0;
    h[3] = (h[3] + d) | 0;
    h[4] = (h[4] + e) | 0;
  }

  protected output(): Uint8Array {
    const out = new Uint8Array(20);
    const view = new DataView(out.buffer);
    for (let i = 0; i < 5; i++) view.setInt32(i * 4, this.h[i], false);
    return out;
  }
}

class Sha256 extends BlockHasher {
  private readonly h = Int32Array.from(INIT_256);
  private readonly w = new Int32Array(64);

  constructor() {
    super(64, false);
  }

  protected compress(p: Uint8Array, o: number): void {
    const w = this.w;
    for (let i = 0; i < 16; i++, o += 4) w[i] = (p[o] << 24) | (p[o + 1] << 16) | (p[o + 2] << 8) | p[o + 3];
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15];
      const y = w[i - 2];
      const s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
      const s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    const h = this.h;
    let a = h[0];
    let b = h[1];
    let c = h[2];
    let d = h[3];
    let e = h[4];
    let f = h[5];
    let g = h[6];
    let hh = h[7];
    for (let i = 0; i < 64; i++) {
      const s1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const t1 = (hh + s1 + ((e & f) ^ (~e & g)) + K256[i] + w[i]) | 0;
      const s0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const t2 = (s0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    h[0] = (h[0] + a) | 0;
    h[1] = (h[1] + b) | 0;
    h[2] = (h[2] + c) | 0;
    h[3] = (h[3] + d) | 0;
    h[4] = (h[4] + e) | 0;
    h[5] = (h[5] + f) | 0;
    h[6] = (h[6] + g) | 0;
    h[7] = (h[7] + hh) | 0;
  }

  protected output(): Uint8Array {
    const out = new Uint8Array(32);
    const view = new DataView(out.buffer);
    for (let i = 0; i < 8; i++) view.setInt32(i * 4, this.h[i], false);
    return out;
  }
}

const TWO_32 = 4294967296;

/** SHA-512 and SHA-384. 64-bit words are kept as pairs of 32-bit halves, which is much faster than BigInt. */
class Sha512 extends BlockHasher {
  private readonly hi: Int32Array;
  private readonly lo: Int32Array;
  private readonly wh = new Int32Array(80);
  private readonly wl = new Int32Array(80);

  constructor(private readonly outputBytes: 48 | 64) {
    super(128, false);
    const init = outputBytes === 64 ? INIT_512 : INIT_384;
    this.hi = Int32Array.from(init, high32);
    this.lo = Int32Array.from(init, low32);
  }

  protected compress(p: Uint8Array, o: number): void {
    const wh = this.wh;
    const wl = this.wl;
    for (let i = 0; i < 16; i++, o += 8) {
      wh[i] = (p[o] << 24) | (p[o + 1] << 16) | (p[o + 2] << 8) | p[o + 3];
      wl[i] = (p[o + 4] << 24) | (p[o + 5] << 16) | (p[o + 6] << 8) | p[o + 7];
    }
    for (let i = 16; i < 80; i++) {
      const xh = wh[i - 15];
      const xl = wl[i - 15];
      // rotr 1 ^ rotr 8 ^ shr 7
      const s0h = ((xh >>> 1) | (xl << 31)) ^ ((xh >>> 8) | (xl << 24)) ^ (xh >>> 7);
      const s0l = ((xl >>> 1) | (xh << 31)) ^ ((xl >>> 8) | (xh << 24)) ^ ((xl >>> 7) | (xh << 25));
      const yh = wh[i - 2];
      const yl = wl[i - 2];
      // rotr 19 ^ rotr 61 ^ shr 6
      const s1h = ((yh >>> 19) | (yl << 13)) ^ ((yl >>> 29) | (yh << 3)) ^ (yh >>> 6);
      const s1l = ((yl >>> 19) | (yh << 13)) ^ ((yh >>> 29) | (yl << 3)) ^ ((yl >>> 6) | (yh << 26));
      const low = (wl[i - 16] >>> 0) + (s0l >>> 0) + (wl[i - 7] >>> 0) + (s1l >>> 0);
      wl[i] = low | 0;
      wh[i] = (wh[i - 16] + s0h + wh[i - 7] + s1h + Math.floor(low / TWO_32)) | 0;
    }
    const hi = this.hi;
    const lo = this.lo;
    let ah = hi[0], al = lo[0];
    let bh = hi[1], bl = lo[1];
    let ch = hi[2], cl = lo[2];
    let dh = hi[3], dl = lo[3];
    let eh = hi[4], el = lo[4];
    let fh = hi[5], fl = lo[5];
    let gh = hi[6], gl = lo[6];
    let hh = hi[7], hl = lo[7];
    for (let i = 0; i < 80; i++) {
      // Sigma1(e) = rotr 14 ^ rotr 18 ^ rotr 41
      const s1h = ((eh >>> 14) | (el << 18)) ^ ((eh >>> 18) | (el << 14)) ^ ((el >>> 9) | (eh << 23));
      const s1l = ((el >>> 14) | (eh << 18)) ^ ((el >>> 18) | (eh << 14)) ^ ((eh >>> 9) | (el << 23));
      const chh = (eh & fh) ^ (~eh & gh);
      const chl = (el & fl) ^ (~el & gl);
      const t1low = (hl >>> 0) + (s1l >>> 0) + (chl >>> 0) + (K512_LO[i] >>> 0) + (wl[i] >>> 0);
      const t1l = t1low | 0;
      const t1h = (hh + s1h + chh + K512_HI[i] + wh[i] + Math.floor(t1low / TWO_32)) | 0;
      // Sigma0(a) = rotr 28 ^ rotr 34 ^ rotr 39
      const s0h = ((ah >>> 28) | (al << 4)) ^ ((al >>> 2) | (ah << 30)) ^ ((al >>> 7) | (ah << 25));
      const s0l = ((al >>> 28) | (ah << 4)) ^ ((ah >>> 2) | (al << 30)) ^ ((ah >>> 7) | (al << 25));
      const majh = (ah & bh) ^ (ah & ch) ^ (bh & ch);
      const majl = (al & bl) ^ (al & cl) ^ (bl & cl);
      const t2low = (s0l >>> 0) + (majl >>> 0);
      const t2l = t2low | 0;
      const t2h = (s0h + majh + Math.floor(t2low / TWO_32)) | 0;
      hh = gh;
      hl = gl;
      gh = fh;
      gl = fl;
      fh = eh;
      fl = el;
      const elow = (dl >>> 0) + (t1l >>> 0);
      el = elow | 0;
      eh = (dh + t1h + Math.floor(elow / TWO_32)) | 0;
      dh = ch;
      dl = cl;
      ch = bh;
      cl = bl;
      bh = ah;
      bl = al;
      const alow = (t1l >>> 0) + (t2l >>> 0);
      al = alow | 0;
      ah = (t1h + t2h + Math.floor(alow / TWO_32)) | 0;
    }
    const add = (i: number, h: number, l: number) => {
      const low = (lo[i] >>> 0) + (l >>> 0);
      lo[i] = low | 0;
      hi[i] = (hi[i] + h + Math.floor(low / TWO_32)) | 0;
    };
    add(0, ah, al);
    add(1, bh, bl);
    add(2, ch, cl);
    add(3, dh, dl);
    add(4, eh, el);
    add(5, fh, fl);
    add(6, gh, gl);
    add(7, hh, hl);
  }

  protected output(): Uint8Array {
    const full = new Uint8Array(64);
    const view = new DataView(full.buffer);
    for (let i = 0; i < 8; i++) {
      view.setInt32(i * 8, this.hi[i], false);
      view.setInt32(i * 8 + 4, this.lo[i], false);
    }
    return full.slice(0, this.outputBytes);
  }
}

export function createHasher(algorithm: HashAlgorithm): Hasher {
  switch (algorithm) {
    case "MD5":
      return new Md5();
    case "SHA-1":
      return new Sha1();
    case "SHA-256":
      return new Sha256();
    case "SHA-384":
      return new Sha512(48);
    case "SHA-512":
      return new Sha512(64);
  }
}

/** One-shot hash with the built-in implementations (synchronous). */
export function hashBytes(algorithm: HashAlgorithm, data: Uint8Array): Uint8Array {
  return createHasher(algorithm).update(data).digest();
}

class Hmac implements Hasher {
  private readonly inner: Hasher;
  private readonly outer: Hasher;

  constructor(algorithm: HashAlgorithm, key: Uint8Array) {
    const blockSize = HASH_INFO[algorithm].blockSize;
    const k = new Uint8Array(blockSize);
    k.set(key.length > blockSize ? hashBytes(algorithm, key) : key);
    const ipad = k.map((b) => b ^ 0x36);
    const opad = k.map((b) => b ^ 0x5c);
    this.inner = createHasher(algorithm).update(ipad);
    this.outer = createHasher(algorithm).update(opad);
  }

  update(data: Uint8Array): this {
    this.inner.update(data);
    return this;
  }

  digest(): Uint8Array {
    return this.outer.update(this.inner.digest()).digest();
  }
}

/** Incremental HMAC (RFC 2104). */
export function createHmac(algorithm: HashAlgorithm, key: Uint8Array): Hasher {
  return new Hmac(algorithm, key);
}

export function hmacBytes(algorithm: HashAlgorithm, key: Uint8Array, data: Uint8Array): Uint8Array {
  return createHmac(algorithm, key).update(data).digest();
}

type SubtleLike = Pick<SubtleCrypto, "digest" | "importKey" | "sign">;

function defaultSubtle(): SubtleLike | undefined {
  return typeof globalThis.crypto !== "undefined" ? globalThis.crypto.subtle : undefined;
}

/**
 * Hashes a buffer that is already in memory. SHA-1 and SHA-2 use the browser's Web Crypto when it is
 * available (it is only exposed on HTTPS and localhost); MD5, which Web Crypto does not offer, and any
 * other case fall back to the built-in implementations. With a `key` the result is an HMAC.
 */
export async function digest(
  algorithm: HashAlgorithm,
  data: Uint8Array,
  key?: Uint8Array,
  subtle: SubtleLike | undefined = defaultSubtle(),
): Promise<Uint8Array> {
  if (algorithm !== "MD5" && subtle) {
    try {
      const input = data as Uint8Array<ArrayBuffer>;
      if (!key) return new Uint8Array(await subtle.digest(algorithm, input));
      // Web Crypto rejects an empty HMAC key, although HMAC itself allows one.
      if (key.length > 0) {
        const cryptoKey = await subtle.importKey("raw", key as Uint8Array<ArrayBuffer>, { name: "HMAC", hash: algorithm }, false, ["sign"]);
        return new Uint8Array(await subtle.sign("HMAC", cryptoKey, input));
      }
    } catch {
      // Fall through to the built-in implementation.
    }
  }
  return key ? hmacBytes(algorithm, key, data) : hashBytes(algorithm, data);
}

export interface SliceableBlob {
  readonly size: number;
  slice(start: number, end: number): { arrayBuffer(): Promise<ArrayBuffer> };
}

export interface HashFileOptions {
  /** When set, every result is an HMAC with this key. */
  key?: Uint8Array;
  chunkSize?: number;
  onProgress?: (bytesDone: number, total: number) => void;
  signal?: { readonly aborted: boolean };
  /** Called between chunks so the page can stay responsive. */
  yieldToUi?: () => Promise<void>;
}

/**
 * Hashes a file chunk by chunk, so memory use stays flat however large the file is. All requested
 * algorithms are fed from a single pass over the data. Resolves to null if `signal` is aborted.
 */
export async function hashFile(
  file: SliceableBlob,
  algorithms: HashAlgorithm[],
  options: HashFileOptions = {},
): Promise<Record<string, Uint8Array> | null> {
  const chunkSize = options.chunkSize ?? 2 * 1024 * 1024;
  const hashers = algorithms.map((a) => (options.key ? createHmac(a, options.key) : createHasher(a)));
  let offset = 0;
  options.onProgress?.(0, file.size);
  while (offset < file.size) {
    if (options.signal?.aborted) return null;
    const end = Math.min(offset + chunkSize, file.size);
    const chunk = new Uint8Array(await file.slice(offset, end).arrayBuffer());
    for (const hasher of hashers) hasher.update(chunk);
    offset = end;
    options.onProgress?.(offset, file.size);
    if (options.yieldToUi) await options.yieldToUi();
  }
  if (options.signal?.aborted) return null;
  const result: Record<string, Uint8Array> = {};
  algorithms.forEach((a, i) => {
    result[a] = hashers[i].digest();
  });
  return result;
}

/** "SHA256 (deck.tar) = …" from BSD, "SHA2-256(deck.tar)= …" from openssl, and PowerShell with the algorithm in front and the path behind. */
const PRINTED = /^(?:md5|sha-?1|sha(?:2-|-)?(?:256|384|512))(?:\s*\(.*\)\s*=\s*|\s+)([0-9a-f]{32,128})(?:\s|$)/i;

/** Tidies a pasted hash so it can be compared: strips spaces, a `sha256:` style prefix, the name of an image and a trailing file name. */
export function normalizeExpectedHash(input: string): string {
  let text = input.trim();
  const printed = PRINTED.exec(text);
  if (printed) return printed[1].toLowerCase();
  const prefix = /^(?:\S+@)?(md5|sha-?1|sha-?256|sha-?384|sha-?512)\s*[:=-]\s*/i.exec(text);
  if (prefix) text = text.slice(prefix[0].length);
  // `sha256sum` output: "<hash>  filename"
  const firstToken = text.split(/\s+/)[0] ?? "";
  if (/^[0-9a-f]{32,}$/i.test(firstToken)) return firstToken.toLowerCase();
  const joined = text.replace(/[\s:]+/g, "");
  return /^[0-9a-f]+$/i.test(joined) ? joined.toLowerCase() : text.replace(/\s+/g, "");
}

/** Guesses which algorithms could have produced a hash of this length (hex or Base64). */
export function algorithmsForHash(normalized: string): HashAlgorithm[] {
  const isHex = /^[0-9a-f]+$/i.test(normalized);
  return HASH_ALGORITHMS.filter((a) => {
    const bytes = HASH_INFO[a].bits / 8;
    if (isHex && normalized.length === bytes * 2) return true;
    const b64 = withoutEnd(normalized, "=");
    return !isHex && b64.length === Math.ceil((bytes * 4) / 3);
  });
}
