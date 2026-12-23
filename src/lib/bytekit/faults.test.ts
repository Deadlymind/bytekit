import { describe, expect, it } from "vitest";
import { formatByteCount } from "./bytes";
import { shellPath } from "./chmod";
import { colorNames, nameOfColor, parseColor } from "./color";
import { nextRuns, parseCron } from "./cron";
import { inspectText, stripHidden } from "./inspect";
import { describeAlgorithm, verifyHmacSignature } from "./jwt";
import { emptyParts, queryToJson } from "./query-json";
import { buildQuery, parseQuery } from "./url";

// Mistakes that earlier versions made.
describe("colours", () => {
  it("knows every name of CSS and nothing else", () => {
    expect(colorNames()).toHaveLength(148);
    expect(parseColor("PapayaWhip").rgb).toMatchObject({ r: 255, g: 239, b: 213 });
    expect(nameOfColor(parseColor("#7fff00").rgb)).toBe("chartreuse");
    expect(nameOfColor(parseColor("#7fff0080").rgb)).toBeNull();
    for (const name of ["constructor", "toString", "__proto__"]) expect(() => parseColor(name)).toThrow("Could not read");
  });
});

describe("tokens", () => {
  it("does not take a word of JavaScript for an algorithm", async () => {
    expect(describeAlgorithm("constructor").text).toBe("Not a standard JWS algorithm.");
    expect(await verifyHmacSignature({ algorithm: "toString", signingInput: "a.b", signature: new Uint8Array(1) }, new Uint8Array(1))).toBeNull();
  });
});

describe("hidden characters", () => {
  it.each(["👩‍👩‍👧", "🏳️‍🌈", "👩🏽‍💻", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "می‌خواهم", "क्‍ष", "ශ්‍රී"])("leaves %s whole", (text) => {
    expect(inspectText(text).hidden).toEqual([]);
    expect(stripHidden(text)).toBe(text);
  });

  it("still finds the same characters where nobody needs them", () => {
    expect(inspectText("pass\u200dword").hidden).toMatchObject([{ notation: "U+200D", column: 5 }]);
    expect(stripHidden("pass\u200cword\u{e0041}")).toBe("password");
    expect(stripHidden("👩\u200d word")).toBe("👩 word");
  });
});

describe("queries", () => {
  it("keeps a= and a apart", () => {
    expect(buildQuery(parseQuery("a=&b&c=1"))).toBe("a=&b&c=1");
  });

  it("keeps a plain value beside a nested one", () => {
    expect(JSON.parse(queryToJson("a=1&a[b]=2", { nested: true }).json)).toEqual({ a: { "": "1", b: "2" } });
    expect(JSON.parse(queryToJson("a=1&a[]=2", { nested: true }).json)).toEqual({ a: ["1", "2"] });
  });

  it("names what a query cannot say", () => {
    expect(emptyParts({ a: [], b: { c: {}, d: 1 }, e: "" })).toEqual(["a", "b[c]"]);
  });
});

describe("shell names", () => {
  it.each([
    ["deploy.sh", "deploy.sh"],
    ["my file.sh", "'my file.sh'"],
    ["it's", "'it'\\''s'"],
    ["#notes", "'#notes'"],
    ["-rf", "./-rf"],
    ["~/.ssh/id_ed25519", "~/.ssh/id_ed25519"],
    ["~/my keys/*.pem", "~/'my keys/'*.pem"],
    ["$HOME;ls", "'$HOME;ls'"],
  ])("%s", (name, quoted) => {
    expect(shellPath(name)).toBe(quoted);
  });
});

describe("next runs", () => {
  it("finds the leap day, however far away", () => {
    expect(nextRuns(parseCron("0 0 29 2 *"), new Date("2026-03-01T00:00:00Z"), 2, true).map((date) => date.toISOString())).toEqual(["2028-02-29T00:00:00.000Z", "2032-02-29T00:00:00.000Z"]);
    expect(nextRuns(parseCron("0 0 30 2 *"), new Date("2026-03-01T00:00:00Z"), 1, true)).toEqual([]);
  });
});

it("counts sizes the way the tool for data sizes explains them", () => {
  // Before, 1024 bytes were called "1.00 KB", next to a tool that says 1 kB is 1000 bytes.
  expect([0, 1, 999, 1000, 1024, 12_345, 999_949, 999_999, 64_000_000].map(formatByteCount)).toEqual(["0 bytes", "1 byte", "999 bytes", "1.00 kB", "1.02 kB", "12.3 kB", "1.00 MB", "1.00 MB", "64.0 MB"]);
});
