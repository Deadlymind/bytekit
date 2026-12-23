import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { asciiOf, bitLength, bitView, fitWidth, formatInBase, parseInBase, toggleBit } from "./bases";
import { utf8Encode } from "./bytes";
import { applyClauses, describeMode, parseMode, toClauses, toOctal, toSymbolic } from "./chmod";
import { contrastRatio, formatHex, formatHsl, formatOklch, formatRgb, hslToRgb, oklchToRgb, parseColor, rgbToHsl, rgbToOklch, summarizeColor } from "./color";
import { CRON_EXAMPLES, describeCron, explainFields, nextRuns, parseCron, usesDayOr } from "./cron";
import { durationWords, pieces } from "./display";
import { moved, plain, toNumber } from "./exact";
import { HTTP_STATUSES, findStatus, searchStatuses } from "./http-status";
import { convertLineEndings, inspectBytes, inspectText, stripBom, stripHidden, trimTrailingWhitespace, visualize } from "./inspect";
import { MIME_TYPES, contentTypeHeader, mimeForExtension, mimeForType, searchMime } from "./mime";
import { describeSchedule } from "./schedule-display";
import {
  clockDuration,
  compactDuration,
  compactReaders,
  convertDuration,
  convertSize,
  formatNumber,
  goDuration,
  humanSize,
  inBytes,
  isoDuration,
  parseDuration,
  parseSize,
  resolveSizeUnit,
} from "./units";

describe("number bases", () => {
  it("parses each base", () => {
    expect(parseInBase("255", 10)).toBe(255n);
    expect(parseInBase("ff", 16)).toBe(255n);
    expect(parseInBase("0xFF", 16)).toBe(255n);
    expect(parseInBase("1111 1111", 2)).toBe(255n);
    expect(parseInBase("0b1111_1111", 2)).toBe(255n);
    expect(parseInBase("377", 8)).toBe(255n);
    expect(parseInBase("-0x10", 16)).toBe(-16n);
    expect(parseInBase("zz", 36)).toBe(1295n);
    expect(parseInBase("1,000,000", 10)).toBe(1000000n);
  });

  it("handles integers far beyond 64 bits", () => {
    const big = "123456789012345678901234567890123456789012345678901234567890";
    expect(parseInBase(big, 10).toString()).toBe(big);
    expect(formatInBase(parseInBase(big, 10), 16)).toBe(BigInt(big).toString(16));
    expect(parseInBase(formatInBase(BigInt(big), 2), 2)).toBe(BigInt(big));
    expect(formatInBase(2n ** 64n, 10)).toBe("18446744073709551616");
    expect(formatInBase(2n ** 64n - 1n, 16)).toBe("ffffffffffffffff");
  });

  it("rejects digits that do not belong to the base", () => {
    expect(() => parseInBase("12", 2)).toThrow(/not a digit in base 2/);
    expect(() => parseInBase("8", 8)).toThrow();
    expect(() => parseInBase("g", 16)).toThrow();
    expect(() => parseInBase("", 10)).toThrow();
    expect(() => parseInBase("0x", 16)).toThrow();
    expect(() => parseInBase("1.5", 10)).toThrow();
  });

  it("formats with grouping, case and prefixes", () => {
    expect(formatInBase(255n, 2, { group: 4 })).toBe("1111 1111");
    expect(formatInBase(1234567n, 10, { group: 3 })).toBe("1,234,567");
    expect(formatInBase(48879n, 16, { uppercase: true, prefix: true })).toBe("0xBEEF");
    expect(formatInBase(-5n, 2, { prefix: true })).toBe("-0b101");
    expect(formatInBase(0n, 16)).toBe("0");
  });

  it("builds a bit view with two's complement", () => {
    const view = bitView(-1n, 8);
    expect(view.bits.join("")).toBe("11111111");
    expect(view.unsigned).toBe(255n);
    expect(view.signed).toBe(-1n);
    expect(view.truncated).toBe(false);
    expect(bitView(200n, 8).signed).toBe(-56n);
    expect(bitView(256n, 8)).toMatchObject({ unsigned: 0n, truncated: true });
    expect(bitView(-129n, 8).truncated).toBe(true);
    expect(bitView(0xdeadbeefn, 32).bytes).toEqual(["de", "ad", "be", "ef"]);
    expect(bitView(5n, 16).setBits).toBe(2);
    expect(toggleBit(5n, 1, 8)).toBe(7n);
    expect(toggleBit(5n, 0, 8)).toBe(4n);
    // A view of 8 bits must not throw away the bits it does not show.
    expect(toggleBit(0x1234n, 0, 8)).toBe(0x1235n);
    expect(toggleBit(-1n, 0, 8)).toBe(-2n);
    expect(toggleBit(-1n, 7, 8)).toBe(127n);
  });

  it("picks a fitting width", () => {
    expect(fitWidth(255n)).toBe(8);
    expect(fitWidth(256n)).toBe(16);
    expect(fitWidth(-128n)).toBe(8);
    expect(fitWidth(-129n)).toBe(16);
    expect(fitWidth(2n ** 64n)).toBe(128);
    expect(fitWidth(2n ** 300n)).toBe(512);
    expect(bitLength(0n)).toBe(1);
    expect(bitLength(255n)).toBe(8);
    expect(asciiOf(0x89504e47n)).toBeNull();
    expect(asciiOf(0x504b0304n)).toBeNull();
    expect(asciiOf(0x47494638n)).toBe("GIF8");
  });
});

