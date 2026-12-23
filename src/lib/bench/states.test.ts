import { describe, expect, it } from "vitest";
import { TOOLS } from "../tools";
import { readClassic } from "./classic";
import { cleared, FIELDS, INPUT, isSample, settle, startOf } from "./states";

describe("what tools remember", () => {
  it("has a sample and an input for every tool", () => {
    for (const { slug } of TOOLS) {
      expect(FIELDS[slug], slug).toBeTruthy();
      expect(Object.hasOwn(FIELDS[slug], INPUT[slug]), slug).toBe(true);
    }
  });

  it("takes only what fits", () => {
    expect(settle("base64", { mode: "decode", input: 5, urlSafe: "yes", wrap: "76", extra: 1 })).toEqual({ ...startOf("base64"), mode: "decode", wrap: "76" });
    expect(settle("uuid", { count: 100000, size: 12.5 })).toEqual(startOf("uuid"));
    for (const broken of [null, [], "text", 4]) expect(settle("json", broken)).toEqual(startOf("json"));
    expect(settle("json", Object.create({ input: "inherited" }))).toEqual(startOf("json"));
  });

  it("clears the text and leaves the options", () => {
    expect(cleared("base64", { ...startOf("base64"), mode: "decode", urlSafe: true })).toMatchObject({ input: "", mode: "decode", urlSafe: true });
    expect(isSample("base64", startOf("base64"))).toBe(true);
    expect(isSample("base64", cleared("base64", startOf("base64")))).toBe(false);
  });
});

// Exactly as the version before this one wrote them to localStorage.
describe("what earlier versions stored", () => {
  it.each([
    ["base64", { tab: "text", mode: "decode", input: "SGVsbG8", urlSafe: true, wrap: "64" }, { mode: "decode", input: "SGVsbG8", urlSafe: true, wrap: "64", padding: true }],
    ["base64", { tab: "file", fileUrlSafe: true, fileDataUrl: true, input: "kept" }, { mode: "encode", input: "kept", urlSafe: true, dataUrl: true }],
    ["url-encode", { mode: "decode", variant: "form", plus: true, input: "a+b" }, { mode: "decode", variant: "form", plus: true, input: "a+b" }],
    ["chmod", { mode: 0o4755, draft: null, file: "run.sh" }, { text: "4755", file: "run.sh" }],
    ["chmod", { mode: 0o640, draft: "u=rw,g=r", file: "" }, { text: "u=rw,g=r", file: "" }],
    ["number-base", { base: 16, text: "ff", custom: "36", uppercase: true, grouped: false, width: "32" }, { base: "16", text: "ff", custom: 36, uppercase: true, grouped: false, width: "32" }],
    ["number-base", { base: 7, text: "66", custom: "7" }, { base: "custom", custom: 7, text: "66" }],
    ["http-status", { query: "tea", class: "4" }, { query: "tea", family: "4" }],
    ["query-to-json", { mode: "to-query", style: "comma", encode: false, input: "{}" }, { mode: "to-query", style: "comma", encode: false, input: "{}" }],
    ["timestamp", { input: "0", unit: "ms", zone: "Asia/Tokyo", assumeUtc: true }, { input: "0", unit: "ms", zone: "Asia/Tokyo", assumeUtc: true }],
    ["text-inspector", { text: "a\u00a0b", "text:sample": "x" }, { text: "a\u00a0b" }],
    ["color", { field: "hsl", text: "hsl(1 2% 3%)" }, { text: "hsl(1 2% 3%)" }],
    ["uuid", { tab: "inspect", kind: "nanoid", count: 12, style: "upper", size: 10, preset: "hex", inspect: "x" }, { kind: "nanoid", count: 12, style: "upper", size: 10, preset: "hex", inspect: "x" }],
    ["cron", { input: "@daily", zone: "utc" }, { input: "@daily", zone: "utc" }],
  ] as const)("opens %s", (slug, old, expected) => {
    expect(readClassic(slug, JSON.stringify(old))).toMatchObject(expected);
  });

  it("keeps options when no text was stored, and does not invent one", () => {
    expect(readClassic("base64", JSON.stringify({ mode: "decode", urlSafe: true }))).toMatchObject({ input: "", urlSafe: true });
    expect(readClassic("base64", JSON.stringify({ input: "", mode: "encode" }))).toBeNull();
  });

  it.each([null, "", "{", "[]", "null", "7"])("ignores %s", (stored) => {
    expect(readClassic("json", stored)).toBeNull();
  });
});
