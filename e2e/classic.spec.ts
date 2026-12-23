// What people have typed in the classic design, and what the new one does with it. The classic design keeps texts
// only for those who have switched "Remember input" on, and never a key or a token. Runs with both designs behind
// the real web server, with real clicks and typing.
import { expect, type Page, test } from "@playwright/test";
import { button, listen, open, press, shows, stored } from "./both/steps";

const note = "Kärtchen 29:\nnot folded, not spindled. 👋🏽";
/** Both designs call it the same. */
const text = (page: Page) => page.getByRole("textbox", { name: "Text", exact: true });
const remember = (page: Page) => page.getByRole("switch", { name: "Remember input" });
const keep = (page: Page) => page.getByRole("checkbox", { name: "Keep my work" });
const offer = (page: Page) => page.getByRole("button", { name: "Open that version" });
const isKept = (page: Page) => expect(page.getByText("Kept in this browser, and nowhere else.")).toBeVisible();
const sample = "Do not fold, spindle or mutilate.";
/** What the classic design has written, name by name and letter by letter. */
const classicSaves = async (page: Page) => Object.fromEntries(Object.entries(await stored(page)).filter(([name]) => name.startsWith("local bytekit:")));
/** All that this browser holds for the address, in one text. What `stored` leaves out is looked at as well: the new design keeps its texts in the database of the kit. */
const everything = (page: Page) =>
  page.evaluate(async () => {
    const all: unknown[] = [{ ...localStorage }, { ...sessionStorage }];
    const wait = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    for (const { name = "" } of await indexedDB.databases()) {
      const base = await wait(indexedDB.open(name));
      for (const table of base.objectStoreNames) all.push(await wait(base.transaction(table).objectStore(table).getAll()));
      base.close();
    }
    return JSON.stringify(all);
  });
/** What is typed is written a moment later. */
const holds = (page: Page, words: string) => expect.poll(() => everything(page)).toContain(words);

/** Types into a tool of the classic design and waits until it has stored it. */
async function write(page: Page, words: string): Promise<void> {
  await text(page).fill(words);
  await expect.poll(async () => JSON.parse((await classicSaves(page))["local bytekit:input:base64"] ?? "{}").input).toBe(words);
}

test("what the classic design remembers is there in the new one, and stays as it was over there", async ({ page }) => {
  const faults = listen(page);
  await open(page, "/tools/base64/", "classic");
  await remember(page).click();
  await write(page, note);
  const before = await classicSaves(page);

  await open(page, "/tools/base64/", "new");
  await expect(text(page)).toHaveValue(note);
  await expect(page.getByRole("textbox", { name: "Base64", exact: true })).toHaveValue(Buffer.from(note).toString("base64"));
  await expect(keep(page)).toBeChecked();
  // Worked on, it is kept here as well. Over there nothing has changed, letter by letter.
  await text(page).fill(`${note} Really.`);
  await isKept(page);
  expect(await classicSaves(page)).toEqual(before);
  await page.reload();
  await expect(text(page)).toHaveValue(`${note} Really.`);
  await expect(offer(page)).toHaveCount(0);

  await open(page, "/tools/base64/", "classic");
  await expect(text(page)).toHaveValue(note);
  await write(page, "Card 30");
  // Changed over there, it is offered here once, and one step of undo leads back.
  await open(page, "/tools/base64/", "new");
  await expect(text(page)).toHaveValue(`${note} Really.`);
  await offer(page).click();
  await expect(text(page)).toHaveValue("Card 30");
  await page.getByRole("button", { name: "Undo", exact: true }).first().click();
  await expect(text(page)).toHaveValue(`${note} Really.`);
  await isKept(page);
  await page.reload();
  await expect(text(page)).toHaveValue(`${note} Really.`);
  await page.waitForTimeout(1000);
  await expect(offer(page)).toHaveCount(0);
  expect(faults).toEqual([]);
});

test("what people did not want kept is kept in neither design, and does not turn up again", async ({ page }) => {
  const faults = listen(page);
  await open(page, "/tools/base64/", "classic");
  await text(page).fill(note);
  await page.waitForTimeout(800);
  expect(await classicSaves(page)).toEqual({});
  await open(page, "/tools/base64/", "new");
  await expect(text(page)).toHaveValue(sample);
  await expect(keep(page)).not.toBeChecked();
  await text(page).fill("private 4711");
  await page.waitForTimeout(1300);
  expect(await everything(page)).not.toContain("4711");

  // Switched on over there, both designs keep something. Switched off again, both forget it.
  await open(page, "/tools/base64/", "classic");
  await remember(page).click();
  await write(page, note);
  await open(page, "/tools/base64/", "new");
  await expect(text(page)).toHaveValue(note);
  await text(page).fill("Here as well, 0815");
  await isKept(page);
  await holds(page, "0815");
  await open(page, "/tools/base64/", "classic");
  await remember(page).click();
  await expect.poll(() => classicSaves(page)).toEqual({});
  await open(page, "/tools/base64/", "new");
  await expect(keep(page)).not.toBeChecked();
  await expect(text(page)).toHaveValue(sample);
  await expect.poll(() => everything(page)).not.toContain("0815");

  // A decision made here counts as well, until the other one is touched again.
  await keep(page).click();
  await text(page).fill("Card 31");
  await isKept(page);
  await page.reload();
  await expect(text(page)).toHaveValue("Card 31");
  expect(await classicSaves(page)).toEqual({});
  expect(faults).toEqual([]);
});

