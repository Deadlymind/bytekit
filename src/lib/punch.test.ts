import { describe, expect, it } from "vitest";
import { TOOLS } from "./tools";
import { COLUMNS, cardDrawing, holePath, holesOf, punch, read, ROWS, spell } from "./punch";

describe("the card code", () => {
  // From the IBM System/360 reference card (GX20-1703): the same character as hexadecimal EBCDIC and as holes.
  it.each([
    ["A", "12, 1"],
    ["I", "12, 9"],
    ["J", "11, 1"],
    ["R", "11, 9"],
    ["S", "0, 2"],
    ["Z", "0, 9"],
    ["a", "12, 0, 1"],
    ["r", "12, 11, 9"],
    ["s", "11, 0, 2"],
    ["z", "11, 0, 9"],
    ["7", "7"],
    ["/", "0, 1"],
    ["&", "12"],
    ["-", "11"],
    [".", "12, 3, 8"],
    ["$", "11, 3, 8"],
    [",", "0, 3, 8"],
    ["#", "3, 8"],
    ["=", "6, 8"],
    ["(", "12, 5, 8"],
  ])("punches %s as %s", (letter, holes) => {
    expect(spell(holesOf(letter) ?? [])).toBe(holes);
  });

  it("has a code of its own for every sign that a keyboard can type", () => {
    const seen = new Set<string>();
    for (let code = 0x21; code <= 0x7e; code += 1) {
      const letter = String.fromCharCode(code);
      const rows = holesOf(letter);
      expect(rows, letter).not.toBeNull();
      expect(read(rows ?? []), letter).toBe(letter);
      seen.add((rows ?? []).join());
    }
    expect(seen.size).toBe(94);
  });

  it("leaves a column empty for what the code does not know, and says so", () => {
    expect(punch("é1")).toEqual([
      { letter: "é", rows: [], known: false },
      { letter: "1", rows: [1], known: true },
    ]);
    expect(punch("a\nb").map(({ letter }) => letter)).toEqual(["a", " ", "b"]);
  });

  it("counts characters, not halves of an emoji, and stops at the limit", () => {
    expect(punch("🂡A", 2).map(({ letter }) => letter)).toEqual(["🂡", "A"]);
    expect(punch("x".repeat(200), COLUMNS)).toHaveLength(80);
  });

  it("draws exactly one hole for each punched row", () => {
    const columns = punch("Base64");
    const holes = columns.reduce((sum, { rows }) => sum + rows.length, 0);
    expect(holePath(columns).match(/M/g)).toHaveLength(holes);
    expect(holes).toBe(2 + 3 + 3 + 3 + 1 + 1);
  });

  it("spells the name of every tool on its card", () => {
    for (const tool of TOOLS) {
      const back = punch(tool.punch).map(({ rows }) => (rows.length ? read(rows) : " "));
      expect(back.join("")).toBe(tool.punch);
      expect(tool.punch.length).toBeLessThanOrEqual(15);
    }
  });

  it("makes a drawing whose holes can be counted, with the text escaped", () => {
    const drawing = cardDrawing("A<B&");
    expect(drawing).toContain("&lt;");
    expect(drawing).toContain("&amp;");
    expect(drawing.match(/<rect /g)).toHaveLength(2 + 3 + 2 + 1);
    // Every other place shows its printed digit: ten rows of eighty, less the holes in rows 0 to 9.
    expect(drawing.match(/>\d<\/text>/g)).toHaveLength(800 - (1 + 2 + 1));
    expect(ROWS).toHaveLength(12);
  });
});
