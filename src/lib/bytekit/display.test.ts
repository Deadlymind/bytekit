import { afterEach, describe, expect, it } from "vitest";
import { plural, setDictionary, t } from "@/i18n";
import { characters, countCharacters } from "./display";

afterEach(() => setDictionary("en", {}));

describe("counting characters", () => {
  it("counts what the list of characters counts", () => {
    for (const text of ["", "a", "Größe 洞 ✓ 👋", "👋👋", "👩‍👩‍👧‍👦", "\ud83d", "\udc4b", "\udc4b\ud83d", "a\ud83da\udc4b"]) expect(countCharacters(text)).toBe([...text].length);
    expect(characters("Größe 洞 ✓ 👋")).toBe("11 characters");
    expect(characters("👋")).toBe("1 character");
    expect(characters(1534)).toBe("1,534 characters");
  });
});

describe("numbers in sentences", () => {
  it("are written the way the language writes them", () => {
    setDictionary("de", { "{count} character": "{count} Zeichen", "{count} characters": "{count} Zeichen", "Port {port}": "Port {port}", "{share} %": "{share} %" });
    expect(characters(1534)).toBe("1.534 Zeichen");
    expect(plural(1, "{count} character", "{count} characters")).toBe("1 Zeichen");
    expect(t("{share} %", { share: 44.8 })).toBe("44,8 %");
    // Whatever is no quantity is passed as a text.
    expect(t("Port {port}", { port: "8443" })).toBe("Port 8443");
  });
});
