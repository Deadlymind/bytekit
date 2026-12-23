import { describe, expect, it } from "vitest";
import { base64Decode, utf8Encode } from "./bytes";
import { createUlidGenerator, createUuidV7Generator, inspectId, nanoid, nanoidEntropy, type RandomSource, styleUuid, ulid, uuidV4, uuidV7 } from "./ids";
import { isValidTimeZone, NANOID_ALPHABET } from "./lists";
import { readJson } from "./json";
import { JwtError, cleanToken, decodeJwt, describeAlgorithm, explainClaims, signHmacJwt, tokenValidity, verifyHmacSignature } from "./jwt";
import { calendarFacts, clockChange, detectUnit, exactOffset, formatOffset, humanInZone, isoInZone, isoOf, offsetMinutes, parseTime, parseWallTime, relativeTime, toUnit, wallTime, wallTimeToInput, zonedTimeToUtc } from "./time";

const JWT_IO = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
// RFC 7515, appendix A.1.
const RFC_7515 =
  "eyJ0eXAiOiJKV1QiLA0KICJhbGciOiJIUzI1NiJ9.eyJpc3MiOiJqb2UiLA0KICJleHAiOjEzMDA4MTkzODAsDQogImh0dHA6Ly9leGFtcGxlLmNvbS9pc19yb290Ijp0cnVlfQ.dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const RFC_7515_KEY = "AyM1SysPpbyDfgZld3umj1qzKObwVMkoqQ-EstJQLr_T-1qS0gZH75aKtMN3Yj0iPS4hcgUuTwjAzZr1Z9CAow";

describe("JWT decoding", () => {
  it("splits and decodes a token", () => {
    const jwt = decodeJwt(JWT_IO);
    expect(jwt.header).toEqual({ alg: "HS256", typ: "JWT" });
    expect(jwt.payload).toEqual({ sub: "1234567890", name: "John Doe", iat: 1516239022 });
    expect(jwt.algorithm).toBe("HS256");
    expect(jwt.signature.length).toBe(32);
    expect(jwt.signingInput).toBe(JWT_IO.slice(0, JWT_IO.lastIndexOf(".")));
  });

  it("decodes the RFC 7515 example", () => {
    const jwt = decodeJwt(RFC_7515);
    expect(jwt.header).toEqual({ typ: "JWT", alg: "HS256" });
    expect(jwt.payload).toEqual({ iss: "joe", exp: 1300819380, "http://example.com/is_root": true });
  });

  it("tolerates Bearer prefixes, quotes and line breaks", () => {
    expect(cleanToken(`Authorization: Bearer ${JWT_IO}`)).toBe(JWT_IO);
    expect(cleanToken(`"${JWT_IO}"`)).toBe(JWT_IO);
    expect(decodeJwt(`  bearer ${JWT_IO.slice(0, 40)}\n${JWT_IO.slice(40)}  `).payload?.name).toBe("John Doe");
  });

  it("explains what is wrong with a bad token", () => {
    expect(() => decodeJwt("")).toThrow(JwtError);
    expect(() => decodeJwt("abc.def")).toThrow(/three parts/);
    expect(() => decodeJwt("a.b.c.d.e")).toThrow(/encrypted/);
    expect(() => decodeJwt("!!!.e30.sig")).toThrow(/Base64URL/);
    expect(() => decodeJwt("bm90IGpzb24.e30.sig")).toThrow(/not valid JSON/);
  });

  it("keeps a non-JSON payload as text", () => {
    const jwt = decodeJwt("eyJhbGciOiJub25lIn0.aGVsbG8.");
    expect(jwt.payload).toBeNull();
    expect(jwt.payloadText).toBe("hello");
    expect(jwt.signature.length).toBe(0);
    expect(describeAlgorithm(jwt.algorithm).text).toMatch(/Unsigned/);
  });
});

describe("what stands in a token", () => {
  const part = (text: string) => Buffer.from(text).toString("base64url");
  const jwt = decodeJwt(`${part('{"alg":"HS256","typ":"JWT"}')}.${part('{"sub":12345678901234567890,"rate":1.10,"name":"Zo\\u00eb","role":"reader","role":"owner"}')}.c2ln`);

  it("keeps every digit of a long ID", () => {
    // JSON.parse and JSON.stringify make 12345678901234567000 and 1.1 of these.
    expect(jwt.payloadJson).toBe('{\n  "sub": 12345678901234567890,\n  "rate": 1.10,\n  "name": "Zoë",\n  "role": "reader",\n  "role": "owner"\n}');
    const claims = explainClaims(jwt.written ?? { type: "word", raw: "null" }, 0);
    expect(claims.map(({ claim, value }) => `${claim}=${value}`)).toEqual(["sub=12345678901234567890", "rate=1.10", "name=Zoë", "role=reader", "role=owner"]);
  });

  it("says when a name is there twice, and uses the last one like every program", () => {
    expect(jwt.repeated).toEqual(["role"]);
    expect(jwt.payload?.role).toBe("owner");
  });
});

