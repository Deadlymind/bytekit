"use client";

import { Eraser, Layers, Redo2, Star, TestTubeDiagonal, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Holes } from "@/components/card/holes";
import { NameDialog } from "@/components/chains/name-dialog";
import { Reading } from "@/components/card/reading";
import { inWords } from "@/components/say/said";
import { whole } from "@/components/say/whole";
import { tools } from "@/components/tools";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { t } from "@/i18n";
import { toast, useCommands } from "@/kit";
import { handChain, handOver } from "@/lib/bench/handover";
import { INPUT } from "@/lib/bench/states";
import { type ChainStep, doesStep, isStep, settingsOf } from "@/lib/bench/steps";
import { FAMILIES, getTool, type Slug, toolHref, toolsOf } from "@/lib/tools";
import { useLocale } from "@/use-locale";
import { BenchProvider, useBench } from "./bench";
import s from "./bench.module.css";
import { hasOptions, StepOptions } from "./options";
import { changeChains, toggleStar, useStars } from "./store";
import { KeepSwitch } from "./keep-switch";

/** The upper edges of all cards, with the one in use pulled out. */
function DeckNav({ here }: { here: Slug }) {
  useLocale();
  return (
    <nav className={s.deck} aria-label={t("Tools")}>
      {FAMILIES.map(({ id, label }) => (
        <ul key={id} data-family={id} aria-label={t(label)}>
          {toolsOf(id).map(({ slug, name }) => (
            <li key={slug}>
              <Link href={toolHref(slug)} aria-current={slug === here ? "page" : undefined}>
                {t(name)}
              </Link>
            </li>
          ))}
        </ul>
      ))}
    </nav>
  );
}

/** The same for windows that have no room for the drawer beside the card. */
function DeckMenu({ here }: { here: Slug }) {
  useLocale();
  return (
    <nav className={s.pull} aria-label={t("Tools")}>
      <Menu kind="quiet" icon={Layers} label={t("Other tools")} panelClass={s.drawer}>
        {(close) =>
          FAMILIES.map(({ id, label }) => (
            <div key={id} data-family={id}>
              <p>{t(label)}</p>
              {toolsOf(id).map(({ slug, name }) => (
                <Link key={slug} href={toolHref(slug)} aria-current={slug === here ? "page" : undefined} onClick={close}>
                  {t(name)}
                </Link>
              ))}
            </div>
          ))
        }
      </Menu>
    </nav>
  );
}

/** Every step a text has gone through, with the way back to each of them. */
function Trail() {
  const lang = useLocale();
  const router = useRouter();
  const { trail, slug, state } = useBench();
  const [naming, setNaming] = useState(false);
  if (!trail.length) return null;
  const steps: ChainStep[] = [...trail, { slug, state }].flatMap((one) => (isStep(one.slug) ? [{ slug: one.slug, settings: settingsOf(one.slug, one.state) }] : []));
  const input = String(trail[0].state[INPUT[trail[0].slug]]);
  const suggestion = steps.map((step) => t(getTool(step.slug).name)).join(", ");
  const keep = (chosen: string) => {
    const id = crypto.randomUUID();
    if (!changeChains((now) => [{ id, name: chosen, steps, at: Date.now() }, ...now])) {
      toast.error(t("This browser does not store anything, so the chain cannot be kept."));
      return;
    }
    toast.success(t("“{name}” is kept with your chains.", { name: chosen }), {
      action: {
        label: t("Open it"),
        onClick: () => {
          handChain({ steps, input, kept: id, name: chosen });
          router.push("/chains/");
        },
      },
    });
  };
  return (
    <div className={s.trail}>
      <ol aria-label={t("The way so far")}>
        {trail.map((one, index) => (
          // The same tool can come twice.
          <li key={`${index}${one.slug}`} data-family={getTool(one.slug).family}>
            <button
              type="button"
              title={t("Back to this step")}
              onClick={() => {
                handOver(one.slug, one.state, trail.slice(0, index));
                router.push(toolHref(one.slug));
              }}
            >
              <b>{t(getTool(one.slug).name)}</b>
              <span>{inWords(doesStep(one.slug, one.state), lang)}</span>
            </button>
          </li>
        ))}
        <li data-family={getTool(slug).family} aria-current="step">
          <b>{t(getTool(slug).name)}</b>
        </li>
      </ol>
      <Button
        kind="plain"
        disabled={steps.length < 2}
        title={steps.length < 2 ? t("A chain needs at least two steps that turn a text into another one") : undefined}
        onClick={() => setNaming(true)}
      >
        {t("Keep this chain")}
      </Button>
      <NameDialog open={naming} title="Keep this chain" does="Keep" suggestion={suggestion} onName={keep} onClose={() => setNaming(false)}>
        <p>{t("The steps and their settings are kept in this browser. The text is not.")}</p>
      </NameDialog>
    </div>
  );
}