describe("colour converter", () => {
  it("parses every supported notation to the same colour", () => {
    const inputs = ["#1e90ff", "1E90FF", "rgb(30, 144, 255)", "rgb(30 144 255)", "rgb(11.76% 56.47% 100%)", "hsl(209.6, 100%, 55.9%)", "hsl(209.6 100% 55.9%)", "dodgerblue", "30, 144, 255"];
    for (const input of inputs) expect(formatHex(parseColor(input).rgb), input).toBe("#1e90ff");
    expect(formatHex(parseColor("oklch(0.652 0.1901 253.21)").rgb)).toBe("#1e90ff");
  });

  it("reads alpha in each notation", () => {
    expect(parseColor("#1e90ff80").rgb.a).toBeCloseTo(0.502, 3);
    expect(parseColor("#f00c").rgb).toMatchObject({ r: 255, g: 0, b: 0 });
    expect(parseColor("rgba(0, 0, 0, 0.25)").rgb.a).toBe(0.25);
    expect(parseColor("rgb(0 0 0 / 25%)").rgb.a).toBe(0.25);
    expect(parseColor("hsl(120deg 100% 50% / 0.5)").rgb).toMatchObject({ r: 0, g: 255, b: 0, a: 0.5 });
    expect(formatHex({ r: 255, g: 0, b: 0, a: 0.5 })).toBe("#ff000080");
    expect(formatRgb({ r: 255, g: 0, b: 0, a: 0.5 })).toBe("rgb(255 0 0 / 0.5)");
    expect(formatRgb({ r: 255, g: 0, b: 0, a: 0.5 }, true)).toBe("rgba(255, 0, 0, 0.5)");
  });

  it("converts the primaries to HSL and OKLCH", () => {
    const red = summarizeColor(parseColor("#ff0000").rgb);
    expect(red.hslText).toBe("hsl(0 100% 50%)");
    expect(red.oklchText).toBe("oklch(0.628 0.2577 29.23)");
    expect(summarizeColor(parseColor("#00ff00").rgb).oklchText).toBe("oklch(0.8664 0.2948 142.5)");
    expect(summarizeColor(parseColor("#0000ff").rgb).oklchText).toBe("oklch(0.452 0.3132 264.05)");
    expect(summarizeColor(parseColor("white").rgb).oklchText).toBe("oklch(1 0 0)");
    // With four digits these would come back as a neighbour.
    for (const hex of ["#09e3db", "#07d6e8", "#f3f205", "#0ae2d7", "#0ae3db"]) expect(formatHex(parseColor(summarizeColor(parseColor(hex).rgb).oklchText).rgb)).toBe(hex);
    expect(summarizeColor(parseColor("black").rgb).oklchText).toBe("oklch(0 0 0)");
    expect(formatHsl(rgbToHsl({ r: 128, g: 128, b: 128, a: 1 }))).toBe("hsl(0 0% 50.2%)");
    expect(formatOklch(rgbToOklch({ r: 128, g: 128, b: 128, a: 1 }))).toBe("oklch(0.5999 0 0)");
  });

  it("round-trips sRGB through HSL and OKLCH", () => {
    for (const hex of ["#000000", "#ffffff", "#123456", "#fedcba", "#808000", "#ff00ff", "#0a0b0c", "#c0ffee"]) {
      const rgb = parseColor(hex).rgb;
      expect(formatHex(hslToRgb(rgbToHsl(rgb)))).toBe(hex);
      const back = oklchToRgb(rgbToOklch(rgb));
      expect(back.inGamut).toBe(true);
      expect(formatHex(back.rgb)).toBe(hex);
    }
  });

  it("maps out-of-gamut OKLCH colours into sRGB", () => {
    const vivid = parseColor("oklch(0.7 0.4 150)");
    expect(vivid.inGamut).toBe(false);
    const mapped = rgbToOklch(vivid.rgb);
    expect(mapped.l).toBeCloseTo(0.7, 2);
    expect(mapped.h).toBeCloseTo(150, 0);
    expect(mapped.c).toBeLessThan(0.4);
    expect(parseColor("oklch(70% 0.1 200)").inGamut).toBe(true);
    expect(parseColor("color(display-p3 0 1 0)").inGamut).toBe(false);
    expect(parseColor("color(display-p3 0.5 0.5 0.5)").inGamut).toBe(true);
    expect(parseColor("oklch(0.7 25% 200)").rgb).toEqual(parseColor("oklch(0.7 0.1 200)").rgb);
  });

  it("computes WCAG contrast", () => {
    const white = parseColor("#fff").rgb;
    const black = parseColor("#000").rgb;
    expect(contrastRatio(white, black)).toBeCloseTo(21, 5);
    expect(contrastRatio(white, white)).toBe(1);
    expect(contrastRatio(parseColor("#777").rgb, white)).toBeCloseTo(4.48, 2);
  });

  it("rounds a half up, as browsers do", () => {
    // 229.5, 25.5 and 76.5, which a double makes a little smaller
    for (const [text, hex] of [["hsl(0 100% 95%)", "#ffe6e6"], ["hsl(0 80% 50%)", "#e61a1a"], ["hsl(0 75% 60%)", "#e64d4d"], ["hwb(355 5% 35%)", "#a60d1a"]]) expect(formatHex(parseColor(text).rgb), text).toBe(hex);
    expect(formatRgb(parseColor("hsl(0 100% 95%)").rgb)).toBe("rgb(255 230 230)");
  });

  it("reads the other notations of CSS", () => {
    // The same green and the same blue in all of them, after the examples in CSS Color 4
    const green = ["lab(46.2775% -47.5621 48.5837)", "lch(46.2775% 67.9892 134.3912)", "oklab(51.975% -0.1403 0.10768)", "hwb(120 0% 49.8039%)", "color(srgb 0 0.50196 0)", "color(srgb-linear 0 21.586% 0)", "color(display-p3 0.21604 0.49418 0.13151)"];
    for (const text of green) expect(formatHex(parseColor(text).rgb), text).toBe("#008000");
    expect(formatHex(parseColor("hwb(210deg 20% 30%)").rgb)).toBe("#3373b3");
    expect(formatHex(parseColor("hwb(210 80% 80%)").rgb)).toBe("#808080");
    expect(formatHex(parseColor("LAB(none none none)").rgb)).toBe("#000000");
    expect(parseColor("color(display-p3 1 1 1 / 25%)").rgb.a).toBe(0.25);
    expect(() => parseColor("color(red)")).toThrow();
  });

  it("rejects nonsense", () => {
    for (const bad of ["", "#12", "#12345", "rgb(1,2)", "blurple", "color(rec2020 1 0 0)", "300, 0, 0"]) expect(() => parseColor(bad), bad).toThrow();
  });
});

