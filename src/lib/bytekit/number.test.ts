import { describe, expect, it } from "vitest";
import { readNumber } from "./number";
import { toNumber } from "./exact";
import { parseDuration, parseSize } from "./units";

describe("reading numbers", () => {
  it.each([
    ["12", 12],
    ["-0.5", -0.5],
    [".5", 0.5],
    ["5.", 5],
    ["1,5", 1.5],
    ["0,125", 0.125],
    ["1,024.5", 1024.5],
    ["1.024,5", 1024.5],
    ["1.234.567", 1234567],
    ["1,234,567", 1234567],
    ["1,00,000", 100000],
    ["12.345.678,9", 12345678.9],
    ["1 024", 1024],
    ["1\u202f024,5", 1024.5],
    ["1’024.5", 1024.5],
    ["2e3", 2000],
    ["1.5E-3", 0.0015],
  ])("%s", (text, value) => {
    expect(readNumber(text)?.value).toBe(value);
    expect(readNumber(text)?.doubt).toBeNull();
  });

  it("says when it could mean something else", () => {
    expect(readNumber("1,024")).toMatchObject({ value: 1024, doubt: { values: { read: { digits: "1024" }, other: { digits: "1.024" } } } });
    expect(readNumber("1.024")).toMatchObject({ value: 1.024, doubt: { values: { read: { digits: "1.024" }, other: { digits: "1024" } } } });
  });

  it.each(["", "a", "1,2,3", "1.2.3", "1,234.567.8", "1 02", "--1", ".", ",", "1e", "0,123,456"])("refuses “%s”", (text) => {
    expect(readNumber(text)).toBeNull();
  });
});

describe("sizes and durations with commas", () => {
  it("does not lose a thousand", () => {
    expect(parseSize("1.024,5 GB").value).toBe(1024.5);
    expect(parseSize("1.234.567 B").value).toBe(1234567);
    expect(parseSize("1,024 MB")).toMatchObject({ value: 1024, doubts: [{ values: { other: { digits: "1.024" } } }] });
    expect(parseSize("1.024 MB")).toMatchObject({ value: 1.024, doubts: [{ values: { other: { digits: "1024" } } }] });
    expect(parseSize("1 024 MB").value).toBe(1024);
    expect(() => parseSize("1,2,3 MB")).toThrow();
  });

  it("reads a comma in a duration", () => {
    const ns = (text: string) => toNumber(parseDuration(text).length);
    expect(ns("1,5 h")).toBe(5400e9);
    expect(ns("1 day, 2,5 hours")).toBe((24 + 2.5) * 3600e9);
    expect(ns("1.024,5 ms")).toBe(1024.5e6);
    expect(ns("1,500")).toBe(1500e9);
    expect(ns("PT0,5S")).toBe(5e8);
    expect(ns("00:00:01,250")).toBe(1.25e9);
    expect(() => parseDuration("3 constructor")).toThrow("not a time unit");
  });
});