describe("JWT claims", () => {
  const claimsOf = (payload: object, at: number) => explainClaims(readJson(JSON.stringify(payload)).root, at);
  const now = Date.UTC(2025, 0, 1, 12, 0, 0);
  const seconds = Math.floor(now / 1000);

  it("reads time claims as dates and judges them", () => {
    const claims = claimsOf({ iss: "auth.example", exp: seconds + 3600, nbf: seconds - 60, iat: seconds - 60, aud: ["a", "b"], custom: { a: 1 } }, now);
    const by = Object.fromEntries(claims.map((c) => [c.claim, c]));
    expect(by.exp.status).toBe("ok");
    expect(by.exp.time).toBe(now + 3_600_000);
    expect(by.nbf.status).toBe("ok");
    expect(by.iat).toMatchObject({ status: "info", time: now - 60_000 });
    expect(by.iss.name).toBe("Issuer");
    expect(by.aud.raw).toEqual(["a", "b"]);
    expect(by.custom.name).toBe("Custom claim");
    expect(by.custom.value).toBe('{"a":1}');
  });

  it("flags expired and not-yet-valid tokens", () => {
    expect(claimsOf({ exp: seconds - 7200 }, now)[0]).toMatchObject({ status: "bad", time: now - 7_200_000 });
    expect(claimsOf({ nbf: seconds + 86400 * 3 }, now)[0].status).toBe("bad");
    expect(tokenValidity({ exp: seconds - 1 }, now).state).toBe("expired");
    expect(tokenValidity({ exp: seconds + 90 }, now)).toEqual({ state: "valid" });
    expect(tokenValidity({ nbf: seconds + 90, exp: seconds + 900 }, now).state).toBe("not-yet-valid");
    expect(tokenValidity({ sub: "x" }, now)).toMatchObject({ state: "no-expiry", why: expect.stringContaining("never expires") });
    expect(tokenValidity({ exp: "tomorrow" }, now)).toMatchObject({ state: "no-expiry", why: expect.stringContaining("not a number") });
    expect(tokenValidity({ exp: 1e300 }, now)).toEqual({ state: "no-expiry", why: "Out of range for a date." });
  });

  it("warns about milliseconds and non-numeric dates", () => {
    expect(claimsOf({ exp: now + 60_000 }, now)[0].status).toBe("warn");
    // Read as what they are meant to be, not as a year far away.
    expect(claimsOf({ exp: now + 60_000 }, now)[0].time).toBe(now + 60_000);
    expect(claimsOf({ exp: "tomorrow" }, now)[0]).toMatchObject({ status: "warn", problem: "Should be a number of seconds since 1970-01-01 UTC." });
    expect(claimsOf({ iat: 1e300 }, now)[0]).toMatchObject({ status: "warn", problem: "Out of range for a date." });
  });
});

