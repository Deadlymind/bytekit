import { toOctal } from "../bytekit/chmod";
import type { Slug } from "../tools";
import { type AnyState, INPUT, sameState, settle, startOf, type States } from "./states";
// The classic design keeps what is typed under these names, for people who have switched "Remember input" on.
// All of it belongs to the classic design: it is read here, and never written.

export const CLASSIC_SWITCH = "bytekit:remember";
const CLASSIC_INPUT = "bytekit:input:";
export const classicKey = (slug: Slug): string => CLASSIC_INPUT + slug;
export const isClassicInput = (key: string): boolean => key.startsWith(CLASSIC_INPUT);

type Old = Record<string, unknown>;
const translate: Partial<Record<Slug, (old: Old) => Old>> = {
  // Files had switches of their own.
  base64: (old) => (old.tab === "file" ? { ...old, mode: "encode", urlSafe: old.fileUrlSafe, dataUrl: old.fileDataUrl } : old),
  "http-status": (old) => ({ ...old, family: String(old.class ?? "all") }),
  "number-base": (old) => ({ ...old, base: [2, 8, 10, 16].includes(Number(old.base)) ? String(old.base) : "custom", custom: Number(old.custom), width: String(old.width ?? "auto") }),
  chmod: (old) => ({ ...old, text: typeof old.draft === "string" && old.draft ? old.draft : typeof old.mode === "number" ? toOctal(old.mode) : undefined }),
};

/** Turns what the classic design has stored for a tool into its state here, or null when there is nothing worth opening. */
export function readClassic<S extends Slug>(slug: S, stored: string | null): States[S] | null {
  if (!stored) return null;
  let old: unknown;
  try {
    old = JSON.parse(stored);
  } catch {
    return null;
  }
  if (typeof old !== "object" || old === null || Array.isArray(old)) return null;
  const values = translate[slug]?.(old as Old) ?? (old as Old);
  const state = settle(slug, values);
  // Without a text of its own the field was empty, not filled with today's sample.
  if (!Object.hasOwn(values, INPUT[slug]) && slug !== "chmod") (state as AnyState)[INPUT[slug]] = "";
  const empty: AnyState = { ...(startOf(slug) as AnyState), [INPUT[slug]]: "" };
  return sameState(state, empty) ? null : state;
}
