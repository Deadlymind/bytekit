"use client";

import { useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { States } from "@/lib/bench/states";
import type { Result, StepSlug } from "@/lib/bench/steps";

export type Outcome<T> = { result: T | null; error: unknown; /** What is shown belongs to an earlier text. */ pending: boolean };
export type Attempt<T> = Outcome<T> & { later?: Promise<T> };

/** Tries something that gives its answer at once or later. */
export function attempt<T>(run: () => T | Promise<T>): Attempt<T> {
  try {
    const result = run();
    if (!(result instanceof Promise)) return { result, error: null, pending: false };
    // Whoever waits for it hears about a failure. Without a listener the browser would complain.
    result.catch(() => undefined);
    return { result: null, error: null, pending: true, later: result };
  } catch (error) {
    return { result: null, error, pending: false };
  }
}

/** Follows an attempt to its end. Until then the last answer stays, marked as pending. */
export function useOutcome<T>(first: Attempt<T>): Outcome<T> {
  const [late, setLate] = useState<{ of: Attempt<T>; outcome: Outcome<T> } | null>(null);
  useEffect(() => {
    if (!first.later) return;
    let wanted = true;
    first.later.then(
      (result) => {
        if (wanted) setLate({ of: first, outcome: { result, error: null, pending: false } });
      },
      (error: unknown) => {
        if (wanted) setLate({ of: first, outcome: { result: null, error, pending: false } });
      },
    );
    return () => {
      wanted = false;
    };
  }, [first]);
  if (!first.later) return first;
  if (late?.of === first) return late.outcome;
  return { result: late?.outcome.result ?? null, error: null, pending: true };
}

/** What a tool does with everything on its bench. */
export type Run<S extends StepSlug> = (state: States[S]) => Result | Promise<Result>;

/** What a tool makes of the text on its bench. */
export function useStep<T>(run: (state: T) => Result | Promise<Result>, state: T): Outcome<Result> {
  const slow = useDeferredValue(state);
  const outcome = useOutcome(useMemo(() => attempt(() => run(slow)), [run, slow]));
  return { ...outcome, pending: outcome.pending || slow !== state };
}

/** For buttons that take a result: what is pressed while an earlier one still stands there waits for the new one. */
export function useWhenDone<Given extends unknown[]>(pending: boolean, act: (...given: Given) => void): (...given: Given) => void {
  const asked = useRef<Given | null>(null);
  const run = useEffectEvent(act);
  useEffect(() => {
    if (pending || !asked.current) return;
    const given = asked.current;
    asked.current = null;
    run(...given);
  }, [pending]);
  return (...given) => {
    if (pending) asked.current = given;
    else act(...given);
  };
}
