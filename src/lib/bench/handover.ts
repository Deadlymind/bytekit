import type { Slug } from "../tools";
import type { ChainStep, StepSlug } from "./steps";
import type { AnyState } from "./states";
// Hands a text from one page to the next. Only in memory: an address would end up in the history of the browser.

/** A step that has been done: which tool, and everything it was set to. */
export type Passed = { slug: StepSlug; state: AnyState };
export type Parcel = { slug: Slug; state: AnyState; trail: Passed[] };

let waiting: Parcel | null = null;

export function handOver(slug: Slug, state: object, trail: Passed[] = []): void {
  waiting = { slug, state: { ...(state as AnyState) }, trail };
}
/** What waits for this tool. */
export const parcelFor = (slug: Slug): Parcel | null => (waiting?.slug === slug ? waiting : null);
/** Once a tool is open, a parcel has arrived, or it was for somebody else. */
export function dropParcel(): void {
  waiting = null;
}

export type ChainParcel = { steps: ChainStep[]; input: string; /** The kept chain it is. */ kept?: string; name?: string };
let chain: ChainParcel | null = null;

export function handChain(parcel: ChainParcel): void {
  chain = parcel;
}
export const chainParcel = (): ChainParcel | null => chain;
export function dropChain(): void {
  chain = null;
}
