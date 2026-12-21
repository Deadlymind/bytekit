"use client";

import { useLocale } from "@/use-locale";
import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from "react";

/**
 * Where tool inputs live.
 *
 * Values are kept in memory for as long as the tab is open, so moving between tools does not lose
 * what you typed. They are written to localStorage only while "Remember input" is switched on, and
 * switching it off deletes everything that was saved. Values marked `secret` (HMAC keys, JWT secrets)
 * are never written to storage at all.
 */

const REMEMBER_KEY = "bytekit:remember";
const DATA_PREFIX = "bytekit:input:";

const memory = new Map<string, unknown>();
const secretKeys = new Set<string>();
const loadedSlugs = new Set<string>();
const listeners = new Set<() => void>();
const pendingSaves = new Map<string, ReturnType<typeof setTimeout>>();

let remember: boolean | null = null;

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readRemember(): boolean {
  if (remember === null) {
    try {
      remember = window.localStorage.getItem(REMEMBER_KEY) === "1";
    } catch {
      remember = false;
    }
  }
  return remember;
}

function loadSlug(slug: string) {
  if (loadedSlugs.has(slug)) return;
  loadedSlugs.add(slug);
  if (!readRemember()) return;
  try {
    const raw = window.localStorage.getItem(DATA_PREFIX + slug);
    if (!raw) return;
    const saved: unknown = JSON.parse(raw);
    if (typeof saved !== "object" || saved === null) return;
    for (const [key, value] of Object.entries(saved)) {
      const id = `${slug}/${key}`;
      if (!memory.has(id)) memory.set(id, value);
    }
  } catch {
    // Unreadable or corrupt storage: start from defaults.
  }
}

function saveSlug(slug: string) {
  if (!readRemember()) return;
  const prefix = `${slug}/`;
  const data: Record<string, unknown> = {};
  for (const [id, value] of memory) {
    if (id.startsWith(prefix) && !secretKeys.has(id)) data[id.slice(prefix.length)] = value;
  }
  try {
    window.localStorage.setItem(DATA_PREFIX + slug, JSON.stringify(data));
  } catch {
    // Storage full or blocked: the value simply is not remembered.
  }
}

function scheduleSave(slug: string) {
  if (!readRemember()) return;
  clearTimeout(pendingSaves.get(slug));
  pendingSaves.set(
    slug,
    setTimeout(() => {
      pendingSaves.delete(slug);
      saveSlug(slug);
    }, 300),
  );
}

function clearSaved() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(DATA_PREFIX)) keys.push(key);
    }
    for (const key of keys) window.localStorage.removeItem(key);
  } catch {
    // Nothing to clear.
  }
}

function setRemember(on: boolean) {
  remember = on;
  for (const timer of pendingSaves.values()) clearTimeout(timer);
  pendingSaves.clear();
  try {
    if (on) window.localStorage.setItem(REMEMBER_KEY, "1");
    else window.localStorage.removeItem(REMEMBER_KEY);
  } catch {
    // Storage blocked: the choice lasts for this visit only.
  }
  if (on) {
    const slugs = new Set<string>();
    for (const id of memory.keys()) slugs.add(id.slice(0, id.indexOf("/")));
    for (const slug of slugs) saveSlug(slug);
  } else {
    clearSaved();
  }
  emit();
}

export function useRemember(): [boolean, (on: boolean) => void] {
  const value = useSyncExternalStore(subscribe, readRemember, () => false);
  return [value, setRemember];
}

export const ToolSlugContext = createContext<string>("shared");

export interface ToolStateOptions {
  /** Never written to localStorage, even with "Remember input" on. */
  secret?: boolean;
}

type Updater<T> = T | ((previous: T) => T);

/**
 * State for a tool input. `initial` must be a primitive or a module-level constant, because it is
 * returned as the snapshot whenever nothing has been set.
 */
