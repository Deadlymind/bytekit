import { deflateRawSync, deflateSync, gunzipSync, gzipSync, inflateRawSync, inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { utf8Decode, utf8Encode } from "./bytes";
import { compress, decompress, gzipHeader, sniffWrapper } from "./compress";

const text = "The quick brown card jumps over the lazy reader. ".repeat(40);
const bytes = utf8Encode(text);
const plain = (data: Uint8Array) => new Uint8Array(data);

describe("compressing", () => {
  it("makes data that zlib itself can unpack", async () => {
    expect(gunzipSync(await compress(bytes, "gzip")).toString()).toBe(text);
    expect(inflateSync(await compress(bytes, "deflate")).toString()).toBe(text);
    expect(inflateRawSync(await compress(bytes, "deflate-raw")).toString()).toBe(text);
    expect((await compress(bytes, "gzip")).length).toBeLessThan(bytes.length / 5);
  });

  it("packs nothing at all into a valid empty file", async () => {
    expect(gunzipSync(await compress(new Uint8Array(0), "gzip"))).toHaveLength(0);
  });
});

describe("unpacking", () => {
  it.each([
    ["gzip", gzipSync(bytes)],
    ["deflate", deflateSync(bytes)],
    ["deflate-raw", deflateRawSync(bytes)],
  ] as const)("finds out by itself that it is %s", async (wrapper, packed) => {
    const found = await decompress(plain(packed));
    expect(found.wrapper).toBe(wrapper);
    expect(utf8Decode(found.bytes)).toBe(text);
    expect([found.cut, found.damaged]).toEqual([false, false]);
  });

  it("stops at the limit instead of filling the memory", async () => {
    const bomb = plain(gzipSync(new Uint8Array(3_000_000)));
    expect(bomb.length).toBeLessThan(5000);
    const found = await decompress(bomb, "auto", 100_000);
    expect(found.bytes).toHaveLength(100_000);
    expect(found.cut).toBe(true);
  });

  it("shows what came out before the data broke off", async () => {
    const long = utf8Encode(Array.from({ length: 30_000 }, (_, index) => `line ${index * 7919}`).join("\n"));
    const packed = plain(gzipSync(long));
    const found = await decompress(packed.subarray(0, packed.length - 4000));
    expect(found.damaged).toBe(true);
    expect(found.bytes.length).toBeGreaterThan(1000);
    expect(utf8Decode(long).startsWith(utf8Decode(found.bytes.subarray(0, 1000)))).toBe(true);
  });

  it("says why nothing comes out", async () => {
    await expect(decompress(new Uint8Array(0))).rejects.toThrow("nothing to unpack");
    await expect(decompress(utf8Encode("just a sentence, not packed at all"))).rejects.toThrow("not gzip, zlib or deflate");
    await expect(decompress(plain(gzipSync(bytes)), "deflate")).rejects.toThrow("This is gzip data");
  });
});

describe("the wrapper", () => {
  it("is known by its first bytes", () => {
    expect(sniffWrapper(plain(gzipSync("a")))).toBe("gzip");
    expect(sniffWrapper(plain(deflateSync("a")))).toBe("deflate");
    expect(sniffWrapper(utf8Encode("plain text"))).toBe(null);
    expect(sniffWrapper(new Uint8Array([0x1f, 0x8b]))).toBe(null);
  });

  it("may hold the name and the date of a file", () => {
    const packed = plain(gzipSync("a"));
    const named = new Uint8Array([...packed.subarray(0, 3), 8, 0x80, 0x16, 0x9b, 0x66, 0, 3, ...utf8Encode("notes.txt"), 0, ...packed.subarray(10)]);
    expect(gzipHeader(named)).toEqual({ name: "notes.txt", modified: 0x669b1680 * 1000 });
    expect(gzipHeader(packed)).toEqual({ name: null, modified: null });
    expect(gunzipSync(named).toString()).toBe("a");
  });
});
