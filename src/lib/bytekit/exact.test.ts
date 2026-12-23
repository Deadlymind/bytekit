import { describe, expect, it } from "vitest";
import { exact, localText, moved, over, parted, plain, plus, times, toNumber, ZERO } from "./exact";

const read = (text: string) => plain(exact(text));

describe("exact decimals", () => {
  it.each([
    ["0", "0"],
    ["-0.0", "0"],
    ["12.50", "12.5"],
    [".5", "0.5"],
    ["5.", "5"],
    ["-0.05", "-0.05"],
    ["1.5e-7", "0.00000015"],
    ["1.5e3", "1500"],
    ["1e+21", "1000000000000000000000"],
    ["18446744073709551615.000000001", "18446744073709551615.000000001"],
  ])("reads %s", (text, value) => expect(read(text)).toBe(value));

  it("takes what is too small for a double for nothing", () => {
    expect(exact("1e-999999999")).toEqual(ZERO);
    expect(exact("0e999999999")).toEqual(ZERO);
  });

  it("is done with a million digits in a moment", () => {
    const start = performance.now();
    expect(plain(exact(`0.${"3".repeat(1_000_000)}`))).toBe(`0.${"3".repeat(400)}`);
    expect(read(`0.${"0".repeat(500)}15e500`)).toBe("0.15");
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("calculates without rounding", () => {
    expect(plain(plus(exact("0.1"), exact("0.2")))).toBe("0.3");
    expect(plain(plus(exact("31556952e9"), exact("0.001")))).toBe("31556952000000000.001");
    expect(plain(times(exact("-1.1"), 3n))).toBe("-3.3");
    expect(plain(moved(exact("1.25"), 1))).toBe("12.5");
    expect(plain(moved(exact("1.25"), 4))).toBe("12500");
    expect(plain(moved(exact("1.25"), -2))).toBe("0.0125");
    expect(toNumber(exact("-1.1"))).toBe(-1.1);
  });

  it("rounds a half away from zero where it is asked to", () => {
    expect(plain(over(exact("1"), 3n, 4))).toBe("0.3333");
    expect(plain(over(exact("2"), 3n, 4))).toBe("0.6667");
    expect(plain(over(exact("0.5"), 1n, 0))).toBe("1");
    expect(plain(over(exact("-2.5"), 1n, 0))).toBe("-3");
    expect(plain(over(exact("2.4999999999999999999"), 1n, 0))).toBe("2");
  });

  it.each([
    ["1.25", "1", "0.25"],
    ["-0.25", "-1", "0.75"],
    ["-2", "-2", "0"],
    ["-2.000", "-2", "0"],
    ["0", "0", "0"],
  ])("parts %s", (text, whole, rest) => {
    const [below, left] = parted(exact(text));
    expect([below.toString(), plain(left)]).toEqual([whole, rest]);
  });

  it("writes them the way a language does", () => {
    expect(localText(exact("18446744073709551615"), "de")).toBe("18.446.744.073.709.551.615");
    expect(localText(exact("-1234.5678"), "de")).toBe("-1.234,5678");
    expect(localText(exact("1234.5678"), "en-US", 3)).toBe("1,234.568");
  });
});