describe("data sizes", () => {
  it("parses numbers with units", () => {
    expect(parseSize("1 GiB").bits).toBe(8 * 2 ** 30);
    expect(parseSize("1.5GB").bits).toBe(12e9);
    expect(parseSize("512").bits).toBe(4096);
    expect(parseSize("512", "MB").bits).toBe(512 * 8e6);
    expect(parseSize("100 Mbit").bits).toBe(1e8);
    expect(parseSize("1,024 kib").bits).toBe(8 * 2 ** 20);
    expect(() => parseSize("lots")).toThrow();
    expect(() => parseSize("5 parsecs")).toThrow();
    expect(() => parseSize("-1 MB")).toThrow();
  });

  it("tells bits from bytes by case", () => {
    expect(resolveSizeUnit("MB")?.id).toBe("MB");
    expect(resolveSizeUnit("Mb")?.id).toBe("Mbit");
    expect(resolveSizeUnit("mb")?.id).toBe("MB");
    expect(resolveSizeUnit("Mbps")?.id).toBe("Mbit");
    expect(resolveSizeUnit("kbps")?.id).toBe("kbit");
    expect(resolveSizeUnit("MB/s")?.id).toBe("MB");
    expect(resolveSizeUnit("GiB")?.id).toBe("GiB");
    expect(resolveSizeUnit("gib")?.id).toBe("GiB");
    expect(resolveSizeUnit("B")?.id).toBe("B");
    expect(resolveSizeUnit("b")?.id).toBe("bit");
    expect(resolveSizeUnit("bytes")?.id).toBe("B");
    expect(resolveSizeUnit("K")?.id).toBe("KiB");
    expect(resolveSizeUnit("megabytes")).toBeNull();
    // Octets in French, bytes in Russian and Ukrainian
    for (const [text, id] of [["Mo", "MB"], ["Kio", "KiB"], ["octets", "B"], ["o", "B"], ["МБ", "MB"], ["Мб", "MB"], ["КиБ", "KiB"], ["ГБ", "GB"], ["байт", "B"], ["Мбит/с", "Mbit"], ["кбіт", "kbit"], ["Б", "B"]]) expect(resolveSizeUnit(text)?.id, text).toBe(id);
  });

  it("reads a letter alone as the programs do that write it", () => {
    expect(parseSize("4.0K")).toMatchObject({ bits: 8 * 4096, doubts: [{ values: { unit: "K" } }] });
    expect(parseSize("1.5G").bits).toBe(12 * 2 ** 30);
    expect(parseSize("512m").bits).toBe(8 * 512 * 2 ** 20);
    expect(parseSize("512Mi")).toMatchObject({ bits: 8 * 512 * 2 ** 20, doubts: [] });
    expect(parseSize("512MB")).toMatchObject({ bits: 512 * 8e6, doubts: [] });
    expect(parseSize("1,024K").doubts).toHaveLength(2);
    expect(parseSize("5 Mb")).toMatchObject({ bits: 5e6, doubts: [{ values: { unit: "Mb", other: "5 MB" } }] });
    for (const text of ["5 Mbit", "5 mb", "5 Mbps", "5 b"]) expect(parseSize(text).doubts, text).toEqual([]);
  });

  it.skipIf(!existsSync("/usr/bin/head"))("counts like head", () => {
    for (const size of ["3K", "3k", "3kB", "3KB", "3KiB", "2M", "2MB", "2MiB", "1000"]) {
      expect(execFileSync("/usr/bin/head", ["-c", size, "/dev/zero"], { maxBuffer: 1e7 }).length, size).toBe(parseSize(size).bits / 8);
    }
  });

  it("converts between SI and binary units", () => {
    const table = Object.fromEntries(convertSize(parseSize("1 GiB").exact).map((r) => [r.unit.id, r.text]));
    expect(table.B).toBe("1,073,741,824");
    expect(table.MiB).toBe("1,024");
    expect(table.GB).toBe("1.07374");
    expect(table.bit).toBe("8,589,934,592");
    expect(table.Gbit).toBe("8.58993");
    expect(humanSize(parseSize("1500000 B").bits, "si")).toBe("1.5 MB");
    expect(humanSize(parseSize("1500000 B").bits, "iec")).toBe("1.431 MiB");
    expect(humanSize(0, "si")).toBe("0 B");
    // Rounded to four digits this is a full step, and is called by its name.
    expect(humanSize(parseSize("999999 B").bits, "si")).toBe("1 MB");
    expect(humanSize(parseSize("1048575 B").bits, "iec")).toBe("1 MiB");
    expect(humanSize(parseSize("999900 B").bits, "si")).toBe("999.9 kB");
  });

  it("keeps every digit of a large one", () => {
    const most = parseSize("18446744073709551615 B");
    expect(plain(inBytes(most.exact))).toBe("18446744073709551615");
    const table = Object.fromEntries(convertSize(most.exact).map((r) => [r.unit.id, r]));
    expect(table.bit).toMatchObject({ text: "147,573,952,589,676,412,920", copies: "147573952589676412920" });
    expect(table.KiB.text).toBe("18,014,398,509,481,984");
    expect(table.GB).toMatchObject({ text: "18,446,744,074", copies: "18446744074" });
    expect(plain(inBytes(parseSize("8.5 bit").exact))).toBe("1.0625");
    expect(plain(inBytes(parseSize("0.1 KiB").exact))).toBe("102.4");
    const small = Object.fromEntries(convertSize(parseSize("1 bit").exact, "de").map((r) => [r.unit.id, r.text]));
    expect(small).toMatchObject({ bit: "1", B: "0,125", KiB: "0,00012207", MB: "0,000000125" });
  });

  it("formats numbers without noise", () => {
    expect(formatNumber(0)).toBe("0");
    expect(formatNumber(1234567)).toBe("1,234,567");
    expect(formatNumber(0.1 + 0.2)).toBe("0.3");
    expect(formatNumber(1234.5678)).toBe("1,234.57");
    expect(formatNumber(0.000001234)).toBe("0.000001234");
    expect(formatNumber(1e-12)).toBe("1e-12");
    expect(formatNumber(-0.5)).toBe("-0.5");
  });
});

const lengthOf = (text: string, unit?: string) => parseDuration(text, unit).length;

