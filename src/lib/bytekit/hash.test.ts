import { createHash, createHmac as nodeHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { fromHex, toHex, utf8Encode } from "./bytes";
import { algorithmsForHash, createHasher, digest, hashBytes, hashFile, hmacBytes, normalizeExpectedHash } from "./hash";
import { HASH_ALGORITHMS, type HashAlgorithm } from "./lists";

const hex = (algorithm: HashAlgorithm, text: string) => toHex(hashBytes(algorithm, utf8Encode(text)));
const nodeName = (a: HashAlgorithm) => a.replace("-", "").toLowerCase();

describe("MD5 (RFC 1321 test suite)", () => {
  const vectors: [string, string][] = [
    ["", "d41d8cd98f00b204e9800998ecf8427e"],
    ["a", "0cc175b9c0f1b6a831c399e269772661"],
    ["abc", "900150983cd24fb0d6963f7d28e17f72"],
    ["message digest", "f96b697d7cb7938d525a2f31aaf161d0"],
    ["abcdefghijklmnopqrstuvwxyz", "c3fcd3d76192e4007dfb496cca67e13b"],
    ["ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789", "d174ab98d277d9f5a5611c2c9f419d9f"],
    ["12345678901234567890123456789012345678901234567890123456789012345678901234567890", "57edf4a22be3c955ac49da2e2107b67a"],
  ];
  it.each(vectors)("MD5(%j)", (input, expected) => expect(hex("MD5", input)).toBe(expected));
});

describe("SHA-1 and SHA-2 (FIPS 180 / RFC 6234 vectors)", () => {
  const abc448 = "abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq";
  const abc896 = "abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu";

  it("SHA-1", () => {
    expect(hex("SHA-1", "")).toBe("da39a3ee5e6b4b0d3255bfef95601890afd80709");
    expect(hex("SHA-1", "abc")).toBe("a9993e364706816aba3e25717850c26c9cd0d89d");
    expect(hex("SHA-1", abc448)).toBe("84983e441c3bd26ebaae4aa1f95129e5e54670f1");
  });

  it("SHA-256", () => {
    expect(hex("SHA-256", "")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(hex("SHA-256", "abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(hex("SHA-256", abc448)).toBe("248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
  });

  it("SHA-384", () => {
    expect(hex("SHA-384", "")).toBe("38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b");
    expect(hex("SHA-384", "abc")).toBe("cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7");
    expect(hex("SHA-384", abc896)).toBe("09330c33f71147e83d192fc782cd1b4753111b173b3b05d22fa08086e3b0f712fcc7c71a557e2db966c3e9fa91746039");
  });

  it("SHA-512", () => {
    expect(hex("SHA-512", "")).toBe(
      "cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e",
    );
    expect(hex("SHA-512", "abc")).toBe(
      "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f",
    );
    expect(hex("SHA-512", abc896)).toBe(
      "8e959b75dae313da8cf4f72814fc143f8f7779c6eb9f7fa17299aeadb6889018501d289e4900f7e4331b99dec4b5433ac7d329eeb6dd26545e96e55b874be909",
    );
  });

  it("one million 'a' characters", () => {
    const million = new Uint8Array(1_000_000).fill(0x61);
    expect(toHex(hashBytes("SHA-1", million))).toBe("34aa973cd4c4daa4f61eeb2bdbad27316534016f");
    expect(toHex(hashBytes("SHA-256", million))).toBe("cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0");
    expect(toHex(hashBytes("SHA-512", million))).toBe(
      "e718483d0ce769644e2e42c7bc15b4638e1f98b13b2044285632a803afa973ebde0ff244877ea60a4cb0432ce577c31beb009c5c2c49aa2e4eadb217ad8cc09b",
    );
    expect(toHex(hashBytes("MD5", million))).toBe("7707d6ae4e027c70eea2a935c2296f21");
  });
});

describe("agreement with Node's crypto across block boundaries", () => {
  const lengths = [0, 1, 55, 56, 57, 63, 64, 65, 111, 112, 113, 119, 120, 127, 128, 129, 255, 256, 1000, 4097];
  for (const algorithm of HASH_ALGORITHMS) {
    it(algorithm, () => {
      for (const length of lengths) {
        const data = Uint8Array.from({ length }, (_, i) => (i * 131 + 7) & 255);
        expect(toHex(hashBytes(algorithm, data))).toBe(createHash(nodeName(algorithm)).update(data).digest("hex"));
      }
    });
  }

  it("gives the same result however the input is split", () => {
    const data = Uint8Array.from({ length: 5000 }, (_, i) => (i * 17) & 255);
    for (const algorithm of HASH_ALGORITHMS) {
      const whole = toHex(hashBytes(algorithm, data));
      const hasher = createHasher(algorithm);
      for (let i = 0; i < data.length; ) {
        const step = 1 + ((i * 7) % 211);
        hasher.update(data.subarray(i, i + step));
        i += step;
      }
      expect(toHex(hasher.digest())).toBe(whole);
    }
  });
});

describe("HMAC", () => {
  const key20 = new Uint8Array(20).fill(0x0b);
  const hiThere = utf8Encode("Hi There");
  const jefe = utf8Encode("Jefe");
  const what = utf8Encode("what do ya want for nothing?");

  it("HMAC-MD5 (RFC 2202)", () => {
    expect(toHex(hmacBytes("MD5", new Uint8Array(16).fill(0x0b), hiThere))).toBe("9294727a3638bb1c13f48ef8158bfc9d");
    expect(toHex(hmacBytes("MD5", jefe, what))).toBe("750c783e6ab0b503eaa86e310a5db738");
    expect(toHex(hmacBytes("MD5", new Uint8Array(16).fill(0xaa), new Uint8Array(50).fill(0xdd)))).toBe("56be34521d144c88dbb8c733f0e8b3f6");
  });

  it("HMAC-SHA-1 (RFC 2202)", () => {
    expect(toHex(hmacBytes("SHA-1", key20, hiThere))).toBe("b617318655057264e28bc0b6fb378c8ef146be00");
    expect(toHex(hmacBytes("SHA-1", jefe, what))).toBe("effcdf6ae5eb2fa2d27416d5f184df9c259a7c79");
    // Key longer than the block size.
    expect(toHex(hmacBytes("SHA-1", new Uint8Array(80).fill(0xaa), utf8Encode("Test Using Larger Than Block-Size Key - Hash Key First")))).toBe(
      "aa4ae5e15272d00e95705637ce8a3b55ed402112",
    );
  });

  it("HMAC-SHA-2 (RFC 4231 test cases 1, 2 and 6)", () => {
    expect(toHex(hmacBytes("SHA-256", key20, hiThere))).toBe("b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7");
    expect(toHex(hmacBytes("SHA-384", key20, hiThere))).toBe(
      "afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6",
    );
    expect(toHex(hmacBytes("SHA-512", key20, hiThere))).toBe(
      "87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854",
    );
    expect(toHex(hmacBytes("SHA-256", jefe, what))).toBe("5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843");
    expect(toHex(hmacBytes("SHA-512", jefe, what))).toBe(
      "164b7a7bfcf819e2e395fbe73b56e0a387bd64222e831fd610270cd7ea2505549758bf75c05a994a6d034f65f8f0e6fdcaeab1a34d4a6b4b636e070a38bce737",
    );
    const longKey = new Uint8Array(131).fill(0xaa);
    const message = utf8Encode("Test Using Larger Than Block-Size Key - Hash Key First");
    expect(toHex(hmacBytes("SHA-256", longKey, message))).toBe("60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54");
    expect(toHex(hmacBytes("SHA-384", longKey, message))).toBe(
      "4ece084485813e9088d2c63a041bc5b44f9ef1012a2b588f3cd11f05033ac4c60c2ef6ab4030fe8296248df163f44952",
    );
  });

  it("matches Node's HMAC for every algorithm and awkward key sizes", () => {
    for (const algorithm of HASH_ALGORITHMS) {
      for (const keyLength of [0, 1, 63, 64, 65, 127, 128, 129, 300]) {
        const key = Uint8Array.from({ length: keyLength }, (_, i) => (i * 29 + 3) & 255);
        const data = utf8Encode("The quick brown fox jumps over the lazy dog");
        expect(toHex(hmacBytes(algorithm, key, data))).toBe(nodeHmac(nodeName(algorithm), key).update(data).digest("hex"));
      }
    }
  });
});

describe("digest (Web Crypto with fallback)", () => {
  it("agrees with the built-in implementations", async () => {
    const data = utf8Encode("ByteKit ✓ naïve café 日本語");
    const key = utf8Encode("secret");
    for (const algorithm of HASH_ALGORITHMS) {
      expect(toHex(await digest(algorithm, data))).toBe(toHex(hashBytes(algorithm, data)));
      expect(toHex(await digest(algorithm, data, key))).toBe(toHex(hmacBytes(algorithm, key, data)));
      expect(toHex(await digest(algorithm, data, new Uint8Array(0)))).toBe(toHex(hmacBytes(algorithm, new Uint8Array(0), data)));
      expect(toHex(await digest(algorithm, data, key, undefined))).toBe(toHex(hmacBytes(algorithm, key, data)));
    }
  });
});

describe("hashFile", () => {
  const data = Uint8Array.from({ length: 300_000 }, (_, i) => (i * 13 + (i >> 8)) & 255);
  const blob = new Blob([data]);

  it("streams a file in chunks and reports progress", async () => {
    const progress: number[] = [];
    const result = await hashFile(blob, HASH_ALGORITHMS, { chunkSize: 65_536, onProgress: (done) => progress.push(done) });
    for (const algorithm of HASH_ALGORITHMS) {
      expect(toHex(result![algorithm])).toBe(createHash(nodeName(algorithm)).update(data).digest("hex"));
    }
    expect(progress[0]).toBe(0);
    expect(progress.at(-1)).toBe(data.length);
    expect(progress.length).toBe(1 + Math.ceil(data.length / 65_536));
  });

  it("computes HMACs when given a key", async () => {
    const key = utf8Encode("k");
    const result = await hashFile(blob, ["SHA-256"], { key, chunkSize: 1000 });
    expect(toHex(result!["SHA-256"])).toBe(nodeHmac("sha256", key).update(data).digest("hex"));
  });

  it("stops when aborted", async () => {
    const signal = { aborted: false };
    const result = await hashFile(blob, ["MD5"], { chunkSize: 1000, signal, onProgress: (done) => { if (done > 5000) signal.aborted = true; } });
    expect(result).toBeNull();
  });

  it("handles an empty file", async () => {
    const result = await hashFile(new Blob([]), ["MD5"]);
    expect(toHex(result!.MD5)).toBe("d41d8cd98f00b204e9800998ecf8427e");
  });
});

describe("expected hash helpers", () => {
  it("normalises pasted hashes", () => {
    expect(normalizeExpectedHash("  BA7816BF 8F01CFEA 414140DE 5DAE2223 B00361A3 96177A9C B410FF61 F20015AD ")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(normalizeExpectedHash("sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(normalizeExpectedHash("d41d8cd98f00b204e9800998ecf8427e  empty.txt")).toBe("d41d8cd98f00b204e9800998ecf8427e");
    // BSD, openssl, PowerShell and docker
    for (const line of ["MD5 (empty (1).txt) = d41d8cd98f00b204e9800998ecf8427e", "MD5(empty.txt)= d41d8cd98f00b204e9800998ecf8427e", "MD5             D41D8CD98F00B204E9800998ECF8427E                       C:\\empty.txt"]) {
      expect(normalizeExpectedHash(line), line).toBe("d41d8cd98f00b204e9800998ecf8427e");
    }
    const sha256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
    for (const line of [`SHA2-256(empty.txt)= ${sha256}`, `SHA256 (empty.txt) = ${sha256}`, `nginx@sha256:${sha256}`, `registry.example:5000/deck/nginx@sha256:${sha256}`]) {
      expect(normalizeExpectedHash(line), line).toBe(sha256);
    }
    // Another kind of hash of the same length must not pass as this one.
    expect(normalizeExpectedHash(`SHA3-256(empty.txt)= ${sha256}`)).not.toBe(sha256);
    expect(normalizeExpectedHash("ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=")).toBe("ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=");
  });

  it("guesses the algorithm from the length", () => {
    expect(algorithmsForHash("d41d8cd98f00b204e9800998ecf8427e")).toEqual(["MD5"]);
    expect(algorithmsForHash("a9993e364706816aba3e25717850c26c9cd0d89d")).toEqual(["SHA-1"]);
    expect(algorithmsForHash("ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=")).toEqual(["SHA-256"]);
    expect(algorithmsForHash("nope")).toEqual([]);
  });

  it("round-trips hex", () => {
    expect(toHex(fromHex("DE:AD be-ef 0x01")!)).toBe("deadbeef01");
    expect(fromHex("abc")).toBeNull();
    expect(fromHex("zz")).toBeNull();
  });
});
