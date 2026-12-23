"use client";

import type { ReactNode } from "react";
import { errorText } from "@/components/say/said";
import { INPUT, type States } from "@/lib/bench/states";
import type { StepSlug } from "@/lib/bench/steps";
import { useLocale } from "@/use-locale";
import { useTool, useTurn } from "./bench";
import { type Exported, Output, Panes, Writing } from "./parts";
import { type Run, useStep } from "./use-outcome";

/** Text in, text out: the shape of most tools. What differs is said in words. */
export function Converter<S extends StepSlug>({ slug, run, input, output, placeholder, file, turn, below, more }: {
  slug: S;
  run: Run<S>;
  /** The names of the two windows. */
  input: string;
  output: string;
  placeholder: string;
  /** What a saved result is called. */
  file: Exported;
  /** The settings that read the result back in, or null where there is no way back. */
  turn?: Partial<States[S]> | null;
  /** Under the result. */
  below?: (text: string) => ReactNode;
  /** Under both windows. */
  more?: (text: string) => ReactNode;
}) {
  useLocale();
  const { state, set } = useTool(slug);
  const { result, error, pending } = useStep(run, state);
  const field = INPUT[slug];
  const text = result?.text ?? "";
  useTurn(turn && text ? () => set({ ...turn, [field]: text } as Partial<States[S]>, "turn") : null, pending);
  const write = (value: string) => set({ [field]: value } as Partial<States[S]>);
  return (
    <Panes>
      <Writing label={input} value={String(state[field as keyof States[S]])} placeholder={placeholder} error={error ? errorText(error) : null} onChange={write} />
      <Output
        label={output}
        text={text}
        file={{ ...file, bytes: result?.bytes }}
        notes={result?.notes}
        pending={pending}
        waiting={error ? "The result appears here as soon as the text on the other side can be read." : "The result appears here."}
      >
        {below?.(text)}
      </Output>
      {more?.(text)}
    </Panes>
  );
}