function Tools() {
  useLocale();
  const { slug, undo, redo, canUndo, canRedo, sample, clear, isClear, untouched, intake } = useBench();
  const starred = useStars().includes(slug);
  const star = () => {
    if (!toggleStar(slug)) toast.error(t("This browser does not store anything, so favourites are gone when you leave."));
  };
  useCommands([
    { id: "undo", title: t("Undo"), group: t("Bench"), keys: "mod+z", when: canUndo, run: undo },
    { id: "redo", title: t("Redo"), group: t("Bench"), keys: ["mod+shift+z", "mod+y"], when: canRedo, run: redo },
    { id: "open", title: t("Open a file"), group: t("Bench"), keys: "mod+o", when: intake !== null, run: () => intake?.pick() },
    { id: "sample", title: t("Put the sample back"), group: t("Bench"), when: !untouched, run: sample },
    { id: "clear", title: t("Clear the bench"), group: t("Bench"), when: !isClear, run: clear },
    { id: "star", title: starred ? t("Remove from favourites") : t("Add to favourites"), group: t("Bench"), run: star },
  ]);
  return (
    <div className={s.tools}>
      <Button kind="quiet" bare icon={Undo2} disabled={!canUndo} onClick={undo}>
        {t("Undo")}
      </Button>
      <Button kind="quiet" bare icon={Redo2} disabled={!canRedo} onClick={redo}>
        {t("Redo")}
      </Button>
      <Button kind="quiet" icon={TestTubeDiagonal} disabled={untouched} title={untouched ? t("The sample is what you see") : undefined} onClick={sample}>
        {t("Sample")}
      </Button>
      <Button kind="quiet" icon={Eraser} disabled={isClear} title={isClear ? t("There is nothing to clear") : undefined} onClick={clear}>
        {t("Clear")}
      </Button>
      <Button kind="quiet" bare icon={Star} aria-pressed={starred} className={s.star} onClick={star}>
        {starred ? t("Remove from favourites") : t("Add to favourites")}
      </Button>
    </div>
  );
}

/** Says what happens to the text on the bench, and lets people change it. */
function Keeping() {
  useLocale();
  const { draft, secret, untouched, slug, opened } = useBench();
  return (
    <KeepSwitch refused={draft.refused}>
      {opened
        ? t("Files are read where they are and never kept.")
        : slug === "jwt"
          ? t("Tokens and secrets are never kept.")
          : secret
            ? t("This looks like a token or a key, so it is not kept.")
            : untouched
              ? t("This is a sample. Your own text will be kept in this browser.")
              : draft.pending || draft.savedAt === null
                ? t("Being kept in this browser…")
                : t("Kept in this browser, and nowhere else.")}
    </KeepSwitch>
  );
}

function Card() {
  useLocale();
  const id = useId();
  const { slug, state, set } = useBench();
  const tool = getTool(slug);
  const Tool = tools[slug];
  return (
    <article className={s.card} data-family={tool.family} aria-labelledby={id}>
      <header className={s.top}>
        <Menu kind="quiet" caret={false} className={s.mark} name={t("Read the holes of this card")} title={t("Read the holes of this card")} label={<Holes text={tool.punch} />}>
          <div className={s.code}>
            <p>{t("The holes spell “{word}”.", { word: tool.punch })}</p>
            <Reading text={tool.punch} />
          </div>
        </Menu>
        <div className={s.title}>
          <h1 id={id}>{whole(t(tool.title))}</h1>
          <p>{whole(t(tool.summary))}</p>
        </div>
        <Tools />
      </header>
      {hasOptions(slug) ? (
        <div className={s.options}>
          <StepOptions slug={slug} state={state} set={set} />
        </div>
      ) : null}
      <Tool />
      <Keeping />
    </article>
  );
}

export function ToolBench({ slug }: { slug: Slug }) {
  return (
    <BenchProvider key={slug} slug={slug}>
      <div className={`${s.bed} on-bed`}>
        <div className={`${s.bench} wrap`}>
          <DeckNav here={slug} />
          <div className={s.main}>
            <DeckMenu here={slug} />
            <Trail />
            <Card />
          </div>
        </div>
      </div>
    </BenchProvider>
  );
}