describe("durations", () => {
  const H = 3600e9;
  const ns = (text: string, unit?: string) => toNumber(lengthOf(text, unit));
  const said = (text: string) => durationWords(lengthOf(text), "en");
  const forms = (text: string, unit?: string) => {
    const length = lengthOf(text, unit);
    return [compactDuration(length), goDuration(length), clockDuration(length), isoDuration(length)];
  };

  it("says that systemd and nginx read the compact form only where they do", () => {
    const readers = (text: string) => [compactDuration(lengthOf(text)), compactReaders(lengthOf(text))];
    expect(readers("1d 2h 30m")).toEqual(["1d 2h 30m", "both"]);
    expect(readers("250 ms")).toEqual(["250ms", "both"]);
    expect(readers("0")).toEqual(["0s", "both"]);
    // nginx knows no decimals and nothing below a millisecond.
    expect(readers("1m 3.5s")).toEqual(["1m 3.5s", "systemd"]);
    expect(readers("1.5 ms")).toEqual(["1.5ms", "systemd"]);
    expect(readers("40 µs")).toEqual(["40µs", "systemd"]);
    // systemd counts microseconds, in 64 bits, and forwards only.
    expect(readers("1.0000001s")[1]).toBeNull();
    expect(readers("300 ns")[1]).toBeNull();
    expect(readers("-45s")[1]).toBeNull();
    expect(readers("600000 years")[1]).toBeNull();
    expect(readers("500000 years")[1]).toBe("both");
  });

  const analyze = "/usr/bin/systemd-analyze";
  it.skipIf(!existsSync(analyze))("systemd reads the compact form as the same length", () => {
    const texts = ["0", "1ms", "250 ms", "40 µs", "1.5 ms", "3.5s", "1m 3.000001s", "1d 2h 30m", "365d 0.123456s", "1234567890123", "500000 years"];
    // Some numbers that nobody picked: 0.000007 s, 0.00049 s and so on up to 9 years.
    for (let n = 7n; n < 3n * 10n ** 14n; n = n * 7n + 3n) texts.push(`${n} µs`);
    const lengths = texts.map((text) => lengthOf(text));
    expect(lengths.map(compactReaders)).not.toContain(null);
    const printed = execFileSync(analyze, ["timespan", ...lengths.map(compactDuration)], { encoding: "utf8" });
    const read = [...printed.matchAll(/(?:[μµu]s): (\d+)/g)].map(([, microseconds]) => microseconds);
    expect(read).toEqual(lengths.map((length) => plain(moved(length, -3))));
  });

  it("parses unit lists, clock time and ISO 8601", () => {
    expect(ns("90")).toBe(90e9);
    expect(ns("90", "min")).toBe(1.5 * H);
    expect(ns("1h 30m")).toBe(1.5 * H);
    expect(ns("1.5 hours")).toBe(1.5 * H);
    expect(ns("1 day, 2 hours and 3 minutes")).toBe(26 * H + 180e9);
    expect(ns("250ms")).toBe(250e6);
    expect(ns("5µs")).toBe(5000);
    expect(ns("1:30:00")).toBe(1.5 * H);
    expect(ns("02:05.5")).toBe(125.5e9);
    expect(ns("PT1H30M")).toBe(1.5 * H);
    expect(ns("P1DT12H")).toBe(36 * H);
    expect(ns("P2W")).toBe(14 * 24 * H);
    expect(ns("P0,5DT0,5H")).toBe(12.5 * H);
    expect(ns("PT0.5S")).toBe(5e8);
    expect(ns("-45s")).toBe(-45e9);
    expect(ns("-PT45S")).toBe(-45e9);
    expect(ns("-0:45")).toBe(-45e9);
    expect(() => parseDuration("soon")).toThrow();
    expect(() => parseDuration("5 fortnights")).toThrow();
    expect(() => parseDuration("1h banana")).toThrow();
    expect(() => parseDuration("")).toThrow();
  });

  it("reads what programs write", () => {
    // Python, PostgreSQL, uptime, ps, .NET, the time of a shell, and how it is written by hand
    expect(ns("1 day, 2:30:00")).toBe(26.5 * H);
    expect(ns("-1 day, 23:59:59")).toBe(-1e9);
    expect(ns("1 mon 3 days 04:05:06.789")).toBe(2_629_746e9 + 76 * H + 306.789e9);
    expect(ns("-3 days -04:05:06")).toBe(-(76 * H + 306e9));
    expect(ns("3 days, 4:05")).toBe(76 * H + 300e9);
    expect(ns("2-03:04:05")).toBe(51 * H + 245e9);
    expect(ns("2.03:04:05.5")).toBe(51 * H + 245.5e9);
    expect(ns("0m1.234s")).toBe(1.234e9);
    expect(ns("1h30")).toBe(1.5 * H);
    expect(ns("5 min 30")).toBe(330e9);
    expect(ns("10 sec.")).toBe(10e9);
    expect(ns("2 hrs., 5 min.")).toBe(2 * H + 300e9);
    for (const text of ["1h 2:30", "30 1h", "1h 300", "1d 12", "1 2 h", "2024-01-05 10:20", "1:2:3:4"]) expect(() => parseDuration(text), text).toThrow();
  });

  it("tells a month from a minute, and says so", () => {
    const month = 2_629_746e9;
    for (const [text, length] of [["1M", month], ["1Y 2M", 14 * month], ["2M 3d", 2 * month + 72 * H], ["1m", 60e9], ["1H 30M", 1.5 * H], ["5M 30S", 330e9], ["2D 5M", 48 * H + 300e9]] as const) expect(ns(text), text).toBe(length);
    const doubts = (text: string) => parseDuration(text).doubts.map(({ text }) => text.slice(0, 9));
    expect(doubts("5M")).toEqual(["M is read"]);
    expect(doubts("5m")).toEqual([]);
    expect(doubts("1H 30M")).toEqual([]);
    expect(doubts("1:30")).toEqual(["Read as m"]);
    expect(doubts("1:30:00")).toEqual([]);
    expect(doubts("1:30.5")).toEqual([]);
    expect(doubts("1,500M")).toEqual(["The numbe", "M is read"]);
  });

  it.skipIf(!existsSync(analyze))("systemd takes M for a month and m for a minute as well", () => {
    const read = (text: string) => Number(/(?:[μµu]s): (\d+)/.exec(execFileSync(analyze, ["timespan", text], { encoding: "utf8" }))?.[1]) * 1000;
    // It counts 30.44 days for a month, this tool a twelfth of 365.2425.
    for (const text of ["1M", "1y 2M", "5m", "2h 5m"]) expect(Math.abs(read(text) / ns(text) - 1), text).toBeLessThan(0.001);
  });

  const python = "/usr/bin/python3";
  it.skipIf(!existsSync(python))("reads the durations of Python", () => {
    const script = "import random, datetime\nrandom.seed(29)\nfor n in range(600):\n  us = random.randint(-10 ** (n % 17), 10 ** (n % 17))\n  print(us, datetime.timedelta(microseconds=us), sep='|')";
    const lines = execFileSync(python, ["-c", script], { encoding: "utf8" }).trim().split("\n");
    expect(lines).toHaveLength(600);
    expect(lines.map((line) => plain(moved(lengthOf(line.split("|")[1]), -3)))).toEqual(lines.map((line) => line.split("|")[0]));
  });

  it("formats in each style", () => {
    expect(said("1d 2h 30m")).toBe("1 day, 2 hours, 30 minutes");
    expect(forms("1d 2h 30m")).toEqual(["1d 2h 30m", "26h30m0s", "26:30:00", "P1DT2H30M"]);
    expect(forms("90.5")).toEqual(["1m 30.5s", "1m30.5s", "00:01:30.5", "PT1M30.5S"]);
    expect(forms("1h 1s")).toEqual(["1h 1s", "1h0m1s", "01:00:01", "PT1H1S"]);
    expect(forms("2 days")).toEqual(["2d", "48h0m0s", "48:00:00", "P2D"]);
    expect(forms("0")).toEqual(["0s", "0s", "00:00:00", "PT0S"]);
    expect(forms("-45s")).toEqual(["-45s", "-45s", "-00:00:45", "-PT45S"]);
    expect(said("0")).toBe("0 seconds");
    expect(said("1")).toBe("1 second");
    expect(said("-1h")).toBe("minus 1 hour");
    const table = Object.fromEntries(convertDuration(lengthOf("1d 2h 30m")).map((r) => [r.unit.id, r.text]));
    expect(table.s).toBe("95,400");
    expect(table.h).toBe("26.5");
    expect(table.ms).toBe("95,400,000");
  });

  it("keeps every digit below a second", () => {
    expect(said("250ms")).toBe("250 milliseconds");
    expect(said("1ms")).toBe("1 millisecond");
    expect(said("123.456789 ms")).toBe("123.456789 milliseconds");
    expect(forms("123.456789 ms")).toEqual(["123.456789ms", "123.456789ms", "00:00:00.123456789", "PT0.123456789S"]);
    expect(forms("1500 ns")).toEqual(["1.5µs", "1.5µs", "00:00:00.0000015", "PT0.0000015S"]);
    // One turn of a processor's clock. Go counts whole nanoseconds.
    expect(said("0.3 ns")).toBe("0.3 nanoseconds");
    expect(forms("0.3 ns")).toEqual(["0.3ns", null, "00:00:00.0000000003", "PT0.0000000003S"]);
    // A third of an hour as programs print it is 20 minutes and no noise.
    expect(said("0.3333333333333333 h")).toBe("20 minutes");
  });

  it("counts long ones to the last nanosecond", () => {
    expect(said("1234567890123")).toBe("14,288,980 days, 5 hours, 2 minutes, 3 seconds");
    expect(said("5000000001")).toBe("57,870 days, 8 hours, 53 minutes, 21 seconds");
    expect(said("365d 0.123456789s")).toBe("365 days, 0.123456789 seconds");
    expect(said("1y 1ns")).toBe("365 days, 5 hours, 49 minutes, 12.000000001 seconds");
    // The longest time.Duration of Go, and one nanosecond more.
    expect(forms("9223372036854775807", "ns")).toEqual(["106751d 23h 47m 16.854775807s", "2562047h47m16.854775807s", "2562047:47:16.854775807", "P106751DT23H47M16.854775807S"]);
    expect(goDuration(lengthOf("9223372036854775808", "ns"))).toBeNull();
    expect(goDuration(lengthOf("-9223372036854775808", "ns"))).toBe("-2562047h47m16.854775808s");
    expect(convertDuration(lengthOf("9223372036854775807", "ns"))[0].text).toBe("9,223,372,036,854,775,807");
    expect(isoDuration(lengthOf("1e30"))).toBe("P11574074074074074074074074DT1H46M40S");
    const table = (text: string) => Object.fromEntries(convertDuration(lengthOf(text)).map((r) => [r.unit.id, r.text]));
    expect(table("1234567890123").ns).toBe("1,234,567,890,123,000,000,000");
    expect(table("1e30")).toMatchObject({ ns: "1e+39", d: "11,574,074,074,074,074,074,074,074" });
  });

  it("round-trips its own output", () => {
    for (const text of ["1s", "61s", "1h", "3d 5s", "1.5s", "1234567890123.000000001s", "0.3ns"]) {
      const length = lengthOf(text);
      for (const form of [compactDuration, isoDuration, clockDuration]) expect(plain(lengthOf(form(length)))).toBe(plain(length));
    }
  });
});

