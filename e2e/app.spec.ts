import { createHash, createHmac, createPublicKey, X509Certificate } from "node:crypto";
import { readFile } from "node:fs/promises";
import { deflateRawSync, gunzipSync, gzipSync, inflateRawSync } from "node:zlib";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { calm, settle, shoot, sizes, torn, watch } from "./site";
// What a person does with ByteKit, with results worked out by Node and not by the code of the app.

/** Opens a page and waits until it listens. */
async function open(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await page.waitForFunction(() => document.documentElement.dataset.loadout === "ready");
}
const field = (page: Page | Locator, name: string) => page.getByRole("textbox", { name, exact: true });
const button = (page: Page | Locator, name: string) => page.getByRole("button", { name, exact: true });
/** The value that stands beside a name. */
const fact = (page: Page, name: string) => page.locator("dl > div", { has: page.locator("dt", { hasText: new RegExp(`^${name.replace(/[()]/g, "\\$&")}$`) }) }).locator("dd").first().locator(":scope > :first-child");
const pick = (page: Page, name: string) => page.getByRole("radio", { name, exact: true }).click();
const tick = (page: Page, name: string) => page.getByRole("checkbox", { name, exact: true }).click();
const copied = (page: Page) => page.evaluate(() => navigator.clipboard.readText());
async function saved(page: Page, act: () => Promise<unknown>): Promise<{ name: string; bytes: Buffer; text: string }> {
  const [download] = await Promise.all([page.waitForEvent("download"), act()]);
  const bytes = await readFile(await download.path());
  return { name: download.suggestedFilename(), bytes, text: bytes.toString("utf8") };
}
async function choose(page: Page, name: string, content: Buffer, mimeType = "text/plain"): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await button(page, "Open a file").click();
  await (await chooser).setFiles({ name, mimeType, buffer: content });
}
/** Everything this browser has stored for the site, as one text. */
const everythingStored = (page: Page) =>
  page.evaluate(async () => {
    const found = [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })];
    for (const { name } of await indexedDB.databases()) {
      if (!name) continue;
      const db = await new Promise<IDBDatabase>((done, failed) => {
        const request = indexedDB.open(name);
        request.onsuccess = () => done(request.result);
        request.onerror = () => failed(request.error);
      });
      for (const store of db.objectStoreNames) {
        const all = await new Promise<unknown[]>((done, failed) => {
          const request = db.transaction(store).objectStore(store).getAll();
          request.onsuccess = () => done(request.result);
          request.onerror = () => failed(request.error);
        });
        found.push(JSON.stringify(all));
      }
      db.close();
    }
    return found.join("\n");
  });
const keepOn = async (page: Page) => {
  await tick(page, "Keep my work");
  await expect(page.getByRole("checkbox", { name: "Keep my work" })).toBeChecked();
};
const keptNow = (page: Page) => expect(page.getByText("Kept in this browser, and nowhere else.")).toBeVisible();

/** Writes into a field and presses something before the page has drawn its answer. */
const typeAndPress = (area: Locator, text: string, name: string | null) =>
  area.evaluate(
    async (element, [value, label]) => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(element, value);
      element.dispatchEvent(new Event("input", { bubbles: true }));
      await null;
      if (label === null) element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", ctrlKey: true, bubbles: true, cancelable: true }));
      else [...document.querySelectorAll<HTMLElement>("main button")].find((one) => one.innerText.trim() === label)?.click();
    },
    [text, name] as const,
  );

const sha = (algorithm: string, data: string | Buffer) => createHash(algorithm).update(data).digest("hex");
const deckText = "Do not fold, spindle or mutilate.";