export function useToolState<T>(key: string, initial: T, options: ToolStateOptions = {}): [T, (value: Updater<T>) => void] {
  const slug = useContext(ToolSlugContext);
  const id = `${slug}/${key}`;
  const secret = options.secret ?? false;
  const getSnapshot = useCallback(() => {
    loadSlug(slug);
    return memory.has(id) ? (memory.get(id) as T) : initial;
  }, [slug, id, initial]);
  const value = useSyncExternalStore(subscribe, getSnapshot, () => initial);
  const set = useCallback(
    (next: Updater<T>) => {
      loadSlug(slug);
      const previous = memory.has(id) ? (memory.get(id) as T) : initial;
      const resolved = typeof next === "function" ? (next as (previous: T) => T)(previous) : next;
      if (Object.is(resolved, previous) && memory.has(id)) return;
      if (secret) secretKeys.add(id);
      memory.set(id, resolved);
      if (!secret) scheduleSave(slug);
      emit();
    },
    [slug, id, initial, secret],
  );
  return [value, set];
}

/**
 * Only an explicit Sample action supplies an origin, including the mode at insertion.
 * Older saved inputs have no origin and remain literal, even when equal to a sample.
 * Editing or reusing output always detaches the example before the next locale change.
 */
export function useSampleInput<S extends string | object>(
  key: string,
  render: (origin: S, lang: string) => string,
): [string, (text: string) => void, (origin: S) => void] {
  const lang = useLocale();
  const [raw, setRaw] = useToolState(key, "");
  const [origin, setOrigin] = useToolState<S | null>(`${key}:sample`, null);

  const edit = (text: string) => {
    setRaw(text);
    setOrigin(null);
  };
  const load = (source: S) => {
    setRaw(render(source, lang));
    setOrigin(source);
  };
  return [origin === null ? raw : render(origin, lang), edit, load];
}

/** False while rendering on the server and during hydration, true afterwards. */
export function useClientReady(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

// --- A clock that ticks ----------------------------------------------------------------------

const clocks = new Map<number, { now: number; listeners: Set<() => void>; timer: ReturnType<typeof setInterval> | null }>();

/**
 * The current time in milliseconds, updated every `intervalMs`. Returns 0 on the server and until the
 * page has hydrated, so that the static HTML does not bake in the build time.
 */
export function useNow(intervalMs = 1000): number {
  const subscribeClock = useCallback(
    (listener: () => void) => {
      let clock = clocks.get(intervalMs);
      if (!clock) {
        clock = { now: Date.now(), listeners: new Set(), timer: null };
        clocks.set(intervalMs, clock);
      }
      const current = clock;
      current.listeners.add(listener);
      if (current.timer === null) {
        current.now = Date.now();
        current.timer = setInterval(() => {
          current.now = Date.now();
          for (const l of current.listeners) l();
        }, intervalMs);
      }
      return () => {
        current.listeners.delete(listener);
        if (current.listeners.size === 0 && current.timer !== null) {
          clearInterval(current.timer);
          current.timer = null;
        }
      };
    },
    [intervalMs],
  );
  const getSnapshot = useCallback(() => {
    const clock = clocks.get(intervalMs);
    if (!clock) {
      const created = { now: Date.now(), listeners: new Set<() => void>(), timer: null };
      clocks.set(intervalMs, created);
      return created.now;
    }
    return clock.now;
  }, [intervalMs]);
  return useSyncExternalStore(subscribeClock, getSnapshot, () => 0);
}

// --- Async results ---------------------------------------------------------------------------

export interface AsyncState<T> {
  value: T | null;
  error: string | null;
  /** True while the result on screen belongs to older inputs. */
  pending: boolean;
}

/**
 * Runs an async computation whenever `key` changes and returns its latest result. Results that arrive
 * after the inputs have moved on are dropped.
 */
export function useAsync<T>(key: string, run: () => Promise<T>): AsyncState<T> {
  const [state, setState] = useState<{ key: string; value: T | null; error: string | null }>({ key: "", value: null, error: null });
  useEffect(() => {
    let cancelled = false;
    run().then(
      (value) => {
        if (!cancelled) setState({ key, value, error: null });
      },
      (error: unknown) => {
        if (!cancelled) setState({ key, value: null, error: error instanceof Error ? error.message : "Something went wrong." });
      },
    );
    return () => {
      cancelled = true;
    };
    // `run` is recreated on every render; `key` is what identifies the inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { value: state.value, error: state.error, pending: state.key !== key };
}
