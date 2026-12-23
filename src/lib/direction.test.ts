import { describe, expect, it } from "vitest";
import { directionOf } from "./direction";

describe("the direction of a field", () => {
  it("is left to the browser for the texts of everyday, and to the page while the field is empty", () => {
    expect(directionOf("")).toBeUndefined();
    expect(directionOf("", "الصق نصًا مثل &amp;")).toBeUndefined();
    expect(directionOf("", "404, redirect, rate limit")).toBe("ltr");
    expect(directionOf("", "10.29.81.7")).toBe("ltr");
    expect(directionOf("لا تطو", "404, redirect, rate limit")).toBe("auto");
    expect(directionOf("Do not fold")).toBe("auto");
    expect(directionOf("لا تطو")).toBe("auto");
  });

  it("comes from the first letter of a long text", () => {
    expect(directionOf("Do not fold. ".repeat(2000))).toBe("ltr");
    expect(directionOf(`{ "29": "لا تطو", ${'"note": "Do not fold", '.repeat(1000)} }`)).toBe("rtl");
    expect(directionOf(`12: ${"לא לקפל. ".repeat(3000)}`)).toBe("rtl");
    expect(directionOf(`12: ${"𞤁𞤢 ".repeat(6000)}`)).toBe("rtl");
    expect(directionOf(`${"0123456789".repeat(3000)}لا`)).toBe("ltr");
  });
});
