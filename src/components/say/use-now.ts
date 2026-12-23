"use client";

import { useSyncExternalStore } from "react";

// One clock for everything on a page. Before the page is started nobody knows the time, so it is null.
let now: number | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  if (!timer) {
    const tick = () => {
      now = Math.floor(Date.now() / 1000) * 1000;
      for (const one of listeners) one();
    };
    timer = setInterval(tick, 1000);
    queueMicrotask(tick);
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

/** The time of now, rounded down to `step` milliseconds, or null while it is not known. */
export function useNow(step = 1000): number | null {
  return useSyncExternalStore(
    subscribe,
    () => (now === null ? null : Math.floor(now / step) * step),
    () => null,
  );
}

const never = () => () => undefined;

/** False while the page is built and until it has started: for everything that only a browser knows. */
export const useStarted = (): boolean =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

/** The time zone of this browser, or UTC while it is not known. */
export const useZone = (): string =>
  useSyncExternalStore(
    never,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    () => "UTC",
  );
