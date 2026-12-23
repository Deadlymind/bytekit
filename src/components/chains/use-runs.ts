"use client";

import { useEffect, useMemo, useState } from "react";
import { runChain, runChainNow } from "@/lib/bench/run";
import type { ChainStep, StepRun } from "@/lib/bench/steps";

/** What every step of a chain gives for this text. Steps that need a moment say "waiting" until they are done. */
export function useRuns(input: string, steps: ChainStep[]): StepRun[] {
  const first = useMemo(() => runChainNow(input, steps), [input, steps]);
  const [later, setLater] = useState<{ of: typeof first; runs: StepRun[] } | null>(null);
  useEffect(() => {
    if (!first.unfinished) return;
    let wanted = true;
    void runChain(input, steps).then((runs) => {
      if (wanted) setLater({ of: first, runs });
    });
    return () => {
      wanted = false;
    };
  }, [first, input, steps]);
  return later?.of === first ? later.runs : first.runs;
}
