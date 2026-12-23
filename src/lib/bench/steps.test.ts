import { describe, expect, it } from "vitest";
import { getTool } from "../tools";
import { runChain, runChainNow, runStep } from "./run";
import { type ChainStep, doesStep, isStep, settingsOf, STEP_SLUGS, waysOf } from "./steps";
import { type AnyState, settle, startOf } from "./states";

const step = (slug: (typeof STEP_SLUGS)[number], settings: AnyState = {}): ChainStep => ({ slug, settings });
const texts = async (input: string, steps: ChainStep[]) => (await runChain(input, steps)).map((run) => (run.state === "done" ? run.result.text : run.state === "failed" ? `! ${run.error.message}` : "…"));

describe("steps", () => {
  it("opens every tool with a sample that works", async () => {
    for (const slug of STEP_SLUGS) {
      const { text, notes } = await runStep(slug, startOf(slug));
      expect(text, slug).not.toBe("");
      expect(notes.filter(({ level }) => level !== "info"), slug).toEqual([]);
      expect(doesStep(slug, startOf(slug)).text, slug).toBeTruthy();
      expect(getTool(slug).slug).toBe(slug);
    }
  });

  it("offers only settings that exist", () => {
    for (const slug of STEP_SLUGS) {
      expect(waysOf(slug).length, slug).toBeGreaterThan(0);
      for (const { state } of waysOf(slug)) expect(settle(slug, state), slug).toMatchObject(state);
    }
    expect(isStep("cron")).toBe(false);
    expect(isStep("constructor")).toBe(false);
  });

  it("gives nothing for nothing", async () => {
    for (const slug of STEP_SLUGS.filter((one) => one !== "hash")) {
      for (const { state } of waysOf(slug)) {
        const empty = settle(slug, { ...state, input: "", text: "", token: "" });
        expect((await runStep(slug, empty)).text, `${slug} ${JSON.stringify(state)}`).toBe("");
      }
    }
  });

  it("never puts texts or keys into the settings of a chain", () => {
    expect(settingsOf("jwt", startOf("jwt"))).toEqual({ secretEncoding: "text" });
    expect(Object.keys(settingsOf("hash", { ...startOf("hash"), key: "x", expected: "y" })).sort()).toEqual(["algorithm", "format", "hmac", "keyEncoding"]);
    expect(settingsOf("base64", startOf("base64"))).not.toHaveProperty("input");
  });

  it("says what was lost on the way", async () => {
    const lost = await runStep("query-to-json", settle("query-to-json", { mode: "to-query", input: '{"a":1,"b":[]}' }));
    expect(lost.text).toBe("a=1");
    expect(lost.notes[0].says.values).toEqual({ names: "b" });
    const left = await runStep("url-encode", settle("url-encode", { mode: "decode", input: "100% %41" }));
    expect(left.text).toBe("100% A");
    expect(left.notes[0].says.values).toEqual({ count: 1 });
  });
});

describe("chains", () => {
  it("passes each result on", async () => {
    const chain = [step("url-encode", { mode: "decode" }), step("base64", { mode: "decode" }), step("json", { indent: "none" })];
    const packed = encodeURIComponent(Buffer.from('{ "card": 29 }').toString("base64"));
    expect(await texts(packed, chain)).toEqual([Buffer.from('{ "card": 29 }').toString("base64"), '{ "card": 29 }', '{"card":29}']);
  });

  it("goes there and back again", async () => {
    for (const text of ["Grüße, 洞 ✓ 👋\n\ttab \"quoted\" & <b>", "a", " "]) {
      const there = [step("base64", { mode: "encode" }), step("compress", { mode: "pack" }), step("url-encode", { mode: "encode" }), step("html-entities", { mode: "encode", scope: "all" }), step("string-escape", { mode: "escape" }), step("unicode-escape", { mode: "encode", format: "utf8-hex" })];
      const back = [step("unicode-escape", { mode: "decode", decodeAs: "utf-8" }), step("string-escape", { mode: "unescape" }), step("html-entities", { mode: "decode" }), step("url-encode", { mode: "decode" }), step("compress", { mode: "unpack" }), step("base64", { mode: "decode" })];
      expect((await texts(text, [...there, ...back])).at(-1)).toBe(text);
    }
  });

  it("stops where it breaks and lets the others wait", async () => {
    expect(await texts("not json", [step("json"), step("base64")])).toEqual([expect.stringMatching(/^! /), "…"]);
    expect((await texts("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJ", [step("base64", { mode: "decode" }), step("hash")]))[0]).toMatch(/not text/);
    expect((await texts("a", [step("hash", { hmac: true })]))[0]).toMatch(/needs its key/);
  });

  it("hashes like everybody else", async () => {
    expect(await texts("abc", [step("hash", { algorithm: "MD5" })])).toEqual(["900150983cd24fb0d6963f7d28e17f72"]);
    expect(await texts("abc", [step("hash", { algorithm: "SHA-256", format: "base64" })])).toEqual(["ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0="]);
  });
});

describe("what can be shown at once", () => {
  const card = "eyJjYXJkIjoyOSwicmVhZGVyIjoiTm9yYSBQdW5jaCIsInNvcnRlZCI6dHJ1ZX0%3D";
  const steps: ChainStep[] = [
    { slug: "url-encode", settings: { mode: "decode" } },
    { slug: "base64", settings: { mode: "decode" } },
    { slug: "json", settings: {} },
  ];
  it("gives the same as the run that waits", async () => {
    const { runs, unfinished } = runChainNow(card, steps);
    expect(unfinished).toBe(false);
    expect(runs).toEqual(await runChain(card, steps));
    expect(runs[2]).toMatchObject({ state: "done", result: { text: '{\n  "card": 29,\n  "reader": "Nora Punch",\n  "sorted": true\n}' } });
  });
  it("says where it has to wait", async () => {
    const packed: ChainStep[] = [...steps, { slug: "compress", settings: { mode: "pack" } }, { slug: "hash", settings: {} }];
    const { runs, unfinished } = runChainNow(card, packed);
    expect(unfinished).toBe(true);
    expect(runs.map(({ state }) => state)).toEqual(["done", "done", "done", "waiting", "waiting"]);
    expect((await runChain(card, packed)).map(({ state }) => state)).toEqual(["done", "done", "done", "done", "done"]);
  });
  it("has nothing left to wait for after a step that fails", () => {
    const { runs, unfinished } = runChainNow("not base64 *", steps);
    expect(unfinished).toBe(false);
    expect(runs.map(({ state }) => state)).toEqual(["done", "failed", "waiting"]);
  });
});

it("ends a text with a line break of the kind it has", async () => {
  const end = async (text: string, settings: AnyState = {}) => (await runStep("text-inspector", settle("text-inspector", { text, final: true, ...settings }))).text;
  expect(await end("a\r\nb")).toBe("a\r\nb\r\n");
  expect(await end("a\nb")).toBe("a\nb\n");
  expect(await end("a\nb\n")).toBe("a\nb\n");
  expect(await end("a")).toBe("a\n");
  expect(await end("a", { eol: "crlf" })).toBe("a\r\n");
  expect(await end("")).toBe("");
});