describe("chmod", () => {
  it("converts between octal and symbolic", () => {
    expect(toSymbolic(0o755)).toBe("rwxr-xr-x");
    expect(toSymbolic(0o644)).toBe("rw-r--r--");
    expect(toSymbolic(0o4755)).toBe("rwsr-xr-x");
    expect(toSymbolic(0o2644)).toBe("rw-r-Sr--");
    expect(toSymbolic(0o1777)).toBe("rwxrwxrwt");
    expect(toSymbolic(0o1776)).toBe("rwxrwxrwT");
    expect(toOctal(0o755)).toBe("755");
    expect(toOctal(0o4755)).toBe("4755");
    expect(toOctal(0o7)).toBe("007");
    expect(toOctal(0o644, true)).toBe("0644");
  });

  it("parses every notation", () => {
    expect(parseMode("755")).toBe(0o755);
    expect(parseMode("0644")).toBe(0o644);
    expect(parseMode("4755")).toBe(0o4755);
    expect(parseMode("rwxr-xr-x")).toBe(0o755);
    expect(parseMode("-rw-r--r--")).toBe(0o644);
    expect(parseMode("drwxrwxrwt")).toBe(0o1777);
    expect(parseMode("rwsr-sr-x")).toBe(0o6755);
    expect(parseMode("u=rwx,g=rx,o=")).toBe(0o750);
    expect(parseMode("a+r")).toBe(0o444);
    for (const bad of ["", "888", "12345", "rwxrwx", "hello", "u+z"]) expect(() => parseMode(bad), bad).toThrow();
  });

  it("applies symbolic clauses to an existing mode", () => {
    expect(applyClauses("go-w", 0o777)).toBe(0o755);
    expect(applyClauses("+x", 0o644)).toBe(0o755);
    expect(applyClauses("u+s,o+t", 0o755)).toBe(0o5755);
    expect(applyClauses("a=r", 0o777)).toBe(0o444);
    expect(applyClauses("g+X", 0o644)).toBe(0o644);
    expect(applyClauses("g+X", 0o744)).toBe(0o754);
  });

  it("round-trips all 4,096 modes", () => {
    for (let mode = 0; mode < 0o10000; mode++) {
      expect(parseMode(toSymbolic(mode))).toBe(mode);
      expect(parseMode(toOctal(mode, true))).toBe(mode);
      expect(parseMode(toClauses(mode))).toBe(mode);
    }
  });

  it("describes a mode and warns about risky ones", () => {
    const d = describeMode(0o640);
    expect(d.lines).toEqual([
      { who: "Owner", text: "read and write" },
      { who: "Group", text: "read only" },
      { who: "Others", text: "no access" },
    ]);
    expect(d.umask).toBe("137");
    expect(describeMode(0o755).lines[0].text).toBe("read, write and execute");
    expect(describeMode(0o777).warnings.length).toBe(2);
    expect(describeMode(0o4755).special[0]).toMatch(/setuid/);
    expect(describeMode(0o600).warnings).toEqual([]);
    expect(describeMode(0o022).umask).toBe("755");
  });
});

