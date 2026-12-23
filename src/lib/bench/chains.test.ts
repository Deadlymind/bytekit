import { describe, expect, it } from "vitest";
import { MOST_STEPS, moved, READY_CHAINS, readChains, tidyName } from "./chains";
import { runChain } from "./steps";

const kept = { id: "a", name: "  Read   a value ", at: 5, steps: [{ slug: "base64", settings: { mode: "decode", input: "never kept" } }] };

describe("chains that were kept", () => {
  it("come back with their steps, and without any text", () => {
    const [chain] = readChains([kept]);
    expect(chain).toMatchObject({ id: "a", name: "Read a value", at: 5 });
    expect(chain.steps[0].slug).toBe("base64");
    expect(chain.steps[0].settings).toMatchObject({ mode: "decode", padding: true });
    expect(chain.steps[0].settings).not.toHaveProperty("input");
  });
  it("lose what is broken and nothing else", () => {
    const broken = [null, 7, { id: "b" }, { id: "c", steps: [] }, { id: "d", steps: [{ slug: "nothing", settings: {} }] }, { ...kept, id: "a" }];
    expect(readChains([kept, ...broken]).map(({ id }) => id)).toEqual(["a"]);
    expect(readChains("text")).toEqual([]);
    expect(readChains({ 0: kept })).toEqual([]);
  });
  it("put settings that no longer exist back to where they start", () => {
    const [chain] = readChains([{ ...kept, steps: [{ slug: "hash", settings: { algorithm: "SHA-3", format: "HEX", key: "secret" } }] }]);
    expect(chain.steps[0].settings).toMatchObject({ algorithm: "SHA-256", format: "HEX" });
    expect(chain.steps[0].settings).not.toHaveProperty("key");
  });
  it("end somewhere", () => {
    const step = kept.steps[0];
    expect(readChains([{ ...kept, steps: Array.from({ length: 500 }, () => step) }])[0].steps).toHaveLength(MOST_STEPS);
    expect(tidyName("x".repeat(500))).toHaveLength(80);
  });
});

describe("the ready chains", () => {
  it("work with their own text", async () => {
    for (const { id, input, steps } of READY_CHAINS) {
      const runs = await runChain(input, steps);
      expect(runs.map(({ state }) => state), id).toEqual(steps.map(() => "done"));
    }
  });
  it("give what their names say", async () => {
    const last = async (id: string) => {
      const chain = READY_CHAINS.find((one) => one.id === id);
      const run = chain && (await runChain(chain.input, chain.steps)).at(-1);
      return run?.state === "done" ? run.result.text : "";
    };
    expect(JSON.parse(await last("address-value"))).toEqual({ deck: "Drawer nine", cards: [29, 80], sorted: true });
    expect(await last("json-link")).toMatch(/^[\w%.~-]+$/);
    expect(await last("form-json")).toBe(`'{"reader":"Nora Punch","deck":["nine","twelve"],"note":"Don\\'t fold"}'`);
    expect(await last("clean-hash")).toMatch(/^[0-9a-f]{64}$/);
  });
});

it("moves a step", () => {
  expect(moved(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
  expect(moved(["a", "b", "c"], 2, 1)).toEqual(["a", "c", "b"]);
  expect(moved(["a", "b", "c"], 0, 5)).toEqual(["a", "b", "c"]);
});