describe("JWT signature verification", () => {
  it("verifies the jwt.io example with its secret", async () => {
    const jwt = decodeJwt(JWT_IO);
    expect((await verifyHmacSignature(jwt, utf8Encode("your-256-bit-secret")))?.valid).toBe(true);
    const wrong = await verifyHmacSignature(jwt, utf8Encode("wrong"));
    expect(wrong?.valid).toBe(false);
    expect(wrong?.expected).not.toBe(jwt.signatureB64);
    expect((await verifyHmacSignature(jwt, new Uint8Array(0)))?.valid).toBe(false);
  });

  it("verifies the RFC 7515 example with its binary key", async () => {
    const result = await verifyHmacSignature(decodeJwt(RFC_7515), base64Decode(RFC_7515_KEY));
    expect(result).toEqual({ valid: true, algorithm: "HS256", expected: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk" });
  });

  it("detects a tampered payload", async () => {
    const [h, , s] = JWT_IO.split(".");
    const forged = `${h}.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkbWluIiwiaWF0IjoxNTE2MjM5MDIyfQ.${s}`;
    expect((await verifyHmacSignature(decodeJwt(forged), utf8Encode("your-256-bit-secret")))?.valid).toBe(false);
  });

  it("handles HS384 and HS512, and declines other algorithms", async () => {
    const secret = utf8Encode("a-test-secret");
    for (const alg of ["HS256", "HS384", "HS512"]) {
      const token = await signHmacJwt({ alg, typ: "JWT" }, { sub: "1" }, secret);
      expect((await verifyHmacSignature(decodeJwt(token), secret))?.valid).toBe(true);
      expect((await verifyHmacSignature(decodeJwt(token), utf8Encode("other")))?.valid).toBe(false);
    }
    expect(await verifyHmacSignature({ algorithm: "RS256", signingInput: "a.b", signature: new Uint8Array(1) }, secret)).toBeNull();
    expect(describeAlgorithm("RS256")).toEqual({ text: "{scheme} signs with a private key and verifies with the public key.", values: { scheme: "RSA PKCS#1 v1.5 (SHA-256)" } });
  });
});

// A repeatable byte source: counts upwards from a seed.
function counter(seed = 0): RandomSource {
  let n = seed;
  return (count) => Uint8Array.from({ length: count }, () => n++ & 255);
}

describe("UUID v4 and v7", () => {
  it("sets the version and variant bits", () => {
    const ones: RandomSource = (n) => new Uint8Array(n).fill(0xff);
    const zeros: RandomSource = (n) => new Uint8Array(n);
    expect(uuidV4(ones)).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
    expect(uuidV4(zeros)).toBe("00000000-0000-4000-8000-000000000000");
    for (let i = 0; i < 50; i++) expect(uuidV4()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(new Set(Array.from({ length: 1000 }, () => uuidV4())).size).toBe(1000);
  });

  it("puts the millisecond timestamp first in v7", () => {
    const ms = 0x017f22e279b0; // the RFC 9562 example time
    const id = uuidV7(counter(), () => ms);
    expect(id).toMatch(/^017f22e2-79b0-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(inspectId(id)).toMatchObject({ version: 7, timestamp: ms });
  });

  it("keeps v7 IDs in order, even within one millisecond and when the clock steps back", () => {
    let clock = 1_700_000_000_000;
    const next = createUuidV7Generator(undefined, () => clock);
    const ids: string[] = [];
    for (let i = 0; i < 6000; i++) {
      if (i === 3000) clock += 5;
      if (i === 4000) clock -= 3;
      ids.push(next());
    }
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("formats in other styles", () => {
    const id = "0189f7ea-ae2f-7ccc-8b62-8f2b2f1c4a57";
    expect(styleUuid(id, "upper")).toBe(id.toUpperCase());
    expect(styleUuid(id, "nodash")).toBe("0189f7eaae2f7ccc8b628f2b2f1c4a57");
    expect(styleUuid(id, "braces")).toBe(`{${id}}`);
    expect(styleUuid(id, "urn")).toBe(`urn:uuid:${id}`);
  });
});

describe("UUID inspector (RFC 9562 test vectors)", () => {
  const when = Date.UTC(2022, 1, 22, 19, 22, 22);

  it("reads the timestamp out of v1, v6 and v7", () => {
    expect(inspectId("C232AB00-9414-11EC-B3C8-9F6BDECED846")).toMatchObject({ kind: "uuid", version: 1, timestamp: when, canonical: "c232ab00-9414-11ec-b3c8-9f6bdeced846" });
    expect(inspectId("1EC9414C-232A-6B00-B3C8-9F6BDECED846")).toMatchObject({ version: 6, timestamp: when });
    expect(inspectId("017F22E2-79B0-7CC3-98C4-DC0C0C07398F")).toMatchObject({ version: 7, timestamp: when });
    const v1 = inspectId("c232ab00-9414-11ec-b3c8-9f6bdeced846")!;
    expect(v1.fields.find((f) => f.label === "Clock sequence")?.value).toBe("13256");
    expect(v1.fields.find((f) => f.label === "Node")?.value).toContain("9f:6b:de:ce:d8:46");
  });

  it("identifies the other versions and special values", () => {
    expect(inspectId("919108f7-52d1-4320-9bac-f847db4148a8")).toMatchObject({ version: 4, timestamp: null });
    expect(inspectId("5df41881-3aed-3515-88a7-2f4a814cf09e")?.version).toBe(3);
    expect(inspectId("2ed6657d-e927-568b-95e1-2665a8aea6a2")?.version).toBe(5);
    expect(inspectId("00000000-0000-0000-0000-000000000000")?.summary).toMatch(/Nil/);
    expect(inspectId("ffffffff-ffff-ffff-ffff-ffffffffffff")?.summary).toMatch(/Max/);
    expect(inspectId("{919108f7-52d1-4320-9bac-f847db4148a8}")?.version).toBe(4);
    expect(inspectId("urn:uuid:919108f752d143209bacf847db4148a8")?.version).toBe(4);
    expect(inspectId("919108f7-52d1-4320-0bac-f847db4148a8")?.version).toBeNull(); // NCS variant
    expect(inspectId("not-a-uuid")).toBeNull();
  });
});

describe("ULID", () => {
  it("encodes the time in the first ten characters", () => {
    const id = ulid(counter(), () => 1469918176385);
    expect(id).toHaveLength(26);
    expect(id.slice(0, 10)).toBe("01ARYZ6S41");
    expect(id).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(inspectId(id)).toMatchObject({ kind: "ulid", timestamp: 1469918176385 });
    expect(inspectId("01ARYZ6S41TSV4RRFFQ69G5FAV")?.timestamp).toBe(1469918176385);
  });

  it("is monotonic within a millisecond", () => {
    const next = createUlidGenerator(undefined, () => 1_700_000_000_000);
    const ids = Array.from({ length: 2000 }, () => next());
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(2000);
    expect(new Set(ids.map((id) => id.slice(0, 10))).size).toBe(1);
  });

  it("carries into the next character when incrementing", () => {
    const max: RandomSource = (n) => new Uint8Array(n).fill(0xff);
    const next = createUlidGenerator(max, () => 1000);
    const first = next();
    const second = next();
    expect(first.slice(10)).toBe("ZZZZZZZZZZZZZZZZ");
    // The random part is full, so the generator moves on to the next millisecond.
    expect(second > first).toBe(true);
    expect(inspectId(second)?.timestamp).toBe(1001);
  });
});

describe("NanoID", () => {
  it("has the requested length and alphabet", () => {
    expect(nanoid()).toMatch(/^[A-Za-z0-9_-]{21}$/);
    expect(nanoid(10, "abc")).toMatch(/^[abc]{10}$/);
    expect(nanoid(64, "0123456789abcdef")).toMatch(/^[0-9a-f]{64}$/);
    expect(new Set(NANOID_ALPHABET).size).toBe(64);
    expect(new Set(Array.from({ length: 500 }, () => nanoid())).size).toBe(500);
  });

  it("uses every symbol about equally (no modulo bias)", () => {
    const alphabet = "abcde";
    const counts = new Map<string, number>();
    for (const char of nanoid(50_000, alphabet)) counts.set(char, (counts.get(char) ?? 0) + 1);
    for (const char of alphabet) {
      expect(counts.get(char)).toBeGreaterThan(9_400);
      expect(counts.get(char)).toBeLessThan(10_600);
    }
  });

  it("rejects bad settings and reports entropy", () => {
    expect(() => nanoid(10, "a")).toThrow();
    expect(() => nanoid(0)).toThrow();
    expect(nanoidEntropy(21, NANOID_ALPHABET)).toBe(126);
    expect(nanoidEntropy(10, "aabb")).toBe(10);
  });
});

describe("timestamps", () => {
  it("detects the unit from the size of the number", () => {
    expect(detectUnit(1_700_000_000)).toBe("s");
    expect(detectUnit(1_700_000_000_000)).toBe("ms");
    expect(detectUnit(1_700_000_000_000_000)).toBe("us");
    expect(detectUnit(1.7e18)).toBe("ns");
    expect(detectUnit(0)).toBe("s");
  });

  it("parses Unix timestamps", () => {
    expect(parseTime("1700000000")).toEqual({ ms: 1_700_000_000_000, finer: "", kind: "unix", unit: "s", guessed: true, notes: [] });
    expect(parseTime("1700000000123").ms).toBe(1_700_000_000_123);
    expect(parseTime("1700000000123456")).toMatchObject({ ms: 1_700_000_000_123, finer: "456", unit: "us" });
    expect(parseTime("1700000000123456789")).toMatchObject({ ms: 1_700_000_000_123, finer: "456789", unit: "ns" });
    expect(parseTime("1700000000.5").ms).toBe(1_700_000_000_500);
    expect(parseTime("-86400").ms).toBe(-86_400_000);
    expect(parseTime("1700000000", "ms")).toMatchObject({ ms: 1_700_000_000, guessed: false });
    expect(parseTime("1,700,000,000").ms).toBe(1_700_000_000_000);
    expect(parseTime("1.7e9").ms).toBe(1_700_000_000_000);
    expect(parseTime("1700000000,5").ms).toBe(1_700_000_000_500);
    expect(() => parseTime("99999999999999999999999")).toThrow();
  });

  it("loses no millisecond of a number with a fraction", () => {
    // A double makes 1696053981780.99… of this, and of every ninth like it.
    expect(isoOf(parseTime("1696053981.781"))).toBe("2023-09-30T06:06:21.781Z");
    for (let ms = 1_696_053_981_000; ms < 1_696_053_983_000; ms += 1) {
      const seconds = `${Math.floor(ms / 1000)}.${String(ms % 1000).padStart(3, "0")}`;
      expect(parseTime(seconds).ms).toBe(ms);
      expect(parseTime(`-${seconds}`).ms).toBe(-ms);
    }
  });

  it("keeps the digits below a millisecond", () => {
    for (const text of ["1700000000.123456789", "1700000000123456789", "2023-11-14T22:13:20.123456789Z", "2023-11-15 03:43:20.123456789 +0530 IST"]) {
      const time = parseTime(text);
      expect(isoOf(time)).toBe("2023-11-14T22:13:20.123456789Z");
      expect(isoInZone(time.ms, "Asia/Kolkata", true, time.finer)).toBe("2023-11-15T03:43:20.123456789+05:30");
      expect(["s", "ms", "us", "ns"].map((unit) => toUnit(time.ms, unit as "s", time.finer))).toEqual(["1700000000", "1700000000123", "1700000000123456", "1700000000123456789"]);
    }
    // Before 1970 they still count upwards.
    expect(parseTime("-1", "ns")).toMatchObject({ ms: -1, finer: "999999" });
    expect(isoOf(parseTime("-0.5", "us"))).toBe("1969-12-31T23:59:59.9999995Z");
    expect(toUnit(-1, "ns", "999999")).toBe("-1");
  });

  it("parses date strings", () => {
    expect(parseTime("2023-11-14T22:13:20Z").ms).toBe(1_700_000_000_000);
    expect(parseTime("2023-11-14T22:13:20.000+00:00").ms).toBe(1_700_000_000_000);
    expect(parseTime("2023-11-15 03:43:20 +0530").ms).toBe(1_700_000_000_000);
    expect(parseTime("2023-11-14 22:13:20 UTC").ms).toBe(1_700_000_000_000);
    expect(parseTime("2023-11-14 22:13:20", "auto", true).ms).toBe(1_700_000_000_000);
    expect(parseTime("Tue, 14 Nov 2023 22:13:20 GMT").ms).toBe(1_700_000_000_000);
    expect(parseTime("2023-11-14", "auto", true).ms).toBe(Date.UTC(2023, 10, 14));
    // Logs: Python and Log4j, Go, Apache and nginx.
    expect(parseTime("2023-11-14 22:13:20,123", "auto", true).ms).toBe(1_700_000_000_123);
    expect(parseTime("2023-11-14 22:13:20.5 +0000 UTC").ms).toBe(1_700_000_000_500);
    expect(parseTime("[14/Nov/2023:23:13:20 +0100]", "auto", true).ms).toBe(1_700_000_000_000);
    // Dots mean that the day comes first, whatever the engine thinks.
    expect(parseTime("11.12.2023", "auto", true).ms).toBe(Date.UTC(2023, 11, 11));
    expect(parseTime("14.11.2023 22:13:20", "auto", true).ms).toBe(1_700_000_000_000);
    expect(parseTime("1.2.2023, 09:05", "auto", true).ms).toBe(Date.UTC(2023, 1, 1, 9, 5));
    expect(() => parseTime("31.11.2023")).toThrow("not a day that exists");
    expect(() => parseTime("not a date")).toThrow();
    for (const text of ["14 Nov 2023", "14-Nov-2023", "Nov 14, 23", "2023/11/14", "11/14/2023", "Tue Nov 14 2023 00:00:00 GMT+0000 (Coordinated Universal Time)"]) expect(new Date(parseTime(text, "auto", true).ms).toISOString()).toBe("2023-11-14T00:00:00.000Z");
    // Without a zone it is the zone of the browser that counts, however the day is written.
    for (const text of ["2023-11-14", "14.11.2023", "2023/11/14", "14 Nov 2023", "20231114", "2023-318"]) expect(parseTime(text).ms).toBe(new Date(2023, 10, 14).getTime());
    // Nothing is made up: these are the first of July and a November of 2001 to an engine.
    expect(() => parseTime("Room 7")).toThrow("Could not read that as a date");
    expect(() => parseTime("Nov 14 22:13:20")).toThrow("no year");
    expect(() => parseTime("12/25")).toThrow();
    // A long gap is one gap, and no reason to stop the page for a second.
    const start = performance.now();
    expect(() => parseTime(`2023-11-14 12:34${" ".repeat(60_000)}x`)).toThrow();
    expect(performance.now() - start).toBeLessThan(500);
    expect(() => parseTime("")).toThrow();
  });

  it("reads what programs write", () => {
    const read = (text: string) => new Date(parseTime(text, "auto", true).ms).toISOString().replace(".000", "");
    for (const text of [
      "2023-11-14 22:13:20+00", // PostgreSQL
      "Tue Nov 14 22:13:20 UTC 2023", // date
      "Tue Nov 14 23:13:20 CET 2023",
      "Tue 14 Nov 2023 11:13:20 PM CET",
      "2023/11/14 22:13:20", // Go
      "2023-11-14 22:13:20.0 +0000 UTC m=+0.000012",
      "2023-11-14T23:13:20+01:00[Europe/Berlin]", // Java, Temporal
      "20231114T221320Z", // AWS, calendars
      "20231114221320",
      "11/14/2023, 10:13:20 PM", // Windows
      "14/11/2023, 22:13:20",
      "Tue Nov 14 2023 23:13:20 GMT+0100 (Central European Standard Time)", // JavaScript
      "Tuesday, November 14th, 2023 at 10:13:20 p.m.",
      "2023-11-14 17:13:20 −05:00",
      "2023-Nov-14 22:13:20",
    ]) expect(read(text)).toBe("2023-11-14T22:13:20Z");
    for (const text of ["2023-W46-2", "2023-318", "14.11.23", "11/14/23"]) expect(read(text)).toBe("2023-11-14T00:00:00Z");
    expect(read("2023-W46")).toBe("2023-11-13T00:00:00Z");
    expect(read("2020-W53-7")).toBe("2021-01-03T00:00:00Z");
    expect(read("November 2023")).toBe("2023-11-01T00:00:00Z");
    expect(read("14 Nov 2023 12:00 am")).toBe("2023-11-14T00:00:00Z");
    expect(read("2016-12-31T23:59:60Z")).toBe("2017-01-01T00:00:00Z");
    expect(isoOf(parseTime("+012345-06-07T08:09:10Z"))).toBe("+012345-06-07T08:09:10.000Z");
    expect(isoOf(parseTime("2023-11-14 22:13:20.123456+00"))).toBe("2023-11-14T22:13:20.123456Z");
    // Engines move the first two into March and read the rest somehow.
    for (const text of ["2023/02/30", "30 Feb 2023", "2023-W53-1", "2023-366", "2023-11-14 22:13:20 IST", "2026-02-28T23:59:60Z", "2023-11-14 13:00 PM", "2023-11-14 noon", "10.12.23.4"]) expect(() => parseTime(text)).toThrow();
  });

  it("says when a date can be read in two ways", () => {
    const note = (text: string) => {
      const [found] = parseTime(text, "auto", true).notes;
      return found && [found.level, found.says.values?.other ?? found.says.text];
    };
    expect(new Date(parseTime("12/11/2023", "auto", true).ms).toISOString()).toBe("2023-12-11T00:00:00.000Z");
    expect(note("12/11/2023")).toEqual(["warn", "2023-11-12"]);
    expect(note("3-4-2023 10:00")).toEqual(["warn", "2023-04-03"]);
    for (const text of ["13/11/2023", "11/13/2023", "11/11/2023", "12.11.2023", "2023/12/11", "11 Dec 2023"]) expect(note(text)).toBeUndefined();
    // On a server in China the program date calls its zone CST as well.
    expect(note("Tue Nov 14 22:13:20 CST 2023")).toEqual(["warn", "2023-11-14 22:13:20 +0800"]);
    expect(new Date(parseTime("2023-11-14 22:13:20 CST").ms).toISOString()).toBe("2023-11-15T04:13:20.000Z");
    // Eight and fourteen digits that make a date are one, until somebody picks a unit.
    expect(note("20231114")?.[0]).toBe("info");
    expect(parseTime("20231114", "s")).toMatchObject({ ms: 20_231_114_000, kind: "unix" });
    expect(parseTime("20231399")).toMatchObject({ kind: "unix", unit: "s" });
  });

  it("notices times that the clocks leave out or show twice", () => {
    const change = (text: string, zone: string) => {
      const wall = parseWallTime(text)!;
      return clockChange(wallTimeToInput(wall), zonedTimeToUtc(wall, zone), (at) => wallTimeToInput(wallTime(at, zone)))?.text;
    };
    for (const [text, zone] of [["2026-03-29T02:30", "Europe/Berlin"], ["2026-03-08T02:00", "America/New_York"], ["2026-10-04T02:15", "Australia/Lord_Howe"]]) expect(change(text, zone), text).toContain("never came");
    for (const [text, zone] of [["2026-10-25T02:30", "Europe/Berlin"], ["2026-11-01T01:00", "America/New_York"], ["2026-04-05T01:45", "Australia/Lord_Howe"]]) expect(change(text, zone), text).toContain("came twice");
    for (const [text, zone] of [["2026-03-29T01:59", "Europe/Berlin"], ["2026-03-29T03:00", "Europe/Berlin"], ["2026-10-25T03:00", "Europe/Berlin"], ["2026-10-25T02:30", "UTC"], ["2026-10-25T02:30", "Asia/Tokyo"]]) expect(change(text, zone), text).toBeUndefined();
  });

  it("converts to each unit", () => {
    expect(toUnit(1_700_000_000_123, "s")).toBe("1700000000");
    expect(toUnit(1_700_000_000_123, "ms")).toBe("1700000000123");
    expect(toUnit(1_700_000_000_123, "us")).toBe("1700000000123000");
    expect(toUnit(1_700_000_000_123, "ns")).toBe("1700000000123000000");
    expect(toUnit(-1500, "s")).toBe("-2");
  });

  it("formats in a time zone with the right offset", () => {
    const ms = 1_700_000_000_000;
    expect(isoInZone(ms, "UTC")).toBe("2023-11-14T22:13:20.000Z");
    expect(isoInZone(ms, "Asia/Kolkata")).toBe("2023-11-15T03:43:20.000+05:30");
    expect(isoInZone(ms, "America/New_York")).toBe("2023-11-14T17:13:20.000-05:00");
    expect(isoInZone(ms, "America/New_York", false)).toBe("2023-11-14T17:13:20-05:00");
    expect(isoInZone(Date.UTC(2023, 6, 1, 12), "America/New_York")).toBe("2023-07-01T08:00:00.000-04:00");
    expect(isoInZone(ms + 123, "Asia/Kathmandu")).toBe("2023-11-15T03:58:20.123+05:45");
    expect(offsetMinutes(ms, "Europe/London")).toBe(0);
    expect(offsetMinutes(Date.UTC(2023, 6, 1), "Europe/London")).toBe(60);
    expect(formatOffset(-570)).toBe("-09:30");
    expect(formatOffset(330, false)).toBe("+0530");
    expect(exactOffset(ms, "Asia/Kathmandu")).toBe("+05:45");
    expect(wallTime(0, "UTC")).toEqual({ year: 1970, month: 1, day: 1, hour: 0, minute: 0, second: 0, millisecond: 0 });
    expect(humanInZone(ms, "UTC")).toContain("14 Nov 2023");
    expect(isValidTimeZone("Europe/Paris")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
  });

  it("converts wall-clock time in a zone back to an instant", () => {
    const wall = parseWallTime("2023-11-14T17:13:20")!;
    expect(zonedTimeToUtc(wall, "America/New_York")).toBe(1_700_000_000_000);
    // Newfoundland was 3 hours, 30 minutes and 52 seconds behind until 1935, and Liberia 44:30 until 1972.
    for (const [zone, moment, offset, iso] of [
      ["America/St_Johns", Date.UTC(1930, 0, 15, 12), "-03:30:52", "1930-01-15T08:29:00.000-03:31"],
      ["Africa/Monrovia", Date.UTC(1970, 0, 15, 12), "-00:44:30", "1970-01-15T11:16:00.000-00:44"],
    ] as const) {
      expect(exactOffset(moment, zone)).toBe(offset);
      expect(isoInZone(moment, zone)).toBe(iso);
      expect(Date.parse(iso)).toBe(moment);
      expect(zonedTimeToUtc(wallTime(moment, zone), zone)).toBe(moment);
    }
    expect(zonedTimeToUtc(parseWallTime("2023-11-15T03:43:20")!, "Asia/Kolkata")).toBe(1_700_000_000_000);
    expect(zonedTimeToUtc(parseWallTime("2023-07-01T08:00")!, "America/New_York")).toBe(Date.UTC(2023, 6, 1, 12));
    expect(wallTimeToInput(wallTime(1_700_000_000_000, "America/New_York"))).toBe("2023-11-14T17:13:20");
    expect(parseWallTime("2023-13-01T00:00")).toBeNull();
    expect(parseWallTime("nope")).toBeNull();
  });

  it("handles daylight saving gaps and overlaps", () => {
    // 02:30 on 9 March 2025 does not exist in New York; it is pushed forward to 03:30 EDT.
    expect(new Date(zonedTimeToUtc(parseWallTime("2025-03-09T02:30")!, "America/New_York")).toISOString()).toBe("2025-03-09T07:30:00.000Z");
    // 01:30 on 2 November 2025 happens twice; the first one (EDT) wins.
    expect(new Date(zonedTimeToUtc(parseWallTime("2025-11-02T01:30")!, "America/New_York")).toISOString()).toBe("2025-11-02T05:30:00.000Z");
    // Round trip across a year of hourly instants in a zone with DST.
    for (let ms = Date.UTC(2025, 0, 1); ms < Date.UTC(2026, 0, 1); ms += 3_600_000 * 7) {
      const back = zonedTimeToUtc(wallTime(ms, "Europe/Berlin"), "Europe/Berlin");
      expect(Math.abs(back - ms)).toBeLessThanOrEqual(3_600_000);
      expect(wallTime(back, "Europe/Berlin")).toEqual(wallTime(ms, "Europe/Berlin"));
    }
  });

  it("describes relative time", () => {
    const now = 1_700_000_000_000;
    expect(relativeTime(now, now)).toBe("now");
    expect(relativeTime(now - 45_000, now)).toBe("45 seconds ago");
    expect(relativeTime(now + 3 * 3_600_000, now)).toBe("in 3 hours");
    expect(relativeTime(now - 2 * 86_400_000, now)).toBe("2 days ago");
    expect(relativeTime(now + 400 * 86_400_000, now)).toBe("in 1 year");
    expect(relativeTime(0, now)).toBe("53 years ago");
    // Months and years go by the calendar: the same day a year ago is one year, not eleven months.
    const day = Date.UTC(2023, 10, 14);
    expect(relativeTime(Date.UTC(2022, 10, 14), day)).toBe("1 year ago");
    expect(relativeTime(Date.UTC(2022, 10, 15), day)).toBe("11 months ago");
    expect(relativeTime(Date.UTC(2025, 10, 14), day)).toBe("in 2 years");
    expect(relativeTime(Date.UTC(2023, 9, 14), day)).toBe("1 month ago");
    expect(relativeTime(Date.UTC(2023, 9, 15), day)).toBe("4 weeks ago");
    expect(relativeTime(Date.UTC(2024, 0, 31), Date.UTC(2024, 1, 29))).toBe("4 weeks ago");
  });

  it("computes calendar facts, including ISO weeks at year boundaries", () => {
    expect(calendarFacts(1_700_000_000_000, "UTC")).toEqual({ weekday: "Tuesday", dayOfYear: 318, isoWeek: 46, isoWeekYear: 2023, leapYear: false, quarter: 4 });
    expect(calendarFacts(Date.UTC(2021, 0, 3), "UTC")).toMatchObject({ weekday: "Sunday", isoWeek: 53, isoWeekYear: 2020 });
    expect(calendarFacts(Date.UTC(2024, 11, 30), "UTC")).toMatchObject({ weekday: "Monday", isoWeek: 1, isoWeekYear: 2025, leapYear: true, dayOfYear: 365 });
    expect(calendarFacts(Date.UTC(2026, 0, 1), "UTC")).toMatchObject({ isoWeek: 1, isoWeekYear: 2026 });
    // The same instant is a different calendar day further east.
    expect(calendarFacts(1_700_000_000_000, "Asia/Tokyo").weekday).toBe("Wednesday");
  });
});