describe("cron", () => {
  it("describes common expressions", () => {
    const cases: [string, string][] = [
      ["* * * * *", "Every minute."],
      ["*/15 * * * *", "Every 15 minutes."],
      ["0 * * * *", "At minute 0 past every hour."],
      ["0,30 * * * *", "At minutes 0 and 30 past every hour."],
      ["30 2 * * *", "At 02:30."],
      ["0 9 * * 1-5", "At 09:00, Monday through Friday."],
      ["0 9,17 * * *", "At 09:00 and 17:00."],
      ["0 0 1 * *", "At 00:00, on the 1st of the month."],
      ["0 0 1 1 *", "At 00:00, on the 1st of the month, in January."],
      ["0 */6 * * *", "At minute 0, every 6 hours."],
      ["*/5 9-17 * * *", "Every 5 minutes, from 09:00 through 17:59."],
      ["0 9-17 * * *", "At minute 0, every hour from 09:00 through 17:00."],
      ["*/7 * * * *", "At minutes 0, 7, 14, 21, 28, 35, 42, 49 and 56 past every hour."],
      ["10/25 * * * *", "At minutes 10 and 35 past every hour."],
      ["0 */5 * * *", "At 00:00, 05:00, 10:00, 15:00 and 20:00."],
      ["0 0 */10 * *", "At 00:00, on the 1st, the 11th, the 21st and the 31st of the month."],
      ["0 0 * * */2", "At 00:00, on Sunday, Tuesday, Thursday and Saturday."],
      ["0 8-18/2 * * mon-fri", "At minute 0, every 2 hours from 08:00 through 18:00, Monday through Friday."],
      ["15 14 1 * 5", "At 14:15, on the 1st of the month or on Friday."],
      ["0 0 * * 0", "At 00:00, on Sunday."],
      ["0 0 * * 7", "At 00:00, on Sunday."],
      ["0 12 * jan,jul *", "At 12:00, in January and July."],
      ["0 0 */2 * *", "At 00:00, every 2nd day of the month, starting on the 1st."],
      ["0 0 1,15 * *", "At 00:00, on the 1st and the 15th of the month."],
      ["5/20 * * * *", "Every 20 minutes starting at minute 5 past every hour."],
      ["10-20 3 * * *", "Every minute from 10 through 20 during the hour of 03:00."],
      ["0 0 * 6-8 *", "At 00:00, in June through August."],
      ["0 0 * */3 *", "At 00:00, in January, April, July and October."],
      ["@daily", "At 00:00."],
      ["@hourly", "At minute 0 past every hour."],
      ["*/10 * * * * *", "Every 10 seconds, every minute."],
      ["30 0 9 * * 1", "Second 30, at 09:00, on Monday."],
    ];
    for (const [expression, expected] of cases) expect(describeCron(parseCron(expression)), expression).toBe(expected);
  });

  it("goes on in the next line between groups of digits, and behind a slash", () => {
    expect(pieces("192,600,000,000,000")).toEqual(["192,", "600,", "000,", "000,", "000"]);
    expect(pieces("192\u202f600\u202f000\u202f000")).toEqual(["192\u202f", "600\u202f", "000\u202f", "000"]);
    expect(pieces("১৯,২৬,০০,০০,০০০")).toEqual(["১৯,", "২৬,", "০০,", "০০,", "০০০"]);
    expect(pieces("application/manifest+json")).toEqual(["application/", "manifest+json"]);
    expect(pieces("application/vnd.oasis.opendocument.text")).toEqual(["application/", "vnd.", "oasis.", "opendocument.", "text"]);
    for (const whole of ["1,234,567", "1.0245678901234567", "d41d8cd98f00b204e9800998ecf8427e", "2023-11-14T22:13:20.5Z"]) expect(pieces(whole)).toEqual([whole]);
  });

  it("puts the parts together with the marks of the language", () => {
    const cron = parseCron("30 5 * 3 1");
    expect(describeSchedule(cron, "de").summary).toBe("At 05:30; Day of week: Montag; Month: März");
    expect(describeSchedule(cron, "fr").summary).toBe("At 05:30\u202f; Day of week\u00a0: lundi\u202f; Month\u00a0: mars");
    expect(describeSchedule(cron, "zh").summary).toBe("At 05:30；Day of week：星期一；Month：三月");
  });

  it("tells the times in a line of a crontab from the command", () => {
    for (const [line, source, command] of [
      ["30 5 * * 1  tar -zcf /var/home.tgz /home/", "30 5 * * 1", "tar -zcf /var/home.tgz /home/"],
      ["17 *\t* * *\troot    cd / && run-parts", "17 * * * *", "root    cd / && run-parts"],
      ["*/5 * * * * 7z a deck.7z cards", "*/5 * * * *", "7z a deck.7z cards"],
      ["@daily /usr/bin/true", "@daily", "/usr/bin/true"],
      ["0 30 5 * * 1", "0 30 5 * * 1", ""],
      ["0 30 5 * * MON-FRI", "0 30 5 * * MON-FRI", ""],
    ]) {
      const cron = parseCron(line);
      expect([cron.source, cron.command], line).toEqual([source, command]);
    }
    // Seven fields are a schedule of Quartz with a year, not a command called 2026.
    expect(() => parseCron("0 0 12 ? * MON-FRI 2026")).toThrow(/This has 7/);
    expect(() => parseCron("60 * * * * /usr/bin/true")).toThrow(/between 0 and 59/);
  });

  it("describes every built-in example without throwing", () => {
    for (const example of CRON_EXAMPLES) expect(describeCron(parseCron(example.expression))).toMatch(/\.$/);
  });

  it("explains errors", () => {
    expect(() => parseCron("")).toThrow();
    expect(() => parseCron("* * * *")).toThrow(/5 fields/);
    expect(() => parseCron("60 * * * *")).toThrow(/between 0 and 59/);
    expect(() => parseCron("* 24 * * *")).toThrow();
    expect(() => parseCron("* * 0 * *")).toThrow();
    expect(() => parseCron("* * * 13 *")).toThrow();
    expect(() => parseCron("* * * * 8")).toThrow();
    // Names are three letters or whole, and what was typed is said as it was typed.
    expect(parseCron("0 0 * march monday").dayOfWeek.values).toEqual([1]);
    for (const line of ["0 0 * marzipan *", "0 0 * * mond", "0 0 * * mo"]) expect(() => parseCron(line), line).toThrow(/is not a valid/);
    expect(() => parseCron("0 5 * * 1 2026")).toThrow("got 2026.");
    expect(() => parseCron("*/0 * * * *")).toThrow(/step/);
    expect(() => parseCron("5-1 * * * *")).toThrow(/backwards/);
    expect(() => parseCron("1,,2 * * * *")).toThrow();
    expect(() => parseCron("* * L * *")).toThrow(/Quartz/);
    expect(() => parseCron("@reboot")).toThrow(/startup|starts/);
    expect(() => parseCron("@reboot /usr/bin/true")).toThrow(/startup|starts/);
    expect(() => parseCron("@fortnightly")).toThrow();
  });

  it("expands fields", () => {
    const cron = parseCron("*/20 8-10 1,15 jan-mar sun,sat");
    expect(cron.minute.values).toEqual([0, 20, 40]);
    expect(cron.hour.values).toEqual([8, 9, 10]);
    expect(cron.dayOfMonth.values).toEqual([1, 15]);
    expect(cron.month.values).toEqual([1, 2, 3]);
    expect(cron.dayOfWeek.values).toEqual([0, 6]);
    expect(usesDayOr(cron)).toBe(true);
    expect(explainFields(cron).map((r) => r.meaning)).toEqual(["0, 20, 40", "8, 9, 10", "1, 15", "Jan, Feb, Mar", "Sun, Sat"]);
    expect(parseCron("0 0 * * 7").dayOfWeek.values).toEqual([0]);
    expect(parseCron("0 0 * * 5-7").dayOfWeek.values).toEqual([0, 5, 6]);
  });

  const iso = (dates: Date[]) => dates.map((d) => d.toISOString());

  it("finds the next run times", () => {
    const from = new Date("2025-01-01T12:07:30Z");
    expect(iso(nextRuns(parseCron("*/15 * * * *"), from, 3, true))).toEqual(["2025-01-01T12:15:00.000Z", "2025-01-01T12:30:00.000Z", "2025-01-01T12:45:00.000Z"]);
    expect(iso(nextRuns(parseCron("0 9 * * 1-5"), from, 4, true))).toEqual([
      "2025-01-02T09:00:00.000Z",
      "2025-01-03T09:00:00.000Z",
      "2025-01-06T09:00:00.000Z",
      "2025-01-07T09:00:00.000Z",
    ]);
    expect(iso(nextRuns(parseCron("0 0 1 * *"), from, 2, true))).toEqual(["2025-02-01T00:00:00.000Z", "2025-03-01T00:00:00.000Z"]);
    expect(iso(nextRuns(parseCron("0 0 29 2 *"), from, 2, true))).toEqual(["2028-02-29T00:00:00.000Z", "2032-02-29T00:00:00.000Z"]);
    expect(iso(nextRuns(parseCron("0 0 31 * *"), from, 3, true))).toEqual(["2025-01-31T00:00:00.000Z", "2025-03-31T00:00:00.000Z", "2025-05-31T00:00:00.000Z"]);
  });

  it("starts strictly after the given time", () => {
    const exact = new Date("2025-01-01T12:15:00Z");
    expect(iso(nextRuns(parseCron("*/15 * * * *"), exact, 1, true))).toEqual(["2025-01-01T12:30:00.000Z"]);
    expect(iso(nextRuns(parseCron("* * * * *"), new Date("2025-01-01T12:15:00.001Z"), 1, true))).toEqual(["2025-01-01T12:16:00.000Z"]);
  });

  it("uses OR when both day fields are restricted", () => {
    // 1 January 2025 is a Wednesday: runs on the 1st of each month and on every Friday.
    const runs = iso(nextRuns(parseCron("0 0 1 * 5"), new Date("2025-01-01T00:00:00Z"), 5, true));
    expect(runs).toEqual(["2025-01-03T00:00:00.000Z", "2025-01-10T00:00:00.000Z", "2025-01-17T00:00:00.000Z", "2025-01-24T00:00:00.000Z", "2025-01-31T00:00:00.000Z"]);
    expect(iso(nextRuns(parseCron("0 0 1 * 5"), new Date("2025-01-31T00:00:00Z"), 1, true))).toEqual(["2025-02-01T00:00:00.000Z"]);
  });

  it("supports a seconds field and gives up on impossible dates", () => {
    const from = new Date("2025-01-01T00:00:00Z");
    expect(iso(nextRuns(parseCron("*/20 * * * * *"), from, 3, true))).toEqual(["2025-01-01T00:00:20.000Z", "2025-01-01T00:00:40.000Z", "2025-01-01T00:01:00.000Z"]);
    expect(nextRuns(parseCron("0 0 30 2 *"), from, 3, true)).toEqual([]);
  });

  it("works in local time too", () => {
    const runs = nextRuns(parseCron("30 4 * * *"), new Date(2025, 5, 1, 12, 0, 0), 2);
    expect(runs.map((d) => [d.getDate(), d.getHours(), d.getMinutes()])).toEqual([
      [2, 4, 30],
      [3, 4, 30],
    ]);
  });
});