test("keys and tokens are stored by neither design", async ({ page }) => {
  const faults = listen(page);
  await open(page, "/tools/hash/", "classic");
  await remember(page).click();
  await text(page).fill("Deck nine");
  await page.getByRole("switch", { name: "HMAC (keyed hash)" }).click();
  await page.getByRole("textbox", { name: "Secret key" }).fill("hunter2-hunter2");
  await expect.poll(async () => (await classicSaves(page))["local bytekit:input:hash"]).toContain("Deck nine");
  await open(page, "/tools/hash/", "new");
  await expect(text(page)).toHaveValue("Deck nine");
  const key = page.getByRole("textbox", { name: "Secret key" });
  await expect(key).toHaveValue("");
  await key.fill("hunter3-hunter3");
  await text(page).fill("Deck ten");
  await isKept(page);
  await holds(page, "Deck ten");
  expect(await everything(page)).not.toMatch(/hunter[23]/);
  expect(faults).toEqual([]);
});

test("“Clear saved work” empties both designs, says so, and can be taken back", async ({ page }) => {
  const faults = listen(page);
  await open(page, "/tools/base64/", "classic");
  await remember(page).click();
  await write(page, note);
  await open(page, "/tools/base64/", "new");
  await text(page).fill("Card 32");
  await isKept(page);
  await holds(page, "Card 32");
  const before = await classicSaves(page);
  await open(page, "/privacy/", "new");
  await expect(page.getByText("in the classic design", { exact: false }).first()).toBeVisible();
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Clear saved work" }).click();
  await expect.poll(async () => Object.keys(await classicSaves(page)).filter((name) => name.includes(":input:"))).toEqual([]);
  await expect.poll(() => everything(page)).not.toContain("Card 32");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect.poll(() => classicSaves(page)).toEqual(before);
  await holds(page, "Card 32");
  expect(faults).toEqual([]);
});

for (const here of ["classic", "new"] as const) {
  test(`a text that is kept nowhere is still there after a look at the other design, from the ${here} one`, async ({ page, context }) => {
    await open(page, "/tools/base64/", here);
    await text(page).fill("Only here, 1234");
    const tab = context.waitForEvent("page");
    await button(page, here).filter({ visible: true }).first().click();
    const beside = await tab;
    await shows(beside, here === "new" ? "classic" : "new");
    expect(new URL(beside.url()).pathname).toBe("/tools/base64/");
    // The other design has been told nothing of it, and here it still stands.
    await expect(text(beside)).not.toHaveValue(/Only here/);
    await expect(text(page)).toHaveValue("Only here, 1234");
    await shows(page, here);
    await beside.close();
  });
}

test("a page that only the new design has leads to the one above it", async ({ page }) => {
  await open(page, "/tools/certificate/", "new");
  await press(page, "new");
  await expect(page).toHaveURL(/\/tools\/(\?.*)?$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await open(page, "/chains/", "new");
  await press(page, "new");
  await expect(page).toHaveURL((address) => address.pathname === "/");
  await open(page, "/tools/jwt/", "new");
  await press(page, "new");
  await expect(page).toHaveURL(/\/tools\/jwt\/(\?.*)?$/);
});

test("the classic design reads dates in the order they are written in", async ({ page }) => {
  const faults = listen(page);
  await open(page, "/tools/timestamp/", "classic");
  const field = page.getByRole("textbox", { name: "Timestamp or date", exact: true });
  for (const [typed, read] of [
    ["11.12.2023 10:00 UTC", "2023-12-11T10:00:00.000Z"],
    ["2023-11-14 22:13:20,123 +0000", "2023-11-14T22:13:20.123Z"],
    ["[14/Nov/2023:23:13:20 +0100]", "2023-11-14T22:13:20.000Z"],
    ["20231114T221321Z", "2023-11-14T22:13:21.000Z"],
    ["1700000002", "2023-11-14T22:13:22.000Z"],
  ]) {
    await field.fill(typed);
    await expect(page.getByText(read, { exact: true }).first(), typed).toBeVisible();
  }
  await field.fill("2023/02/30");
  await expect(page.getByText("2023-02-30 is not a day that exists.")).toBeVisible();
  await field.fill("Room 7");
  await expect(page.getByText("Could not read that as a date.", { exact: false })).toBeVisible();
  expect(faults).toEqual([]);
});
