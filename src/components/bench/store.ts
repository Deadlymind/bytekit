"use client";

import { useSyncExternalStore } from "react";
import { asideOf, readKey, removeKeys, writeKeys } from "@/kit";
import { type Chain, readChains } from "@/lib/bench/chains";
import { isClassicInput, classicKey, CLASSIC_SWITCH, readClassic } from "@/lib/bench/classic";
import { isSlug, type Slug, SLUGS } from "@/lib/tools";
// The small things that are kept: favourites, recent tools, chains, and whether work is kept at all.

type Stored<T> = {
  read: () => T;
  /** Changes what is stored now, which another tab may have changed since. False when this browser refuses. */
  write: (change: (now: T) => T) => boolean;
  subscribe: (listener: () => void) => () => void;
  empty: T;
};

/** `also` is another entry that has a say in this one. */
function stored<T>(key: string, fit: (value: unknown) => T, empty: T, also?: string): Stored<T> {
  let text: string | null = null;
  let value = empty;
  const listeners = new Set<() => void>();
  const tell = () => {
    for (const listener of listeners) listener();
  };
  const read = (): T => {
    let now: string | null;
    try {
      now = localStorage.getItem(key);
    } catch {
      return value;
    }
    if (now === text) return value;
    text = now;
    try {
      value = now === null ? empty : fit(JSON.parse(now));
    } catch {
      value = empty;
    }
    return value;
  };
  const hear = (event: StorageEvent) => {
    if (event.key === key || event.key === null || event.key === also) tell();
  };
  return {
    read,
    empty,
    write: (change) => {
      const next = change(read());
      try {
        const written = JSON.stringify(next);
        localStorage.setItem(key, written);
        text = written;
        return true;
      } catch {
        return false;
      } finally {
        value = next;
        tell();
      }
    },
    subscribe: (listener) => {
      if (!listeners.size) window.addEventListener("storage", hear);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (!listeners.size) window.removeEventListener("storage", hear);
      };
    },
  };
}

function useStored<T>(store: Stored<T>): T {
  return useSyncExternalStore(store.subscribe, store.read, () => store.empty);
}

const slugs = (value: unknown): Slug[] => (Array.isArray(value) ? [...new Set(value.filter(isSlug))] : []);

const stars = stored<Slug[]>("bytekit.stars", slugs, []);
export const useStars = () => useStored(stars);
export const toggleStar = (slug: Slug) => stars.write((now) => (now.includes(slug) ? now.filter((one) => one !== slug) : [...now, slug]));

const recent = stored<Slug[]>("bytekit.recent", slugs, []);
export const useRecent = () => useStored(recent);
export const noteRecent = (slug: Slug) => recent.write((now) => [slug, ...now.filter((one) => one !== slug)].slice(0, 6));

/** Forgets favourites and recent tools, and hands back a way to bring them back. */
export function forgetTools(): () => void {
  const before = [stars.read(), recent.read()];
  stars.write(() => []);
  recent.write(() => []);
  return () => {
    stars.write(() => before[0]);
    recent.write(() => before[1]);
  };
}

const chains = stored<Chain[]>("bytekit.chains", readChains, []);
export const useChains = () => useStored(chains);
export const changeChains = (change: (now: Chain[]) => Chain[]) => chains.write(change);

/** Whether the classic design keeps what is typed there. Without a decision it does not, and neither does this one. */
export function classicKeeps(): boolean {
  try {
    return localStorage.getItem(CLASSIC_SWITCH) === "1";
  } catch {
    return false;
  }
}

/** The switch of this design, and how the one of the classic design stood when this was last looked at. */
type Keep = { on: boolean; classic: boolean };
const isKeep = (value: unknown): value is Keep => typeof value === "object" && value !== null && "on" in value && "classic" in value;
const keep = stored<Keep>("bytekit.keep", (value) => (isKeep(value) ? { on: value.on === true, classic: value.classic === true } : { on: false, classic: false }), { on: false, classic: false }, CLASSIC_SWITCH);

/** The last decision counts, whichever design it was made in. */
export function keepsWork(): boolean {
  const { on, classic } = keep.read();
  const now = classicKeeps();
  return now === classic ? on : now;
}
export const useKeep = () => useSyncExternalStore(keep.subscribe, keepsWork, () => false);
/** Off means that nothing that is typed gets written to this browser. */
export const setKeep = (on: boolean) => keep.write(() => ({ on, classic: classicKeeps() }));

/** What was typed into a tool lies under this name. */
export const draftName = (slug: Slug | "chain"): string => `tool:${slug}`;
const places: (Slug | "chain")[] = [...SLUGS, "chain"];
const everyDraft = places.flatMap((slug) => [draftName(slug), asideOf(draftName(slug))]);

export type Saved = { slug: Slug | "chain"; at: number };

/** Which tools have work in this browser, the newest first. */
export async function savedWork(): Promise<Saved[]> {
  const found = await Promise.all(
    places.map(async (slug) => {
      const draft = await readKey<{ at: number }>(draftName(slug)).catch(() => undefined);
      return draft ? [{ slug, at: draft.at }] : [];
    }),
  );
  return found.flat().sort((a, b) => b.at - a.at);
}

/** The tools that have a text in the classic design. */
export function classicWork(): Slug[] {
  try {
    return SLUGS.filter((slug) => readClassic(slug, localStorage.getItem(classicKey(slug))));
  } catch {
    return [];
  }
}

function classicEntries(): [string, string][] {
  try {
    return Object.keys(localStorage).flatMap((key) => (isClassicInput(key) ? [[key, localStorage.getItem(key) ?? ""] as [string, string]] : []));
  } catch {
    return [];
  }
}

/**
 * Removes what was typed into the tools, and hands back a way to bring it back. What the classic design has
 * saved belongs to it, so only the page about privacy asks for that as well, and says so.
 */
export async function clearWork(classicToo = false): Promise<() => Promise<void>> {
  const drafts = (await Promise.all(everyDraft.map(async (name) => [name, await readKey(name).catch(() => undefined)] as const))).filter(([, value]) => value !== undefined);
  const classic = classicToo ? classicEntries() : [];
  await removeKeys(everyDraft);
  for (const [key] of classic) localStorage.removeItem(key);
  return async () => {
    if (drafts.length) await writeKeys(drafts);
    for (const [key, value] of classic) localStorage.setItem(key, value);
  };
}

/**
 * On every arrival: takes over what was decided in the classic design since the last visit. Whoever switched
 * remembering off there does not find those texts here again.
 */
export function followClassic(): void {
  const classic = classicKeeps();
  if (keep.read().classic !== classic) keep.write(() => ({ on: classic, classic }));
  if (!keepsWork()) void removeKeys(everyDraft).catch(() => undefined);
}
