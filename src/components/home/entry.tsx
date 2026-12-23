"use client";

import { ArrowUpFromLine, FileUp, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type CSSProperties, useDeferredValue, useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { lay } from "@/components/bench/lying";
import { useNow } from "@/components/say/use-now";
import { Button } from "@/components/ui/button";
import { toMiddle } from "@/components/ui/to-middle";
import { plural, t } from "@/i18n";
import { toast, useCommands, useIntake } from "@/kit";
import { handOver } from "@/lib/bench/handover";
import { directionOf } from "@/lib/direction";
import { holePath, PITCH, punch, ROWS } from "@/lib/punch";
import { isClear, recognise } from "@/lib/recognise";
import { FAMILIES, getTool, type Slug, toolHref, TOOLS } from "@/lib/tools";
import { useLocale } from "@/use-locale";
import { Answer } from "./answer";
import s from "./home.module.css";
import { type SampleId, samples } from "./samples";

/** The field of holes is wide and low, so that the answers stay in view. */
const field = { step: 11.2, wide: 5.2, high: 8.8 };
const HEIGHT = ROWS.length * field.step;
/** A text file is read into the slot. Anything larger belongs into the tools that work with files. */
const LARGEST = 2 * 1024 * 1024;

type Texts = Record<SampleId, string>;
const start = Object.fromEntries(samples.map(({ id, text }) => [id, text])) as Texts;
// What was typed stays while the app is open, also when somebody comes back from a tool.
let kept: { active: SampleId; texts: Texts } = { active: "token", texts: start };
const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select") || !!target.closest("dialog, [role=dialog]"));

function Punched({ text }: { text: string }) {
  const id = useId();
  // One card holds one line.
  const line = text.split("\n", 1)[0].slice(0, 80);
  return (
    <svg className={s.punched} viewBox={`0 0 ${80 * PITCH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={id} width={PITCH} height={HEIGHT} patternUnits="userSpaceOnUse">
          {ROWS.slice(2).map((row, index) => (
            <text key={row} x={PITCH / 2} y={(index + 2) * field.step + 8.1} textAnchor="middle" fontSize="7" fill="var(--ink)" opacity="0.36" fontFamily="var(--print)">
              {row}
            </text>
          ))}
        </pattern>
      </defs>
      <rect width={80 * PITCH} height={HEIGHT} fill={`url(#${id})`} />
      <path d={holePath(punch(line), field)} fill="var(--hole)" />
    </svg>
  );
}

/** The top edges of all cards that stay in the drawer. A card that was pulled leaves a gap. */
function Edges({ pulled }: { pulled: string[] }) {
  return (
    <div className={s.edges} aria-hidden="true">
      {FAMILIES.flatMap(({ id }) => TOOLS.filter(({ family }) => family === id)).map(({ slug, family }) => (
        <i key={slug} data-family={family} data-pulled={pulled.includes(slug) || undefined} />
      ))}
    </div>
  );
}

export function Entry() {
  useLocale();
  const router = useRouter();
  const [{ active, texts }, setAll] = useState(kept);
  useEffect(() => {
    kept = { active, texts };
    const typed = samples.some(({ id }) => texts[id].trim() && texts[id] !== start[id]);
    lay("home", typed || null);
  }, [active, texts]);
  const text = texts[active];
  const slow = useDeferredValue(text);
  const now = useNow(60_000);
  const guesses = useMemo(() => recognise(slow, { now }), [slow, now]);
  const cards = guesses.slice(0, 3);
  // The third card is among the others where the window has no room for it.
  const more = guesses.slice(2);
  const clear = isClear(guesses);
  const area = useRef<HTMLTextAreaElement>(null);

  const write = (id: SampleId, next: string) => setAll((all) => ({ active: id, texts: { ...all.texts, [id]: next } }));
  /** A text from elsewhere. What lay in the slot comes back with one click. */
  const bring = (next: string, said: string) => {
    const before = texts.own;
    write("own", next);
    if (before && before !== next) toast(said, { id: "slot", action: { label: t("Undo"), onClick: () => write("own", before) } });
  };
  const untouched = active !== "own" && text === start[active];
  // Whoever changes a sample makes it a text of their own, and the sample stays as it was.
  const change = (next: string) => write(untouched && !texts.own ? "own" : active, next);
  const choose = (id: SampleId) => {
    setAll((all) => ({ ...all, active: id }));
    if (id === "own") area.current?.focus();
  };
  const pending = slow !== text;
  /** The cards follow the typing a moment later. What is opened takes the text as it stands now. */
  const open = (wanted?: Slug) => {
    const fitting = pending ? recognise(text, { now }) : guesses;
    const guess = fitting.find(({ slug }) => slug === wanted) ?? fitting[0];
    if (!guess) return;
    handOver(guess.slug, guess.state);
    router.push(toolHref(guess.slug));
  };
  const intake = useIntake({
    accept: "",
    dropText: t("Drop a file to read it"),
    onFiles: (files) => {
      const [file] = files;
      if (!file) return;
      if (file.size > LARGEST) {
        toast.error(t("{name} is too large for this slot. Open Hash, Base64 or Compress, which work with whole files.", { name: file.name }));
        return;
      }
      void file.text().then((read) => {
        // Bytes that are not text turn into the sign for unreadable characters.
        if (read.includes("\ufffd")) toast(t("{name} is not a text file, so some of it cannot be read here. Base64, Hash and Certificate open such files.", { name: file.name }));
        bring(read, t("{name} is in the slot.", { name: file.name }));
      });
    },
  });
  // A text that is pasted while no field is open belongs into the slot.
  const pasted = useEffectEvent((event: ClipboardEvent) => {
    const read = event.clipboardData?.getData("text/plain") ?? "";
    if (!read || event.defaultPrevented || isTyping(event.target)) return;
    event.preventDefault();
    bring(read, t("The pasted text is in the slot."));
    area.current?.focus();
  });
  useEffect(() => {
    const listen = (event: ClipboardEvent) => pasted(event);
    window.addEventListener("paste", listen);
    return () => window.removeEventListener("paste", listen);
  }, []);
  const wipe = () => {
    const before = text;
    write(active, "");
    area.current?.focus();
    toast(t("The slot is empty."), { id: "slot", action: { label: t("Undo"), onClick: () => write(active, before) } });
  };
  useCommands([
    { id: "best", title: cards[0] ? t("Open {tool} with this text", { tool: t(getTool(cards[0].slug).name) }) : t("Open the best card"), group: t("Slot"), keys: "mod+enter", when: cards.length > 0 || pending, run: () => open() },
    { id: "file", title: t("Open a file"), group: t("Slot"), keys: "mod+o", run: () => intake.pick() },
    { id: "clear", title: t("Empty the slot"), group: t("Slot"), when: text !== "", run: wipe },
  ]);
  const verdict = !guesses.length
    ? t("The slot is empty.")
    : clear
      ? t("Best card: {tool}.", { tool: t(getTool(guesses[0].slug).name) }) + " " + plural(guesses.length - 1, "{count} other card fits.", "{count} other cards fit.")
      : t("Nothing special about this text. These cards take any text.");

  return (
    <>
      <section className={`${s.slot} wrap`} aria-labelledby="slot-title">
        <div className={s.head}>
          <h1 id="slot-title">Paste anything</h1>
          <p>{t("ByteKit says what it is and pulls the card that answers it. {count} tools for developers, and nothing you paste leaves this browser.", { count: TOOLS.length })}</p>
        </div>
        <div className={s.guides}>
          <div className={s.tabs} role="group" aria-label={t("Samples")}>
            {samples.map(({ id, label }) => (
              <button key={id} type="button" className={s.tab} aria-pressed={active === id} onClick={(event) => {
                  toMiddle(event.currentTarget);
                  choose(id);
                }}>
                {t(label)}
              </button>
            ))}
          </div>
          <div className={s.helpers}>
            <Button kind="quiet" icon={FileUp} onClick={() => intake.pick()}>
              {t("Open a file")}
            </Button>
            <Button kind="quiet" icon={X} disabled={text === ""} title={text === "" ? t("The slot is already empty") : undefined} onClick={wipe}>
              {t("Clear")}
            </Button>
          </div>
        </div>
        <div className={s.card} data-dragging={intake.dragging || undefined}>
          <textarea
            ref={area}
            className={s.text}
            value={text}
            dir={directionOf(text)}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            translate="no"
            aria-label={t("Paste a text here")}
            aria-describedby="slot-verdict"
            placeholder={t("Paste or type something here")}
            onChange={(event) => change(event.target.value)}
            // The first click into a sample takes all of it, so that pasting replaces it.
            onClick={({ currentTarget: slot }) => {
              if (untouched && slot.dataset.met !== active && slot.selectionStart === slot.selectionEnd) slot.select();
              slot.dataset.met = active;
            }}
          />
          <Punched text={slow} />
        </div>
        {intake.field}
      </section>
      <section className={`${s.answers} on-bed`} aria-label={t("Cards that fit")}>
        <p id="slot-verdict" className="sr" role="status">
          {verdict}
        </p>
        <div className={`${s.pulled} wrap`}>
          {cards.length ? (
            <ol className={s.cards} key={cards.map(({ slug }) => slug).join()}>
              {cards.map((guess, rank) => (
                <li key={guess.slug} className={s.place} data-rank={rank} style={{ "--rank": rank } as CSSProperties}>
                  <Answer guess={guess} best={rank === 0} pending={pending} onOpen={() => open(guess.slug)} />
                </li>
              ))}
            </ol>
          ) : (
            <p className={s.waiting}>
              <ArrowUpFromLine size={26} aria-hidden="true" />
              {t("Put something into the slot, and the cards that fit come up here.")}
            </p>
          )}
        </div>
        <Edges pulled={cards.map(({ slug }) => slug)} />
        {more.length ? (
          <p className={`${s.more} wrap`} data-third={more.length === 1 || undefined}>
            <span>{t("These would take it too:")}</span>
            {more.map((guess, index) => (
              <a
                key={guess.slug}
                href={toolHref(guess.slug)}
                data-third={index === 0 || undefined}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                  event.preventDefault();
                  open(guess.slug);
                }}
              >
                {t(getTool(guess.slug).name)}
              </a>
            ))}
          </p>
        ) : null}
      </section>
    </>
  );
}
