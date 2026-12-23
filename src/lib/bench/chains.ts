import { say, type Say } from "../bytekit/say";
import { type ChainStep, isStep, settingsOf } from "./steps";
import { sameState, settle } from "./states";
// Chains that people keep: a name and the steps, never a text.

export type Chain = { id: string; name: string; steps: ChainStep[]; at: number };

export const LONGEST_NAME = 80;
/** More steps than anybody needs, so that a damaged entry cannot fill the page. */
export const MOST_STEPS = 24;

export const tidyName = (name: string): string => name.replace(/\s+/g, " ").trim().slice(0, LONGEST_NAME);

const isObject = (one: unknown): one is Record<string, unknown> => typeof one === "object" && one !== null && !Array.isArray(one);

function readStep(one: unknown): ChainStep[] {
  if (!isObject(one) || typeof one.slug !== "string" || !isStep(one.slug)) return [];
  return [{ slug: one.slug, settings: settingsOf(one.slug, settle(one.slug, one.settings)) }];
}

/** Takes what fits from storage. One broken chain does not take the others with it. */
export function readChains(stored: unknown): Chain[] {
  if (!Array.isArray(stored)) return [];
  const seen = new Set<string>();
  return stored.flatMap((one) => {
    if (!isObject(one) || typeof one.id !== "string" || seen.has(one.id) || !Array.isArray(one.steps)) return [];
    const steps = one.steps.slice(0, MOST_STEPS).flatMap(readStep);
    if (!steps.length || steps.length !== Math.min(MOST_STEPS, one.steps.length)) return [];
    seen.add(one.id);
    return [{ id: one.id, name: typeof one.name === "string" ? tidyName(one.name) : "", steps, at: typeof one.at === "number" ? one.at : 0 }];
  });
}

/** What lies on the bench for chains: a text, the steps, and the kept chain they come from. */
export type Desk = { input: string; steps: ChainStep[]; kept: string | null; name: string };

/** Takes a stored or handed over desk, or null when it is damaged. */
export function readDesk(stored: unknown): Desk | null {
  if (!isObject(stored) || typeof stored.input !== "string") return null;
  if (Array.isArray(stored.steps) && !stored.steps.length) return { input: stored.input, steps: [], kept: null, name: "" };
  const [chain] = readChains([{ id: "desk", name: stored.name, steps: stored.steps }]);
  return chain ? { input: stored.input, steps: chain.steps, kept: typeof stored.kept === "string" ? stored.kept : null, name: chain.name } : null;
}

export const sameSteps = (a: readonly ChainStep[], b: readonly ChainStep[]): boolean => a.length === b.length && a.every(({ slug, settings }, index) => slug === b[index].slug && sameState(settings, b[index].settings));

/** Moves one step to another place. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  if (from < 0 || from >= next.length || to < 0 || to >= next.length) return next;
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export type ReadyChain = { id: string; name: Say; steps: ChainStep[]; input: string };

/** Chains to start from, each with a text that shows what it does. */
export const READY_CHAINS: ReadyChain[] = [
  {
    id: "address-value",
    name: say("Unpack a value from an address"),
    input: "eyJkZWNrIjoiRHJhd2VyIG5pbmUiLCJjYXJkcyI6WzI5LDgwXSwic29ydGVkIjp0cnVlfQ%3D%3D",
    steps: [
      { slug: "url-encode", settings: { mode: "decode" } },
      { slug: "base64", settings: { mode: "decode" } },
      { slug: "json", settings: { indent: "2" } },
    ],
  },
  {
    id: "json-link",
    name: say("Put JSON into an address, packed small"),
    input: '{\n  "deck": "Drawer nine",\n  "cards": [29, 30, 31, 32, 33, 34, 35, 36],\n  "stock": ["salmon", "salmon", "manila", "manila", "blue", "blue", "blue", "blue"],\n  "sorted": true\n}',
    steps: [
      { slug: "json", settings: { indent: "none" } },
      { slug: "compress", settings: { mode: "pack", wrapper: "deflate-raw", show: "base64" } },
      { slug: "url-encode", settings: { mode: "encode", variant: "component" } },
    ],
  },
  {
    id: "form-json",
    name: say("Turn a form into JSON for code"),
    input: "reader=Nora+Punch&deck[]=nine&deck[]=twelve&note=Don%27t+fold",
    steps: [
      { slug: "query-to-json", settings: { mode: "to-json", nested: true } },
      { slug: "json", settings: { indent: "none" } },
      { slug: "string-escape", settings: { mode: "escape", target: "js-single", wrap: true } },
    ],
  },
  {
    id: "clean-hash",
    name: say("Clean a text, then hash it"),
    input: "Do not\u00a0fold,  \r\nspindle or\u200b mutilate.\r\n",
    steps: [
      { slug: "text-inspector", settings: { hidden: true, trim: true, bom: true, eol: "lf" } },
      { slug: "hash", settings: { algorithm: "SHA-256", format: "hex" } },
    ],
  },
];
