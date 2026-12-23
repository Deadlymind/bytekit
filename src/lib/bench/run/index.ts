import { InputError } from "../../bytekit/input-error";
import { INPUT, settle, type States } from "../states";
import { type ChainStep, type Result, StepError, type StepRun, type StepSlug } from "../steps";
import { run as base64 } from "./base64";
import { run as color } from "./color";
import { run as compress } from "./compress";
import { run as hash } from "./hash";
import { run as htmlEntities } from "./html-entities";
import { run as json } from "./json";
import { run as jwt } from "./jwt";
import { run as numberBase } from "./number-base";
import { run as queryToJson } from "./query-to-json";
import { run as stringEscape } from "./string-escape";
import { run as textInspector } from "./text-inspector";
import { run as timestamp } from "./timestamp";
import { run as unicodeEscape } from "./unicode-escape";
import { run as urlEncode } from "./url-encode";
import { run as urlParser } from "./url-parser";
// Everything that a chain can do. The page of a single tool only loads its own part.

type Run<S extends StepSlug> = (state: States[S]) => Result | Promise<Result>;
const RUNS: { [S in StepSlug]: Run<S> } = {
  base64,
  "url-encode": urlEncode,
  "html-entities": htmlEntities,
  "unicode-escape": unicodeEscape,
  "string-escape": stringEscape,
  "query-to-json": queryToJson,
  json,
  compress,
  hash,
  jwt,
  "url-parser": urlParser,
  timestamp,
  "number-base": numberBase,
  color,
  "text-inspector": textInspector,
};
export const runStep = <S extends StepSlug>(slug: S, state: States[S]): Result | Promise<Result> => (RUNS[slug] as Run<S>)(state);

/** Whether what a step gives can go into another one. */
const usable = ({ text, bytes }: Result): boolean => text !== "" || !bytes?.length;

const failed = (error: unknown): StepRun => ({ state: "failed", error: error instanceof InputError ? error : new StepError("This step does not work with this text.") });

function finish(result: Result): StepRun {
  if (!usable(result)) throw new StepError("What comes out here is not text, so nothing can go on with it. Open the tool to save it as a file.");
  return { state: "done", result };
}
function doStep({ slug, settings }: ChainStep, text: string): Result | Promise<Result> {
  if (slug === "hash" && settings.hmac) throw new StepError("An HMAC needs its key, and keys are never kept. Choose a plain hash here, or open the tool.");
  return runStep(slug, settle(slug, { ...settings, [INPUT[slug]]: text }));
}

/** Runs a text through all steps that need no waiting. `unfinished` says that `runChain` knows more. */
export function runChainNow(input: string, steps: ChainStep[]): { runs: StepRun[]; unfinished: boolean } {
  const runs: StepRun[] = [];
  let text = input;
  let unfinished = false;
  for (const step of steps) {
    if (runs.some(({ state }) => state !== "done")) {
      runs.push({ state: "waiting" });
      continue;
    }
    try {
      const result = doStep(step, text);
      if (result instanceof Promise) {
        // The real run takes care of it, also when it fails.
        result.catch(() => undefined);
        unfinished = true;
        runs.push({ state: "waiting" });
        continue;
      }
      runs.push(finish(result));
      text = result.text;
    } catch (error) {
      runs.push(failed(error));
    }
  }
  return { runs, unfinished };
}

/** Runs a text through all steps. After the first one that fails the others wait. */
export async function runChain(input: string, steps: ChainStep[]): Promise<StepRun[]> {
  const runs: StepRun[] = [];
  let text = input;
  for (const step of steps) {
    if (runs.some(({ state }) => state !== "done")) {
      runs.push({ state: "waiting" });
      continue;
    }
    try {
      const result = await doStep(step, text);
      runs.push(finish(result));
      text = result.text;
    } catch (error) {
      runs.push(failed(error));
    }
  }
  return runs;
}