/** What every tool shows with the sample it opens with. */
const samples: [slug: string, check: (page: Page) => Promise<unknown>][] = [
  ["base64", (page) => expect(field(page, "Base64")).toHaveValue(Buffer.from(deckText).toString("base64"))],
  ["url-encode", (page) => expect(field(page, "Encoded")).toHaveValue(encodeURIComponent("cards & holes: 80 columns, 12 rows?"))],
  ["html-entities", async (page) => {
    const escaped = await field(page, "Escaped").inputValue();
    expect(escaped).not.toMatch(/[<>"']/);
    expect(await page.evaluate((html) => new DOMParser().parseFromString(html, "text/html").body.textContent, escaped)).toBe(`<p title="Nora's card">Punched & sorted, 80 × 12 © 1928</p>`);
  }],
  ["unicode-escape", (page) => expect(field(page, "Escaped")).toHaveValue("Gr\\u00F6\\u00DFe \\u6D1E \\u2713 \\uD83D\\uDC4B")],
  ["compress", async (page) => {
    await expect(field(page, "Compressed")).not.toHaveValue("");
    expect(gunzipSync(Buffer.from(await field(page, "Compressed").inputValue(), "base64")).toString()).toContain("Card 32: do not fold, spindle or mutilate.\n");
  }],
  ["url-parser", async (page) => {
    await expect(field(page, "Address")).toHaveValue(/^https:\/\/cards\.example:8443/);
    await expect(page.getByRole("textbox", { name: "Value of sort" })).toHaveValue("colour");
  }],
  ["jwt", async (page) => {
    await expect(page.getByText("clerk-029").first()).toBeVisible();
    await expect(page.getByText("The signature fits", { exact: false }).first()).toBeVisible();
  }],
  ["http-headers", async (page) => {
    await expect(page.getByRole("heading", { name: "Content-Security-Policy" })).toBeVisible();
    await expect(page.getByText("The request succeeded. What the body contains depends on the method.")).toBeVisible();
    await expect(page.getByText("were left out", { exact: false })).toHaveCount(0);
  }],
  ["subnet", async (page) => {
    await expect(page.getByText("10.29.80.0/22").first()).toBeVisible();
    await expect(page.getByText("10.29.83.255").first()).toBeVisible();
    await expect(page.getByText("1,022").first()).toBeVisible();
  }],
  ["http-status", async (page) => {
    await field(page, "Code or words").fill("teapot");
    await expect(page.getByText("418", { exact: true })).toBeVisible();
    await field(page, "Code or words").fill("");
  }],
  ["mime-types", async (page) => {
    await field(page, "Ending, file name or type").fill("deck.tar.gz");
    await expect(page.getByText("application/gzip").first()).toBeVisible();
    await field(page, "Ending, file name or type").fill("");
  }],
  ["hash", async (page) => {
    await expect(page.locator("output")).toHaveText(sha("sha256", deckText));
    for (const [name, node] of [["SHA-512", "sha512"], ["SHA-384", "sha384"], ["SHA-1", "sha1"], ["MD5", "md5"]]) await expect(fact(page, name)).toHaveText(sha(node, deckText));
  }],
  ["uuid", async (page) => {
    const ids = field(page, "New IDs");
    await expect(ids).toHaveValue(/^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\n?){5}$/);
  }],
  ["certificate", async (page) => {
    const pem = await field(page, "Certificate or key").inputValue();
    const first = new X509Certificate(pem);
    await expect(page.getByText(first.fingerprint256.toLowerCase().replaceAll(":", ""), { exact: false }).or(page.getByText(first.fingerprint256)).first()).toBeVisible();
  }],
  ["timestamp", async (page) => {
    await expect(page.getByText("2009-02-13T23:31:30.000Z").first()).toBeVisible();
  }],
  ["number-base", async (page) => {
    await expect(field(page, "Hexadecimal")).toHaveValue("788");
    await expect(field(page, "Binary")).toHaveValue("111 1000 1000");
    await expect(field(page, "Octal")).toHaveValue("3 610");
    await expect(field(page, "Base 36")).toHaveValue((1928).toString(36));
  }],
  ["color", (page) => expect(field(page, "RGB")).toHaveValue("rgb(246 201 189)")],
  ["data-size", (page) => expect(fact(page, "Exact bytes")).toHaveText((1.5 * 1024 ** 3).toLocaleString("en-US"))],
  ["duration", (page) => expect(fact(page, "ISO 8601")).toHaveText("P2DT5H30M")],
  ["json", async (page) => {
    const text = await field(page, "Formatted").inputValue();
    expect(JSON.parse(text)).toEqual({ deck: "Drawer nine", cards: [{ no: 29, stock: "salmon", holes: [12, 1] }, { no: 80, stock: "manila", holes: [] }], sorted: true, weight: 1.1 });
    // Another parser would have written 1.1.
    expect(text).toContain('"weight": 1.10');
  }],
  ["query-to-json", async (page) => {
    expect(JSON.parse(await field(page, "JSON").inputValue())).toEqual({ deck: "drawer nine", hole: ["12", "1"], reader: { name: "Nora", shift: "night" }, sorted: "true" });
  }],
  ["string-escape", (page) => expect(field(page, "Escaped")).toHaveValue(JSON.stringify(`Nora said: "Don't fold it."\nC:\\decks\\nine\t29`))],
  ["text-inspector", (page) => expect(page.getByText("U+200B").first()).toBeVisible()],
  ["chmod", async (page) => {
    await expect(fact(page, "Symbolic")).toHaveText("rwxr-xr-x");
    await expect(page.locator("output")).toHaveText("chmod 755 punch.sh");
  }],
  ["cron", async (page) => {
    await expect(page.locator("output").first()).toContainText("15");
    const runs = page.locator("ol time[datetime]");
    await expect(runs).toHaveCount(10);
    const found = await runs.evaluateAll((all) => all.map((one) => one.getAttribute("datetime") ?? ""));
    // Every quarter of an hour from 9 to 17 on working days, looked for minute by minute.
    const wanted: string[] = [];
    for (let at = Date.parse(found[0]); wanted.length < 10; at += 60_000) {
      const day = new Date(at);
      if (day.getUTCMinutes() % 15 === 0 && day.getUTCHours() >= 9 && day.getUTCHours() <= 17 && day.getUTCDay() % 6 !== 0) wanted.push(day.toISOString());
    }
    expect(found).toEqual(wanted);
    expect(Date.parse(found[0]) - Date.now()).toBeLessThan(64 * 3_600_000);
  }],
];

for (const [slug, check] of samples) {
  test(`${slug} answers its sample, on a desktop and on a phone`, async ({ page }) => {
    const problems = watch(page);
    await open(page, `/tools/${slug}/`);
    await check(page);
    await page.setViewportSize(sizes.desktop);
    await settle(page);
    await shoot(page, `tool.${slug}.desktop`);
    await page.setViewportSize(sizes.phone);
    await settle(page);
    await shoot(page, `tool.${slug}.phone`, true);
    await page.setViewportSize(sizes.desktop);
    await page.emulateMedia({ colorScheme: "dark" });
    await settle(page);
    await shoot(page, `tool.${slug}.dark`);
    expect(problems).toEqual([]);
  });
}

test.describe("the slot on the front page", () => {
  test("knows what was pasted, and hands it over without writing it into the address", async ({ page }) => {
    await open(page, "/");
    await expect(page.getByRole("heading", { level: 2, name: "JWT decoder", exact: true })).toBeVisible();
    await button(page, "Your own").click();
    const slot = page.getByRole("textbox", { name: "Paste a text here" });
    for (const [text, card] of [
      ["1767225600", "Timestamps"],
      ["*/5 8-18 * * mon-fri", "Cron explainer"],
      ["192.168.4.0/24", "Subnet calculator"],
      ["%7B%22deck%22%3A9%7D", "URL encode"],
      ["d41d8cd98f00b204e9800998ecf8427e", "Hash generator"],
      ["0199d6c1-7e00-7029-8080-123456789abc", "UUID generator"],
      ["https://cards.example/drawer?sort=colour", "URL parser"],
      ['{"deck": 9, "cards": [29]}', "JSON formatter"],
      ["#b3261e", "Colour converter"],
      ["rwxr-x---", "chmod"],
      // As a terminal, a style sheet and a program write it
      ["*/5 * * * * /usr/bin/backup.sh --full", "Cron explainer"],
      ["-rwxr-xr-x 1 nora staff 1024 Nov 14 22:13 deck.txt", "chmod"],
      ["--accent: #b3261e;", "Colour converter"],
      ['"createdAt": "2023-11-14T22:13:20.123Z",', "Timestamps"],
      ['"expires_in": 3600,', "Duration"],
      ["curl 'https://cards.example/api' -H 'accept: */*'", "URL parser"],
      ["{ deck: 9, stock: 'salmon' }", "JSON formatter"],
    ]) {
      await slot.fill(text);
      await expect(page.getByRole("article").first().getByRole("heading"), text).toHaveText(card);
    }
    await slot.fill("rwxr-x---");
    await page.getByRole("article").first().getByRole("button", { name: /^Open/ }).click();
    await expect(page).toHaveURL(/\/tools\/chmod\/$/);
    await expect(page.locator("output")).toHaveText("chmod 750 punch.sh");
    await page.goBack();
    await expect(page.getByRole("textbox", { name: "Paste a text here" })).toHaveValue("rwxr-x---");
  });

  test("a line with a mistake in it gets the card of its tool, with the mistake on it", async ({ page }) => {
    await open(page, "/");
    const slot = page.getByRole("textbox", { name: "Paste a text here" });
    for (const [text, card, mistake] of [
      ["60 * * * *", "Cron explainer", "Minute must be between 0 and 59, but got 60."],
      ["192.168.4.0/33", "Subnet calculator", "The number after the slash goes up to 32 here."],
      ["2024-02-30", "Timestamps", "2024-02-30 is not a day that exists."],
      ['{"deck": 9,}', "JSON formatter", "There is a comma, but no value after it."],
    ]) {
      await slot.fill(text);
      await expect(page.getByRole("article").first().getByRole("heading"), text).toHaveText(card);
      await expect(page.getByRole("article").first(), text).toContainText(mistake);
    }
    await slot.fill("60 * * * *");
    await page.getByRole("article").first().getByRole("button", { name: /^Open/ }).click();
    await expect(page).toHaveURL(/\/tools\/cron\/$/);
    await expect(page.getByText("Minute must be between 0 and 59, but got 60.").first()).toBeVisible();
  });

  test("a date that can be read in two ways says so on the card and in the tool", async ({ page }) => {
    await open(page, "/");
    await page.getByRole("textbox", { name: "Paste a text here" }).fill("12/11/2023");
    const card = page.getByRole("article").first();
    await expect(card.getByRole("heading")).toHaveText("Timestamps");
    const doubt = "Read with the month first. With the day first it would be 2023-11-12.";
    await expect(card).toContainText(doubt);
    await card.getByRole("button", { name: /^Open/ }).click();
    await expect(page).toHaveURL(/\/tools\/timestamp\/$/);
    await expect(page.getByText(doubt)).toBeVisible();
    await field(page, "Timestamp or date").fill("2023-11-12");
    await expect(page.getByText("With the day first", { exact: false })).toHaveCount(0);
  });

  test("works with the keyboard alone, from the text to the copied answer", async ({ page }) => {
    await open(page, "/");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to the content" })).toBeFocused();
    await page.getByRole("textbox", { name: "Paste a text here" }).focus();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("RG8gbm90IGZvbGQ=");
    await expect(page.getByRole("article").first().getByRole("heading")).toHaveText("Base64");
    await page.keyboard.press("Control+Enter");
    await expect(page).toHaveURL(/\/tools\/base64\/$/);
    await expect(field(page, "Decoded")).toHaveValue("Do not fold");
    await field(page, "Decoded").focus();
    for (let step = 0; step < 12; step += 1) {
      await page.keyboard.press("Shift+Tab");
      if (await button(page, "Copy").evaluate((element) => element === document.activeElement)) break;
    }
    await expect(button(page, "Copy")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect.poll(() => copied(page)).toBe("Do not fold");
  });
});

test("whoever is faster than the page never takes an older result", async ({ page }) => {
  const long = "Do not fold, spindle or mutilate. ".repeat(20_000);
  await open(page, "/tools/base64/");
  await typeAndPress(field(page, "Text"), long, "Copy");
  await expect.poll(() => copied(page)).toBe(Buffer.from(long).toString("base64"));
  // Turned round, the new result is the text and not the one before it.
  await typeAndPress(field(page, "Text"), `!${long}`, "Reverse");
  await expect(field(page, "Decoded")).toHaveValue(`!${long}`.slice(0, 200_000));
  await open(page, "/");
  await typeAndPress(field(page, "Paste a text here"), `{"id":29,"note":"${long}"}`, null);
  await expect(page).toHaveURL(/\/tools\/json\/$/);
  await expect(field(page, "JSON")).toHaveValue(`{"id":29,"note":"${long}"}`);
});

test.describe("a bench", () => {
  test("is edited, undone, redone, cleared and brought back", async ({ page }) => {
    await open(page, "/tools/base64/");
    const text = field(page, "Text");
    await text.click();
    await page.keyboard.type("Kärtchen 👋🏽 \u0000?");
    const wanted = Buffer.from(await text.inputValue()).toString("base64");
    await expect(field(page, "Base64")).toHaveValue(wanted);
    await button(page, "Undo").click();
    await expect(text).toHaveValue(deckText);
    await button(page, "Redo").click();
    await expect(field(page, "Base64")).toHaveValue(wanted);
    await page.keyboard.press("Control+z");
    await expect(text).toHaveValue(deckText);
    await button(page, "Clear").click();
    await expect(text).toHaveValue("");
    await page.locator("[data-toast], .k-toasts").getByRole("button", { name: "Undo" }).first().click();
    await expect(text).toHaveValue(deckText);
  });

  test("a path is written into an address letter by letter", async ({ page }) => {
    await open(page, "/tools/url-parser/");
    await field(page, "Path").click();
    await page.keyboard.press("Control+a");
    await page.keyboard.type("/drawer 9/größe?");
    await expect(field(page, "Path")).toHaveValue("/drawer 9/größe?");
    const wanted = new URL("https://cards.example:8443/");
    wanted.pathname = "/drawer 9/größe?";
    await expect(field(page, "Address")).toHaveValue(new RegExp(`^${wanted.href.replace(/[.?]/g, "\\$&")}\\?`));
  });

  test("copies and saves every byte", async ({ page }) => {
    await open(page, "/tools/base64/");
    const bytes = Buffer.from(Array.from({ length: 1000 }, (_, index) => (index * 37) % 256));
    await choose(page, "holes.bin", bytes, "application/octet-stream");
    await expect(field(page, "Base64")).toHaveValue(bytes.toString("base64"));
    await button(page, "Copy").click();
    await expect.poll(() => copied(page)).toBe(bytes.toString("base64"));
    const text = await saved(page, () => button(page, "Save").click());
    expect(text.text).toBe(bytes.toString("base64"));
    await button(page, "Close the file").click();
    await pick(page, "Decode");
    // Without padding, in the alphabet for addresses, and broken into lines.
    await field(page, "Base64").fill(bytes.toString("base64url").replace(/(.{40})/g, "$1\n"));
    const file = await saved(page, () => button(page, "Save").click());
    expect(file.bytes.equals(bytes)).toBe(true);
  });

  test("packs and unpacks what Node packs and unpacks", async ({ page }) => {
    await open(page, "/tools/compress/");
    const text = "Größe 洞 👋\r\n".repeat(400);
    await field(page, "Text").fill(text);
    const gz = await saved(page, () => button(page, "Save").click());
    // A text field knows only one kind of line end.
    expect(gunzipSync(gz.bytes).toString()).toBe(text.replaceAll("\r\n", "\n"));
    expect(gz.name).toBe("text.txt.gz");
    await pick(page, "Decompress");
    await choose(page, "deck.csv.gz", gzipSync(Buffer.from(text)), "application/gzip");
    const back = await saved(page, () => button(page, "Save").click());
    expect(back.name).toBe("deck.csv");
    expect(back.text).toBe(text);
    await button(page, "Close the file").click();
    await field(page, "Compressed data").fill(deflateRawSync(Buffer.from(deckText)).toString("base64"));
    await expect(field(page, "Unpacked")).toHaveValue(deckText);
  });

  test("hashes files byte by byte, small ones and large ones", async ({ page }) => {
    test.setTimeout(120_000);
    await open(page, "/tools/hash/");
    const windows = Buffer.from("Deck nine\r\nDo not fold\r\n");
    await choose(page, "windows.txt", windows);
    await expect(page.locator("output")).toHaveText(sha("sha256", windows));
    await expect(fact(page, "MD5")).toHaveText(sha("md5", windows));
    await button(page, "Close the file").click();
    // Larger than what is read in one go.
    const large = Buffer.alloc(33_000_001, "punched card ");
    await choose(page, "large.bin", large, "application/octet-stream");
    await expect(page.locator("output")).toHaveText(sha("sha256", large), { timeout: 90_000 });
    for (const [name, node] of [["SHA-512", "sha512"], ["SHA-1", "sha1"], ["MD5", "md5"]]) await expect(fact(page, name)).toHaveText(sha(node, large));
    await field(page, "Compare with a hash you were given").fill(sha("sha1", large).toUpperCase());
    await expect(page.getByText("The expected hash matches the SHA-1 result.", { exact: false })).toBeVisible();
    await button(page, "Close the file").click();
    await tick(page, "With a secret key (HMAC)");
    await field(page, "Text").fill(deckText);
    await field(page, "Secret key").fill("drawer nine");
    await expect(page.locator("output")).toHaveText(createHmac("sha256", "drawer nine").update(deckText).digest("hex"));
  });

  test("reads tokens signed by Node, and says when one was changed", async ({ page }) => {
    await open(page, "/tools/jwt/");
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const body = `${part({ alg: "HS512", typ: "JWT", kid: "dräwer/9" })}.${part({ sub: "洞-29", exp: 1_600_000_000, admin: false })}`;
    const signature = createHmac("sha512", "spindle").update(body).digest("base64url");
    await field(page, "Token").fill(`Bearer ${body}.${signature}`);
    await field(page, "The shared secret").fill("spindle");
    await expect(page.getByText("The signature fits", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("洞-29").first()).toBeVisible();
    await field(page, "The shared secret").fill("spindel");
    await expect(page.getByText("The signature fits", { exact: false })).toHaveCount(0);
  });

  test("shows a time in the zone of the visitor", async ({ browser }) => {
    const context = await browser.newContext({ timezoneId: "America/New_York", locale: "en-US" });
    const page = await context.newPage();
    await open(page, "/tools/timestamp/");
    // One second before and at the moment the clocks go back in 2026: 2:00 becomes 1:00.
    await field(page, "Timestamp or date").fill("1793512799");
    await expect(page.getByText("01:59:59", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("-04:00", { exact: false }).first()).toBeVisible();
    await field(page, "Timestamp or date").fill("1793512800");
    await expect(page.getByText("01:00:00", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("-05:00", { exact: false }).first()).toBeVisible();
    // The hour that is left out in spring, and the one that comes twice in autumn.
    await field(page, "Timestamp or date").fill("2026-03-08 02:30");
    await expect(page.getByText("The clocks were put forward that day", { exact: false })).toBeVisible();
    await field(page, "Timestamp or date").fill("Nov 1, 2026, 1:30 AM");
    await expect(page.getByText("The clocks were put back that day", { exact: false })).toBeVisible();
    await expect(page.getByText("2026-11-01T01:30:00.000-04:00").first()).toBeVisible();
    // A day without a time begins at midnight over there, however it is written.
    for (const day of ["2023-11-14", "11/14/2023", "14 Nov 2023"]) {
      await field(page, "Timestamp or date").fill(day);
      await expect(page.getByText("2023-11-14T00:00:00.000-05:00").first(), day).toBeVisible();
      await expect(page.getByText("read as the time of this device, America/New York", { exact: false }), day).toBeVisible();
    }
    await tick(page, "Read dates without a zone as UTC");
    await expect(page.getByText("2023-11-14T00:00:00.000Z").first()).toBeVisible();
    await expect(page.getByText("read as UTC, as the switch above says", { exact: false })).toBeVisible();
    await context.close();
  });

  test("reads a public key the way Node does", async ({ page }) => {
    await open(page, "/tools/certificate/");
    const pem = await field(page, "Certificate or key").inputValue();
    const key = createPublicKey(new X509Certificate(pem).publicKey.export({ type: "spki", format: "pem" }));
    await field(page, "Certificate or key").fill(key.export({ type: "spki", format: "pem" }).toString());
    const { modulusLength, namedCurve } = key.asymmetricKeyDetails ?? {};
    await expect(page.getByText(String(modulusLength ?? (namedCurve === "prime256v1" ? "P-256" : namedCurve)), { exact: false }).first()).toBeVisible();
  });

  test("shows the beginning of very long things, and works with all of them", async ({ page }) => {
    test.slow();
    await open(page, "/tools/url-parser/");
    const query = Array.from({ length: 1200 }, (_, index) => `card${index}=${index}`).join("&");
    await field(page, "Address").fill(`https://cards.example/?${query}`);
    await expect(page.getByText("the first 200 of 1,200")).toBeVisible();
    await field(page, "Value of card29").fill("thirty");
    await expect(field(page, "Address")).toHaveValue(`https://cards.example/?${query.replace("card29=29", "card29=thirty")}`);
    await open(page, "/tools/http-headers/");
    await field(page, "Headers").fill(Array.from({ length: 1100 }, (_, index) => `X-Card-${index}: ${index}`).join("\n"));
    await expect(page.getByText("the first 200 of 1,100")).toBeVisible();
    // A bundle, as systems carry one: an overview first, and the rest of each certificate on request.
    await open(page, "/tools/certificate/");
    const pem = await field(page, "Certificate or key").inputValue();
    await field(page, "Certificate or key").fill(`${pem}\n`.repeat(4));
    const folded = page.getByText("Names, dates, key and fingerprints", { exact: true });
    await expect(folded).toHaveCount(8);
    await expect(page.getByText("SHA-256 fingerprint", { exact: true })).toHaveCount(0);
    await folded.first().click();
    await expect(page.getByText("SHA-256 fingerprint", { exact: true })).toHaveCount(1);
  });

  test("makes sorted UUIDs of version 7", async ({ page }) => {
    await open(page, "/tools/uuid/");
    await pick(page, "UUID v7");
    await field(page, "How many").fill("1000");
    await expect.poll(async () => (await field(page, "New IDs").inputValue()).split("\n").length).toBe(1000);
    const ids = (await field(page, "New IDs").inputValue()).split("\n");
    expect(new Set(ids).size).toBe(1000);
    expect([...ids].sort()).toEqual(ids);
    expect(ids.every((id) => /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id))).toBe(true);
    const made = Number.parseInt(ids[0].replaceAll("-", "").slice(0, 12), 16);
    expect(Math.abs(made - Date.now())).toBeLessThan(60_000);
  });
});

test.describe("what is kept", () => {
  test("nothing, until somebody asks for it", async ({ page }) => {
    await open(page, "/tools/base64/");
    await field(page, "Text").fill("my private note 4711");
    // Another tool and back: still there, as long as the page is open.
    await page.getByRole("navigation", { name: "Tools" }).getByRole("link", { name: "JSON formatter", exact: true }).click();
    await expect(page).toHaveURL(/\/tools\/json\/$/);
    await page.goBack();
    await expect(field(page, "Text")).toHaveValue("my private note 4711");
    await page.waitForTimeout(1200);
    expect(await everythingStored(page)).not.toContain("4711");
    await page.reload();
    await expect(field(page, "Text")).toHaveValue(deckText);
  });

  test("the last text of a tool once it is switched on, and never a token", async ({ page }) => {
    await open(page, "/tools/base64/");
    await keepOn(page);
    await field(page, "Text").fill("my own note 0815");
    await keptNow(page);
    await page.reload();
    await expect(field(page, "Text")).toHaveValue("my own note 0815");
    await expect(field(page, "Base64")).toHaveValue(Buffer.from("my own note 0815").toString("base64"));
    const token = `${Buffer.from('{"alg":"HS256"}').toString("base64url")}.${Buffer.from('{"sub":"secret-clerk"}').toString("base64url")}.${"q".repeat(43)}`;
    await field(page, "Text").fill(token);
    await expect(page.getByText("This looks like a token or a key, so it is not kept.")).toBeVisible();
    await open(page, "/tools/jwt/");
    await field(page, "Token").fill(token);
    await field(page, "The shared secret").fill("hunter2-hunter2");
    await page.waitForTimeout(1500);
    const stored = await everythingStored(page);
    expect(stored).toContain("0815");
    expect(stored).not.toContain(token.slice(0, 30));
    expect(stored).not.toContain("hunter2");
    // Off again: what was kept goes.
    await tick(page, "Keep my work");
    await expect.poll(() => everythingStored(page)).not.toContain("0815");
    await page.goto("/tools/base64/");
    await expect(field(page, "Text")).toHaveValue(deckText);
  });

  test("is listed on the page about privacy, and removed there", async ({ page }) => {
    await open(page, "/tools/duration/");
    await keepOn(page);
    await field(page, "Duration").fill("90 minutes");
    await keptNow(page);
    await page.goto("/privacy/");
    await expect(page.getByText("A text for the tool Duration")).toBeVisible();
    await shoot(page, "privacy.kept");
    await button(page, "Clear saved work").click();
    await page.getByRole("dialog").getByRole("button", { name: "Clear saved work" }).click();
    await expect(page.getByText("Nothing.", { exact: true })).toBeVisible();
    await page.goto("/tools/duration/");
    await expect(field(page, "Duration")).toHaveValue("2d 5h 30m");
  });
});

test.describe("chains", () => {
  test("a result goes on from tool to tool, and the steps are kept and run again", async ({ page }) => {
    const data = { deck: "Drawer nine", cards: [29, 80] };
    await open(page, "/tools/url-encode/");
    await pick(page, "Decode");
    await field(page, "Encoded").fill(encodeURIComponent(Buffer.from(JSON.stringify(data)).toString("base64")));
    await button(page, "Pass on").click();
    await page.getByRole("button", { name: /^Base64/ }).first().click();
    await expect(page).toHaveURL(/\/tools\/base64\/$/);
    await expect(field(page, "Decoded")).toHaveValue(JSON.stringify(data));
    await button(page, "Pass on").click();
    await page.getByRole("button", { name: /^JSON/ }).first().click();
    await expect(field(page, "Formatted")).toHaveValue(JSON.stringify(data, null, 2));
    await shoot(page, "chain.trail");
    // Some people press everything twice.
    await button(page, "Keep this chain").dblclick();
    await field(page.getByRole("dialog"), "Name").fill("Unpack a deck");
    await button(page.getByRole("dialog"), "Keep").click();
    await page.getByRole("button", { name: "Open it" }).click();
    await expect(page).toHaveURL(/\/chains\/$/);
    await expect(field(page, "Result")).toHaveValue(JSON.stringify(data, null, 2));
    // Another text, tomorrow.
    await page.reload();
    await page.getByRole("button", { name: "Unpack a deck" }).click();
    const other = { deck: "Größe 洞", cards: [] };
    await field(page, "Text to start with").fill(encodeURIComponent(Buffer.from(JSON.stringify(other)).toString("base64")));
    await expect(field(page, "Result")).toHaveValue(JSON.stringify(other, null, 2));
    await button(page, "Copy").click();
    await expect.poll(() => copied(page)).toBe(JSON.stringify(other, null, 2));
    await shoot(page, "chain.kept", true);
    await button(page, "Delete this chain").click();
    await expect(page.getByRole("button", { name: "Unpack a deck" })).toHaveCount(0);
    await button(page, "Undo").last().click();
    await expect(page.getByRole("button", { name: "Unpack a deck" })).toHaveCount(1);
  });

  test("the tools that fit a result come first, on a sheet that stays inside a phone", async ({ page }) => {
    await page.setViewportSize(sizes.phone);
    await open(page, "/tools/url-encode/");
    await pick(page, "Decode");
    await field(page, "Encoded").fill(encodeURIComponent(Buffer.from("Do not fold, spindle or mutilate. Drawer 9.").toString("base64")));
    await button(page, "Pass on").click();
    const sheet = page.locator("header [popover]:popover-open");
    await expect(sheet.getByText("Fits this result")).toBeVisible();
    await expect(sheet.getByRole("button").first()).toContainText("Base64");
    expect(await sheet.evaluate((one) => one.scrollWidth - one.clientWidth)).toBeLessThanOrEqual(0);
    const box = await sheet.boundingBox();
    expect(box?.x).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(sizes.phone.width);
    await shoot(page, "chain.sheet.phone");
  });

  test("the ready ones give what Node gives, and say where they stop", async ({ page }) => {
    await open(page, "/chains/");
    await page.getByRole("button", { name: "Put JSON into an address, packed small" }).click();
    const input = await field(page, "Text to start with").inputValue();
    await expect(field(page, "Result")).not.toHaveValue("");
    const packed = Buffer.from(decodeURIComponent(await field(page, "Result").inputValue()), "base64");
    expect(inflateRawSync(packed).toString()).toBe(JSON.stringify(JSON.parse(input)));
    await page.getByRole("button", { name: "Clean a text, then hash it" }).click();
    await expect(field(page, "Result")).toHaveValue(sha("sha256", "Do not fold,\nspindle or mutilate.\n"));
    await page.getByRole("button", { name: "Unpack a value from an address" }).click();
    await field(page, "Text to start with").fill("no Base64 at all!");
    await expect(page.getByText("Step 2 stops here: \"!\" at position 17 is not a Base64 character.")).toBeVisible();
    await shoot(page, "chain.stopped");
    await button(page, "Remove “Base64”").click();
    await button(page, "Remove “JSON formatter”").click();
    await expect(field(page, "Result")).toHaveValue("no Base64 at all!");
  });
});

test("code stays in letters of one width, also where the words need a typeface of their own", async ({ page }) => {
  test.slow();
  const found: string[] = [];
  const read = ["/", "/chains/", ...["base64", "url-parser", "number-base", "color", "hash", "json", "http-headers", "certificate"].map((slug) => `/tools/${slug}/`)];
  for (const lang of ["ar", "ur", "hi", "bn"]) {
    for (const path of read) {
      await page.goto(`${path}?lang=${lang}`);
      await page.waitForFunction((wanted) => document.documentElement.lang === wanted && document.documentElement.dataset.loadout === "ready", lang);
      const others = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("main :is(textarea, input[type=text], .print)")]
          .filter((one) => one.offsetWidth > 1 && !/sometype/i.test(getComputedStyle(one).fontFamily.split(",")[0]))
          .map((one) => one.getAttribute("aria-label") ?? one.id ?? one.className),
      );
      if (others.length) found.push(`${lang} ${path}: ${others.join(", ")}`);
    }
  }
  expect(found).toEqual([]);
});

test("the menu of a phone is there with the first press, and closes behind the visitor", async ({ page }) => {
  await page.setViewportSize(sizes.phone);
  await open(page, "/");
  const menu = page.getByRole("button", { name: "Menu", exact: true });
  const sheet = page.locator("header [popover]:popover-open");
  // Asked in the moment of the press, and not a little later.
  const rows = await menu.evaluate((button) => {
    (button as HTMLElement).click();
    return [...document.querySelectorAll<HTMLElement>("header [popover]:popover-open a")].map((row) => row.innerText.trim());
  });
  expect(rows).toEqual(["All tools", "Chains", "FAQ", "Privacy", "Classic design"]);
  await sheet.getByRole("link", { name: "Chains" }).click();
  await expect(page).toHaveURL(/\/chains\/$/);
  await expect(sheet).toHaveCount(0);
  await menu.click();
  await expect(sheet.getByRole("link", { name: "All tools" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(menu).toBeFocused();
});

test("the samples fit beside each other, and where they do not, a press brings the next ones", async ({ page }) => {
  await open(page, "/");
  const strip = page.getByRole("group", { name: "Samples" });
  for (const width of [1440, 1280, 1240, 1100, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await strip.evaluate((one) => one.scrollWidth - one.clientWidth), `${width} px`).toBeLessThanOrEqual(0);
  }
  await page.setViewportSize({ width: 768, height: 1000 });
  const last = button(strip, "Certificate");
  await expect(last).not.toBeInViewport({ ratio: 0.5 });
  await button(strip, "Network").click();
  await expect(last).toBeInViewport({ ratio: 0.95 });
  // The ready-made chains share the width in the same way.
  await open(page, "/chains/");
  for (const width of [1240, 1100, 1024, 900]) {
    await page.setViewportSize({ width, height: 800 });
    for (const one of await page.getByRole("navigation", { name: "Chains" }).getByRole("button").all()) await expect(one, `${width} px`).toBeInViewport({ ratio: 1 });
  }
});

test("every card in the drawer shows its whole name and its whole text, however narrow the wallet is", async ({ page }) => {
  test.slow();
  const found: string[] = [];
  for (const lang of ["en", "fr", "es", "pl", "ru", "vi", "ur", "bn"]) {
    await page.goto(`/?lang=${lang}`);
    await page.waitForFunction((wanted) => document.documentElement.lang === wanted && document.documentElement.dataset.loadout === "ready", lang);
    await calm(page);
    for (const width of [320, 360, 390, 701, 768, 820, 1024, 1101, 1280, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const cut = await page.evaluate(() => {
        const range = document.createRange();
        const lower = (one: Element) => {
          range.selectNodeContents(one);
          return range.getBoundingClientRect().bottom;
        };
        return [...document.querySelectorAll('section[aria-labelledby^="family-"] > ul > li')].flatMap((place) => {
          const [name, text, card] = [place.querySelector("a > b"), place.querySelector("a > span"), place.firstElementChild];
          if (!name || !text || !card) return ["a card without a name"];
          const { top, bottom } = card.getBoundingClientRect();
          // The room of a line is 3 px lower than its letters.
          const strip = top + parseFloat(getComputedStyle(name).minHeight) + 3;
          const back = card.lastElementChild;
          return [
            lower(name) > strip ? `the name ${name.textContent}` : "",
            !place.nextElementSibling && lower(text) > bottom - 4 ? `the text of ${name.textContent}` : "",
            back && back.scrollHeight > back.clientHeight + 1 ? `the back of ${name.textContent}` : "",
          ].filter(Boolean);
        });
      });
      found.push(...cut.map((one) => `${lang} ${width}: ${one}`));
    }
  }
  expect(found).toEqual([]);
});

test("a card turns over in its wallet, one at a time, and the wallet keeps its height", async ({ page }) => {
  await open(page, "/");
  const wallet = page.locator('section[aria-labelledby="family-web"] > ul');
  const height = async () => (await wallet.boundingBox())?.height ?? 0;
  const turn = (name: string) => button(wallet, `Turn over the card “${name}”`);
  const usable = () => wallet.evaluate((list) => [...list.querySelectorAll("a")].filter((link) => !link.closest("[inert]")).map((link) => link.querySelector("b")?.textContent ?? link.textContent));
  const before = await height();
  for (const [name, other] of [["JWT decoder", "Subnet calculator"], ["Subnet calculator", "JWT decoder"]]) {
    await turn(name).click();
    await expect(turn(name)).toHaveAttribute("aria-expanded", "true");
    await expect(turn(other)).toHaveAttribute("aria-expanded", "false");
    // The link on its back can be used now, and the one on its face cannot.
    expect(await usable()).toContain(`Open ${name}`);
    expect(await usable()).not.toContain(name);
    expect(await usable()).toContain(other);
    await settle(page);
    expect(Math.abs((await height()) - before)).toBeLessThan(1.5);
  }
  await turn("Subnet calculator").click();
  await wallet.locator("a > b", { hasText: "Subnet calculator" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("IPv4 and IPv6 subnet calculator");
});

test("no word of an answer is torn on a phone, in the languages with the longest words", async ({ page }) => {
  test.slow();
  const found: string[] = [];
  await page.setViewportSize({ width: 360, height: 800 });
  for (const lang of ["de", "fr", "pl", "ru"]) {
    for (const [slug] of samples) {
      await page.goto(`/tools/${slug}/?lang=${lang}`);
      await page.waitForFunction((wanted) => document.documentElement.lang === wanted && document.documentElement.dataset.loadout === "ready", lang);
      await calm(page);
      const words = await page.evaluate(() => {
        const range = document.createRange();
        const walk = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
        const split: string[] = [];
        for (let text = walk.nextNode() as Text | null; text; text = walk.nextNode() as Text | null) {
          const holder = text.parentElement;
          // Names of files and other data may break anywhere.
          if (!holder?.closest("td, th, dt, dd, p, small") || holder.closest(".print, [data-user-content], [translate=no]") || !holder.checkVisibility()) continue;
          for (const { 0: word, index } of text.data.matchAll(/\p{L}{3,}/gu)) {
            range.setStart(text, index);
            range.setEnd(text, index + word.length);
            const lines = new Set([...range.getClientRects()].filter(({ width }) => width > 0).map(({ top }) => Math.round(top)));
            if (lines.size > 1 && getComputedStyle(holder).hyphens !== "auto") split.push(word);
          }
        }
        return split;
      });
      found.push(...words.map((word) => `${lang} ${slug}: ${word}`));
    }
  }
  expect(found).toEqual([]);
});

test("the header has one line, a search and the names of the pages in every language", async ({ page }) => {
  test.slow();
  const found: string[] = [];
  for (const lang of "ar bn de en es fr hi id it ja ko nl pl pt ru tr uk ur vi zh".split(" ")) {
    await page.goto(`/faq/?lang=${lang}`);
    await page.waitForFunction((wanted) => document.documentElement.lang === wanted && document.documentElement.dataset.loadout === "ready", lang);
    await calm(page);
    for (const width of [1440, 1280, 1240, 1100, 1024, 941, 900, 768, 560]) {
      await page.setViewportSize({ width, height: 800 });
      const { high, wide, folded, lost } = await page.evaluate(() => {
        const seen = (one: Element) => one.getClientRects().length > 0;
        const range = document.createRange();
        const links = [...document.querySelectorAll("header > nav a")].filter(seen);
        const lines = (link: Element) => {
          range.selectNodeContents(link);
          return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
        };
        const menu = [...document.querySelectorAll("header button[popovertarget]")].some((one) => seen(one) && document.getElementById(one.getAttribute("popovertarget") ?? "")?.querySelector('a[href="/faq/"]'));
        return {
          high: document.querySelector("header")?.offsetHeight ?? 0,
          wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          folded: links.filter((link) => lines(link) > 1).map(({ textContent }) => `${textContent} on two lines`),
          lost: [links.length > 0 || menu ? "" : "no way to the pages", [...document.querySelectorAll(".k-palette-button")].some(seen) ? "" : "no search"].filter(Boolean),
        };
      });
      if (high > 72 || wide > 0) found.push(`${lang} ${width}: ${high} px high, ${wide} px too wide`);
      if (folded.length || lost.length) found.push(`${lang} ${width}: ${[...folded, ...lost].join(", ")}`);
      const broken = await torn(page);
      if (broken.length) found.push(`${lang} ${width}: ${broken.join(", ")}`);
    }
  }
  expect(found).toEqual([]);
});