describe("HTTP status codes", () => {
  it("has unique, sorted codes with complete entries", () => {
    const codes = HTTP_STATUSES.map((s) => s.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect([...codes].sort((a, b) => a - b)).toEqual(codes);
    for (const s of HTTP_STATUSES) {
      expect(s.code).toBeGreaterThanOrEqual(100);
      expect(s.code).toBeLessThan(600);
      expect(s.name.length).toBeGreaterThan(1);
      expect(s.description.endsWith(".")).toBe(true);
    }
  });

  it("looks up and searches", () => {
    expect(findStatus(404)?.name).toBe("Not Found");
    expect(findStatus(418)?.name).toBe("I'm a teapot");
    const translate = (text: string) => text === "RFC 2324 (April Fools')" ? "RFC 2324 (poisson d’avril)" : text;
    expect(searchStatuses("poisson", translate).map((s) => s.code)).toEqual([418]);
    expect(findStatus(299)).toBeUndefined();
    expect(searchStatuses("40").map((s) => s.code)).toEqual([400, 401, 402, 403, 404, 405, 406, 407, 408, 409]);
    expect(searchStatuses("3xx").every((s) => s.code >= 300 && s.code < 400)).toBe(true);
    expect(searchStatuses("rate limiting").map((s) => s.code)).toEqual([429]);
    expect(searchStatuses("gateway").map((s) => s.code)).toEqual([502, 504]);
    expect(searchStatuses("").length).toBe(HTTP_STATUSES.length);
    expect(searchStatuses("zzzz")).toEqual([]);
  });
});

describe("MIME types", () => {
  it("has no duplicate types or extensions", () => {
    const types = MIME_TYPES.map((m) => m.type);
    expect(new Set(types).size).toBe(types.length);
    const extensions = MIME_TYPES.flatMap((m) => m.extensions);
    expect(extensions.filter((e, i) => extensions.indexOf(e) !== i)).toEqual([]);
    for (const m of MIME_TYPES) expect(m.type).toMatch(/^[a-z]+\/[a-z0-9.+-]+$/);
  });

  it("looks up by extension and by type", () => {
    expect(mimeForExtension("photo.JPG")?.type).toBe("image/jpeg");
    expect(mimeForExtension(".json")?.type).toBe("application/json");
    expect(mimeForExtension("woff2")?.type).toBe("font/woff2");
    expect(mimeForExtension("archive.tar.gz")?.type).toBe("application/gzip");
    expect(mimeForExtension("app.ts")?.type).toBe("text/x-typescript");
    expect(mimeForExtension("nope.xyz")).toBeUndefined();
    // Named by the registry of IANA (RFC 9512, 2585, 9559) and by what Apache and nginx send for .crt.
    expect(mimeForExtension("compose.yml")?.type).toBe("application/yaml");
    expect(mimeForType("text/yaml; charset=utf-8")?.type).toBe("application/yaml");
    expect(mimeForExtension("server.crt")?.type).toBe("application/x-x509-ca-cert");
    expect(mimeForType("application/pkix-cert")?.extensions).toContain("cer");
    expect(mimeForType("video/matroska")?.extensions).toEqual(["mkv"]);
    expect(mimeForType("text/html; charset=utf-8")?.extensions[0]).toBe("html");
    expect(mimeForType("application/javascript")?.type).toBe("text/javascript");
    expect(mimeForType("IMAGE/JPG")?.type).toBe("image/jpeg");
    expect(contentTypeHeader(mimeForExtension("json")!)).toBe("application/json; charset=utf-8");
    expect(contentTypeHeader(mimeForExtension("png")!)).toBe("image/png");
    expect(contentTypeHeader(mimeForExtension("svg")!)).toBe("image/svg+xml; charset=utf-8");
  });

  it("searches with the best match first", () => {
    expect(searchMime("png")[0].type).toBe("image/png");
    expect(searchMime(".svg")[0].type).toBe("image/svg+xml");
    expect(searchMime("image/")?.every((m) => m.type.startsWith("image/"))).toBe(true);
    expect(searchMime("excel").map((m) => m.extensions[0])).toEqual(["xls", "xlsx"]);
    expect(searchMime("font").length).toBeGreaterThanOrEqual(5);
    expect(searchMime("qqqq")).toEqual([]);
  });
});

describe("line-ending and encoding inspector", () => {
  it("detects byte order marks", () => {
    expect(inspectBytes(Uint8Array.of(0xef, 0xbb, 0xbf, 0x68, 0x69))).toMatchObject({ encoding: "utf-8", bom: { name: "UTF-8", bytes: "EF BB BF" }, text: "\uFEFFhi" });
    expect(inspectBytes(Uint8Array.of(0xff, 0xfe, 0x68, 0x00, 0x69, 0x00))).toMatchObject({ encoding: "utf-16le", text: "\uFEFFhi" });
    expect(inspectBytes(Uint8Array.of(0xfe, 0xff, 0x00, 0x68, 0x00, 0x69))).toMatchObject({ encoding: "utf-16be", text: "\uFEFFhi" });
    expect(inspectBytes(Uint8Array.of(0xff, 0xfe, 0, 0, 0x68, 0, 0, 0))).toMatchObject({ encoding: "utf-32le", text: "\uFEFFh" });
    expect(inspectBytes(Uint8Array.of(0, 0, 0xfe, 0xff, 0, 0, 0, 0x68))).toMatchObject({ encoding: "utf-32be", text: "\uFEFFh" });
  });

  it("guesses the encoding when there is no BOM", () => {
    expect(inspectBytes(utf8Encode("plain ascii\n"))).toMatchObject({ encoding: "ascii", bom: null, confidence: "certain" });
    expect(inspectBytes(utf8Encode("naïve café"))).toMatchObject({ encoding: "utf-8", text: "naïve café" });
    expect(inspectBytes(Uint8Array.of(0x63, 0x61, 0x66, 0xe9))).toMatchObject({ encoding: "windows-1252", text: "café", confidence: "guess" });
    expect(inspectBytes(Uint8Array.of(0x68, 0, 0x65, 0, 0x6c, 0, 0x6c, 0, 0x6f, 0))).toMatchObject({ encoding: "utf-16le", text: "hello" });
    expect(inspectBytes(Uint8Array.of(0, 0x68, 0, 0x65, 0, 0x6c, 0, 0x6c, 0, 0x6f))).toMatchObject({ encoding: "utf-16be", text: "hello" });
    expect(inspectBytes(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 1, 2, 3)).encoding).toBe("binary");
    expect(inspectBytes(new Uint8Array(0))).toMatchObject({ encoding: "ascii", text: "" });
  });

  it("counts line endings", () => {
    expect(inspectText("a\nb\nc\n")).toMatchObject({ lines: 3, lf: 3, crlf: 0, cr: 0, lineEnding: "lf", endsWithNewline: true });
    expect(inspectText("a\r\nb\r\nc")).toMatchObject({ lines: 3, lf: 0, crlf: 2, lineEnding: "crlf", endsWithNewline: false });
    expect(inspectText("a\rb")).toMatchObject({ cr: 1, lineEnding: "cr", lines: 2 });
    expect(inspectText("a\r\nb\nc\rd")).toMatchObject({ lf: 1, crlf: 1, cr: 1, lineEnding: "mixed", lines: 4 });
    expect(inspectText("one line")).toMatchObject({ lines: 1, lineEnding: "none" });
    expect(inspectText("")).toMatchObject({ lines: 0, characters: 0, utf8Bytes: 0 });
  });

  it("counts characters, bytes and whitespace problems", () => {
    const report = inspectText("\tfoo  \n  bar\n \tbaz\né😀");
    expect(report).toMatchObject({ trailingWhitespaceLines: 1, tabIndentedLines: 1, spaceIndentedLines: 1, mixedIndentLines: 1, nonAscii: 2, longestLine: 6 });
    expect(inspectText("é😀")).toMatchObject({ characters: 2, utf8Bytes: 6 });
    expect(inspectText("a\r\nb")).toMatchObject({ characters: 4, utf8Bytes: 4 });
  });

  it("finds hidden characters and where they first appear", () => {
    const report = inspectText("\uFEFFfirst\nzero\u200bwidth and\u00a0nbsp\u200b\n");
    expect(report.hasBom).toBe(true);
    expect(report.hidden.map((h) => [h.notation, h.count, h.line, h.column])).toEqual([
      ["U+200B", 2, 2, 5],
      ["U+FEFF", 1, 1, 1],
      ["U+00A0", 1, 2, 15],
    ]);
    expect(inspectText("plain text\twith tab\n").hidden).toEqual([]);
    expect(inspectText("emoji ❤️ is fine").hidden).toEqual([]);
  });

  it("makes whitespace visible", () => {
    const seen = (text: string, ...most: number[]) => {
      const { lines, shown } = visualize(text, ...most);
      return [...lines.map((line) => line.map((t) => (t.type === "text" ? t.value : `[${t.label}]`)).join("")), shown];
    };
    expect(seen("a b\t\r\nc\u200b\n")).toEqual(["a[·]b[→][CRLF]", "c[ZWSP][LF]", "", 9]);
    expect(seen("\r\r\n\n")).toEqual(["[CR]", "[CRLF]", "[LF]", "", 4]);
    // A row of spaces or tabs is one mark, hidden characters stand one by one.
    expect(seen("    a\t\t b\u200b\u200b")).toEqual(["[····]a[→→][·]b[ZWSP][ZWSP]", 11]);
    expect(seen("x".repeat(50), 10)).toEqual(["x".repeat(10), 10]);
    expect(seen("\n".repeat(50), 40, 3)).toEqual(["[LF]", "[LF]", "[LF]", "", 3]);
    // Neither an emoji nor a line break is cut in two.
    expect(seen("ab😀c", 3)).toEqual(["ab😀", 4]);
    expect(seen("ab\r\nc", 3)).toEqual(["ab[CRLF]", "", 4]);
  });

  it("converts and cleans", () => {
    expect(convertLineEndings("a\r\nb\rc\nd", "lf")).toBe("a\nb\nc\nd");
    expect(convertLineEndings("a\r\nb\rc\nd", "crlf")).toBe("a\r\nb\r\nc\r\nd");
    expect(convertLineEndings("a\nb", "cr")).toBe("a\rb");
    expect(stripBom("\uFEFFhi")).toBe("hi");
    expect(stripHidden("\uFEFFa\u200bb\u00a0c\td\ne\u202e")).toBe("ab c\td\ne");
    expect(trimTrailingWhitespace("a  \r\nb\t\nc ")).toBe("a\r\nb\nc");
  });
});
