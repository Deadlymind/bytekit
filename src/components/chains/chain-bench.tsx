"use client";

import { ArrowDown, ArrowUp, FileUp, Pencil, Plus, Redo2, SquareArrowOutUpRight, Trash2, Undo2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { KeepSwitch } from "@/components/bench/keep-switch";
import { lay, lies } from "@/components/bench/lying";
import { StepOptions } from "@/components/bench/options";
import { Exports, Remarks } from "@/components/bench/parts";
import { callRecogniser, Ways } from "@/components/bench/pass-on";
import { changeChains, draftName, followClassic, keepsWork, useChains, useKeep } from "@/components/bench/store";
import { errorText, inWords } from "@/components/say/said";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { toMiddle } from "@/components/ui/to-middle";
import { t } from "@/i18n";
import { toast, useCommands, useDraft, useHistory, useIntake } from "@/kit";
import { type Chain, type Desk, MOST_STEPS, moved, READY_CHAINS, readDesk, sameSteps } from "@/lib/bench/chains";
import { chainParcel, dropChain, handOver, type Passed } from "@/lib/bench/handover";
import { type AnyState, INPUT, settle } from "@/lib/bench/states";
import { type ChainStep, doesStep, isStep, settingsOf, type StepRun } from "@/lib/bench/steps";
import { byteCount } from "@/lib/bytekit/display";
import { directionOf } from "@/lib/direction";
import { looksSecret } from "@/lib/recognise/secrets";
import { getTool, toolHref } from "@/lib/tools";
import { useLocale } from "@/use-locale";
import s from "./chains.module.css";
import { NameDialog } from "./name-dialog";
import { useRuns } from "./use-runs";

/** Longer results would make the page slow. Copying and saving always take all of them. */
const SHOWN = 100_000;
const LARGEST = 5_000_000;
const place = "chain";
const start: Desk = { input: READY_CHAINS[0].input, steps: tidied(READY_CHAINS[0].steps), kept: null, name: "" };

/** Every setting of a step, so that the same steps are always written the same way. */
function tidied(steps: ChainStep[]): ChainStep[] {
  return steps.map(({ slug, settings }) => ({ slug, settings: settingsOf(slug, settle(slug, settings)) }));
}
const sameDesk = (a: Desk, b: Desk): boolean => a.input === b.input && a.kept === b.kept && sameSteps(a.steps, b.steps);
/** Every step with the text that goes into it, for the tools that the result is handed to. */
function passedBy(input: string, steps: ChainStep[], runs: StepRun[]): Passed[] {
  return steps.map(({ slug, settings }, index) => {
    const before = runs[index - 1];
    const text = index === 0 ? input : before?.state === "done" ? before.result.text : "";
    return { slug, state: { ...(settle(slug, settings) as AnyState), [INPUT[slug]]: text } };
  });
}
const isReadyInput = (text: string): boolean => READY_CHAINS.some(({ input }) => input === text);

/** The colours of the cards a chain is made of. */
function Strip({ steps }: { steps: ChainStep[] }) {
  return (
    <span className={s.strip} aria-hidden="true">
      {steps.map(({ slug }, index) => (
        <i key={`${index}${slug}`} data-family={getTool(slug).family} />
      ))}
    </span>
  );
}

function Shelf({ now, onReady, onKept }: { now: Desk; onReady: (index: number) => void; onKept: (chain: Chain) => void }) {
  const lang = useLocale();
  const chains = useChains();
  return (
    <nav className={s.shelf} aria-label={t("Chains")}>
      <h2>{t("Your chains")}</h2>
      {chains.length ? (
        <ul>
          {chains.map((chain) => (
            <li key={chain.id}>
              <button
                type="button"
                aria-pressed={now.kept === chain.id}
                onClick={(event) => {
                  toMiddle(event.currentTarget);
                  onKept(chain);
                }}
              >
                <span data-user-content="">
                  <bdi>{chain.name}</bdi>
                </span>
                <Strip steps={chain.steps} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t("None yet. Build one here, or pass a result on from tool to tool, and keep it.")}</p>
      )}
      <h2>{t("To start from")}</h2>
      <ul>
        {READY_CHAINS.map((chain, index) => (
          <li key={chain.id}>
            <button
              type="button"
              aria-pressed={now.kept === null && sameSteps(now.steps, tidied(chain.steps))}
              onClick={(event) => {
                toMiddle(event.currentTarget);
                onReady(index);
              }}
            >
              <span>{inWords(chain.name, lang)}</span>
              <Strip steps={chain.steps} />
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

type StepProps = { step: ChainStep; index: number; count: number; run: StepRun | undefined; onChange: (step: ChainStep) => void; onMove: (to: number) => void; onRemove: () => void; onOpen: () => void };

function Step({ step, index, count, run, onChange, onMove, onRemove, onOpen }: StepProps) {
  const lang = useLocale();
  const { slug, settings } = step;
  const tool = getTool(slug);
  const name = t(tool.name);
  const state = settle(slug, settings) as AnyState;
  return (
    <li className={s.step} data-family={tool.family}>
      <header>
        <b className={s.number} aria-hidden="true">
          {index + 1}
        </b>
        <h3>
          {name} <span>{inWords(doesStep(slug, state), lang)}</span>
        </h3>
        <div>
          <Button kind="quiet" bare icon={SquareArrowOutUpRight} onClick={onOpen}>
            {t("Open “{tool}” with this text", { tool: name })}
          </Button>
          <Button kind="quiet" bare icon={ArrowUp} disabled={index === 0} onClick={() => onMove(index - 1)}>
            {t("Move “{tool}” up", { tool: name })}
          </Button>
          <Button kind="quiet" bare icon={ArrowDown} disabled={index === count - 1} onClick={() => onMove(index + 1)}>
            {t("Move “{tool}” down", { tool: name })}
          </Button>
          <Button kind="quiet" bare icon={X} onClick={onRemove}>
            {t("Remove “{tool}”", { tool: name })}
          </Button>
        </div>
      </header>
      <div className={s.settings}>
        <StepOptions inChain slug={slug} state={state} set={(patch) => onChange({ slug, settings: settingsOf(slug, { ...state, ...patch }) })} />
      </div>
      {!run || run.state === "waiting" ? (
        <p className={s.waits}>{t("Waits for the step before it.")}</p>
      ) : run.state === "failed" ? (
        <p className={s.stops} role="status">
          {errorText(run.error)}
        </p>
      ) : (
        <>
          <textarea readOnly rows={3} dir={directionOf(run.result.text)} aria-label={t("What step {number} gives", { number: index + 1 })} value={run.result.text.slice(0, SHOWN)} spellCheck={false} translate="no" />
          <Remarks notes={run.result.notes} />
        </>
      )}
    </li>
  );
}

export function ChainBench() {
  const lang = useLocale();
  const id = useId();
  const router = useRouter();
  const chains = useChains();
  const keep = useKeep();
  const [parcel] = useState(chainParcel);
  const [left] = useState(() => lies<Desk>(place));
  const [first] = useState<Desk>(() => (parcel ? { input: parcel.input, steps: tidied(parcel.steps), kept: parcel.kept ?? null, name: parcel.name ?? "" } : (left ?? start)));
  const { value: desk, set, reset, undo, redo, canUndo, canRedo } = useHistory<Desk>(first);
  const { input, steps } = desk;
  const [naming, setNaming] = useState<"new" | "rename" | null>(null);
  const change = (patch: Partial<Desk>, label?: string) => set((now) => ({ ...now, ...patch }), label);

  useEffect(() => {
    dropChain();
    followClassic();
  }, []);

  const slow = useDeferredValue(input);
  const runs = useRuns(slow, steps);
  const kept = chains.find((chain) => chain.id === desk.kept) ?? null;
  const ready = READY_CHAINS.find((chain) => sameSteps(steps, tidied(chain.steps))) ?? null;
  const unsaved = kept !== null && !sameSteps(kept.steps, steps);
  const title = kept?.name ?? (desk.name || (ready ? inWords(ready.name, lang) : t("A new chain")));
  const suggestion = steps.map(({ slug }) => t(getTool(slug).name)).join(", ");

  const last = runs.at(-1);
  const [stop] = runs.flatMap((run, index) => (run.state === "failed" ? [{ number: index + 1, error: run.error }] : []));
  const result = !steps.length ? input : last?.state === "done" ? last.result.text : "";
  const passed = useMemo(() => passedBy(input, steps, runs), [input, steps, runs]);

  const untouched = sameDesk(desk, start);
  const secret = useMemo(() => looksSecret(input), [input]);
  const worth = keep && !untouched && !secret ? desk : null;
  /** What was handed over lies on top of what was here before, with one step of undo between the two. */
  const cover = useCallback(
    (before: Desk) => {
      if (sameDesk(before, first)) return;
      reset(before);
      set(first);
      if (!before.input || isReadyInput(before.input)) return;
      toast(t("This tool still had a text from last time. The new one lies on top of it."), { id: "beneath", action: { label: t("Undo"), onClick: () => reset(before) } });
    },
    [first, reset, set],
  );
  useEffect(() => {
    if (parcel && left) cover(left);
  }, [parcel, left, cover]);

  const arrived = useRef(false);
  const bring = useCallback(
    (stored: Desk) => {
      const early = !arrived.current;
      arrived.current = true;
      if (early && (left || !keepsWork())) return;
      const next = readDesk(stored);
      if (!next) return;
      if (early && parcel) cover(next);
      else reset(next);
    },
    [left, parcel, reset, cover],
  );
  const { savedAt, pending, refused, forget } = useDraft<Desk>(draftName(place), worth, bring);
  useEffect(() => {
    lay(place, untouched ? null : desk, worth !== null && savedAt !== null && !pending);
  }, [untouched, desk, worth, savedAt, pending]);
  useEffect(() => {
    if (savedAt !== null && untouched && canUndo) void forget();
  }, [savedAt, untouched, canUndo, forget]);

  const takeText = (text: string) => change({ input: text }, "file");
  const intake = useIntake({
    accept: "",
    dropText: t("Drop a file to send its text through the chain"),
    onFiles: ([file]) => {
      if (file.size > LARGEST) {
        toast.error(t("{name} is too large for this tool. It opens files up to {size}.", { name: file.name, size: byteCount(LARGEST) }), { id: "file" });
        return;
      }
      file.text().then(takeText, () => toast.error(t("{name} could not be read. It may have been moved or changed.", { name: file.name }), { id: "file" }));
    },
  });

  const store = (next: (now: Chain[]) => Chain[]): boolean => {
    if (changeChains(next)) return true;
    toast.error(t("This browser does not store anything, so the chain cannot be kept."), { id: "chain" });
    return false;
  };
  const keepNew = (name: string) => {
    const chain: Chain = { id: crypto.randomUUID(), name, steps, at: Date.now() };
    if (!store((now) => [chain, ...now])) return;
    change({ kept: chain.id, name });
    toast.success(t("“{name}” is kept with your chains.", { name }), { id: "chain" });
  };
  const keepChanges = () => {
    if (!kept) return;
    const before = kept;
    if (!store((now) => now.map((one) => (one.id === before.id ? { ...one, steps, at: Date.now() } : one)))) return;
    toast.success(t("The steps of “{name}” are changed.", { name: before.name }), { id: "chain", action: { label: t("Undo"), onClick: () => store((now) => now.map((one) => (one.id === before.id ? before : one))) } });
  };
  const remove = () => {
    if (!kept) return;
    const gone = kept;
    const at = chains.indexOf(gone);
    if (!store((now) => now.filter((one) => one.id !== gone.id))) return;
    change({ kept: null, name: gone.name });
    toast(t("“{name}” is deleted.", { name: gone.name }), {
      id: "chain",
      duration: 12_000,
      action: {
        label: t("Undo"),
        onClick: () => {
          store((now) => (now.some((one) => one.id === gone.id) ? now : now.toSpliced(at, 0, gone)));
          set((now) => ({ ...now, kept: gone.id }));
        },
      },
    });
  };
  const openKept = (chain: Chain) => change({ steps: chain.steps, kept: chain.id, name: chain.name, input: isReadyInput(input) ? "" : input });
  const openReady = (index: number) => change({ steps: tidied(READY_CHAINS[index].steps), kept: null, name: "", input: !input || isReadyInput(input) ? READY_CHAINS[index].input : input });
  const add = (step: ChainStep) => change({ steps: [...steps, step] });
  const canKeep = steps.length > 0 && !kept;

  useCommands([
    { id: "undo", title: t("Undo"), group: t("Chain"), keys: "mod+z", when: canUndo, run: undo },
    { id: "redo", title: t("Redo"), group: t("Chain"), keys: ["mod+shift+z", "mod+y"], when: canRedo, run: redo },
    { id: "keep", title: kept ? t("Keep the changes") : t("Keep this chain"), group: t("Chain"), keys: "mod+s", when: canKeep || unsaved, run: () => (kept ? keepChanges() : setNaming("new")) },
    { id: "open", title: t("Open a file"), group: t("Chain"), keys: "mod+o", run: intake.pick },
    ...chains.map((chain) => ({ id: `chain-${chain.id}`, title: t("Run “{name}”", { name: chain.name }), group: t("Your chains"), run: () => openKept(chain) })),
  ]);

  return (
    <div className={`${s.bed} on-bed`}>
      <div className={`${s.bench} wrap`}>
        <div className={s.head}>
          <h1>{t("Chains")}</h1>
          <p>{t("Several tools in a row: what comes out of one step goes into the next. Keep a chain and run it again on another text.")}</p>
        </div>
        <Shelf now={desk} onReady={openReady} onKept={openKept} />
        <article className={s.chain} aria-labelledby={`${id}name`}>
          <header className={s.top}>
            <h2 id={`${id}name`} data-user-content={kept || desk.name ? "" : undefined}>
              <bdi>{title}</bdi>
            </h2>
            <div>
              <Button kind="quiet" bare icon={Undo2} disabled={!canUndo} onClick={undo}>
                {t("Undo")}
              </Button>
              <Button kind="quiet" bare icon={Redo2} disabled={!canRedo} onClick={redo}>
                {t("Redo")}
              </Button>
              {kept ? (
                <>
                  <Button kind="quiet" bare icon={Pencil} onClick={() => setNaming("rename")}>
                    {t("Rename this chain")}
                  </Button>
                  <Button kind="quiet" bare icon={Trash2} onClick={remove}>
                    {t("Delete this chain")}
                  </Button>
                </>
              ) : null}
              {unsaved ? (
                <Button kind="plain" onClick={() => setNaming("new")}>
                  {t("Keep as a new one")}
                </Button>
              ) : null}
              {kept ? (
                unsaved ? (
                  <Button kind="main" onClick={keepChanges}>
                    {t("Keep the changes")}
                  </Button>
                ) : null
              ) : (
                <Button kind="main" disabled={!steps.length} title={steps.length ? undefined : t("Add a step first")} onClick={() => setNaming("new")}>
                  {t("Keep this chain")}
                </Button>
              )}
            </div>
          </header>
          <div className={s.columns}>
            <div className={s.way}>
              <section className={s.text}>
                <header>
                  <h3>
                    <label htmlFor={`${id}text`}>{t("Text to start with")}</label>
                  </h3>
                  <Button kind="quiet" icon={FileUp} onClick={intake.pick}>
                    {t("Open a file")}
                  </Button>
                </header>
                <textarea id={`${id}text`} rows={5} value={input} dir={directionOf(input)} placeholder={t("Paste or type something here")} spellCheck={false} autoComplete="off" autoCapitalize="off" autoCorrect="off" translate="no" onChange={(event) => change({ input: event.target.value }, "input")} />
              </section>
              <ol className={s.steps}>
                {steps.map((step, index) => (
                  <Step
                    // Two steps can use the same tool, and a moved one keeps nothing of its own.
                    key={`${index}${step.slug}`}
                    step={step}
                    index={index}
                    count={steps.length}
                    run={runs[index]}
                    onChange={(next) => change({ steps: steps.with(index, next) }, `step${index}`)}
                    onMove={(to) => change({ steps: moved(steps, index, to) })}
                    onRemove={() => change({ steps: steps.toSpliced(index, 1) })}
                    onOpen={() => {
                      handOver(step.slug, passed[index].state, passed.slice(0, index));
                      router.push(toolHref(step.slug));
                    }}
                  />
                ))}
              </ol>
              <div className={s.add}>
                <Menu kind="plain" icon={Plus} label={t("Add a step")} disabled={steps.length >= MOST_STEPS} title={steps.length >= MOST_STEPS ? t("A chain has room for {count} steps", { count: MOST_STEPS }) : undefined} panelClass={s.choices} onNear={callRecogniser}>
                  {(close) => (
                    <Ways
                      onlySteps
                      text={result}
                      onChoose={(slug, state) => {
                        close();
                        if (isStep(slug)) add({ slug, settings: settingsOf(slug, settle(slug, state)) });
                      }}
                    />
                  )}
                </Menu>
              </div>
            </div>
            <section className={s.result}>
              <header>
                <h3>
                  <label htmlFor={`${id}result`}>{t("Result")}</label>
                </h3>
                <div>
                  <Exports text={result} pending={slow !== input} file={{ name: title, ending: steps.at(-1)?.slug === "json" ? "json" : "txt" }} passed={passed} />
                </div>
              </header>
              {stop ? (
                <p className={s.stops}>
                  {t("Step {number} stops here: {reason}", { number: stop.number, reason: errorText(stop.error) })}
                </p>
              ) : null}
              <textarea id={`${id}result`} readOnly dir={directionOf(result)} value={result.slice(0, SHOWN)} placeholder={input ? undefined : t("The result comes up here as soon as there is a text to start with.")} spellCheck={false} translate="no" />
              {result.length > SHOWN ? <p className={s.waits}>{t("Here you see the first {count} characters. Copy and Save take all of them.", { count: SHOWN.toLocaleString(lang) })}</p> : null}
            </section>
          </div>
          <KeepSwitch refused={refused}>{secret ? t("This looks like a token or a key, so it is not kept.") : untouched ? t("This is a sample. Your own text will be kept in this browser.") : pending || savedAt === null ? t("Being kept in this browser…") : t("Kept in this browser, and nowhere else.")}</KeepSwitch>
        </article>
      </div>
      {intake.field}
      <NameDialog
        open={naming !== null}
        title={naming === "rename" ? "Rename this chain" : "Keep this chain"}
        does={naming === "rename" ? "Rename" : "Keep"}
        suggestion={naming === "rename" ? (kept?.name ?? "") : desk.name && !kept ? desk.name : ready && !kept ? inWords(ready.name, lang) : suggestion}
        onName={(name) => {
          if (naming === "new") keepNew(name);
          else if (kept && store((now) => now.map((one) => (one.id === kept.id ? { ...one, name } : one)))) change({ name });
        }}
        onClose={() => setNaming(null)}
      >
        {naming === "new" ? <p>{t("The steps and their settings are kept in this browser. The text is not.")}</p> : null}
      </NameDialog>
    </div>
  );
}
