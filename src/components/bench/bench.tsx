"use client";

import { ArrowLeftRight } from "lucide-react";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { byteCount } from "@/lib/bytekit/display";
import { t } from "@/i18n";
import { type Draft, type Intake, toast, useClassicWork, useDraft, useHistory, useIntake } from "@/kit";
import { dropParcel, parcelFor, type Passed } from "@/lib/bench/handover";
import { classicKey, readClassic } from "@/lib/bench/classic";
import { type AnyState, cleared, INPUT, isSample, sameState, SECRET, settle, startOf, type States } from "@/lib/bench/states";
import { looksSecret } from "@/lib/recognise/secrets";
import type { Slug } from "@/lib/tools";
import { useLocale } from "@/use-locale";
import { lay, lies } from "./lying";
import { classicKeeps, draftName, followClassic, keepsWork, noteRecent, useKeep } from "./store";
import { useWhenDone } from "./use-outcome";

/** A file that lies on the bench instead of a text. */
export type Opened = { file: File; bytes: Uint8Array };

/** What is left on a bench when somebody goes to another tool. */
type Left = { state: AnyState; trail: Passed[]; opened: Opened | null };

type FileUse = {
  /** "bytes" lies on the bench as a file, "stream" is read by the tool itself, "text" goes into the field, "name" only looks at the name. */
  as: "bytes" | "stream" | "text" | "name";
  most: number;
};
const MB = 1_000_000;
const text: FileUse = { as: "text", most: 5 * MB };
const files: Partial<Record<Slug, FileUse>> = {
  base64: { as: "bytes", most: 64 * MB },
  compress: { as: "bytes", most: 256 * MB },
  hash: { as: "stream", most: Number.POSITIVE_INFINITY },
  certificate: { as: "bytes", most: 4 * MB },
  "text-inspector": { as: "bytes", most: 5 * MB },
  "mime-types": { as: "name", most: Number.POSITIVE_INFINITY },
  "url-encode": text,
  "html-entities": text,
  "unicode-escape": text,
  "string-escape": text,
  "query-to-json": text,
  "http-headers": text,
  json: text,
};

type Bench = {
  slug: Slug;
  state: AnyState;
  /** Changes some fields. Changes with the same label that follow each other quickly are undone together. */
  set: (patch: AnyState, label?: string) => void;
  /** Still the sample the page opened with. */
  untouched: boolean;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  /** Puts the sample back. */
  sample: () => void;
  clear: () => void;
  isClear: boolean;
  /** The way a text took to get here. */
  trail: Passed[];
  /** Null for tools that work without files. */
  intake: Intake | null;
  opened: Opened | null;
  /** Reading a large file takes a moment. */
  reading: boolean;
  close: () => void;
  draft: Draft;
  /** What is on the bench looks like a token or a key, so it is not kept. */
  secret: boolean;
  /** Takes the result back in and goes the other way. Null while there is nothing to take. */
  turn: (() => void) | null;
  offerTurn: (turn: (() => void) | null) => void;
};

const BenchContext = createContext<Bench | null>(null);

export function useBench(): Bench {
  const bench = useContext(BenchContext);
  if (!bench) throw new Error("There is no bench around this part.");
  return bench;
}

/** The fields of one tool, with the types they have. */
export function useTool<S extends Slug>(slug: S): { state: States[S]; set: (patch: Partial<States[S]>, label?: string) => void } {
  const { state, set, slug: here } = useBench();
  if (here !== slug) throw new Error(`This is the bench of ${here}.`);
  return { state: state as States[S], set: set as (patch: Partial<States[S]>, label?: string) => void };
}

/** The tool says what the button beside the direction does. Null while there is no result to take back. */
export function useTurn(turn: (() => void) | null, pending: boolean): void {
  const { offerTurn } = useBench();
  const press = useWhenDone(pending, () => turn?.());
  const latest = useRef(press);
  useEffect(() => {
    latest.current = press;
  });
  const ready = turn !== null;
  useEffect(() => {
    offerTurn(ready ? () => latest.current() : null);
    return () => offerTurn(null);
  }, [offerTurn, ready]);
}

/** Beside the direction: the result becomes the text, and the direction changes. A step of a chain has no such button. */
export function Turn() {
  useLocale();
  const bench = useContext(BenchContext);
  if (!bench) return null;
  const { turn } = bench;
  return (
    <Button kind="quiet" icon={ArrowLeftRight} disabled={!turn} title={turn ? t("Use the result as the new text and go the other way") : t("There is no result that could be taken back")} onClick={() => turn?.()}>
      {t("Reverse")}
    </Button>
  );
}

/** What may be written to this browser: everything but the fields that hold secrets. */
function keepable(slug: Slug, state: AnyState): AnyState {
  const left = SECRET[slug] ?? [];
  return Object.fromEntries(Object.entries(state).filter(([key]) => !left.includes(key)));
}

export function BenchProvider({ slug, children }: { slug: Slug; children: ReactNode }) {
  const start = useMemo(() => startOf(slug) as AnyState, [slug]);
  // Only a page that was reached from another one has something waiting, so the first page always agrees with its built version.
  const [parcel] = useState(() => parcelFor(slug));
  const [left] = useState(() => lies<Left>(slug));
  const { value: state, set: change, reset, undo, redo, canUndo, canRedo } = useHistory<AnyState>(() => (parcel ? (settle(slug, parcel.state, left?.state as States[typeof slug] | undefined) as AnyState) : (left?.state ?? start)));
  const [trail, setTrail] = useState<Passed[]>((parcel ?? left)?.trail ?? []);
  const [opened, setOpened] = useState<Opened | null>(parcel ? null : (left?.opened ?? null));
  const [reading, setReading] = useState(false);
  const [turn, setTurn] = useState<(() => void) | null>(null);
  const offerTurn = useCallback((next: (() => void) | null) => setTurn(() => next), []);
  const keep = useKeep();

  const set = useCallback(
    (patch: AnyState, label = Object.keys(patch).join()) => change((now) => (Object.entries(patch).every(([key, value]) => now[key] === value) ? now : { ...now, ...patch }), label),
    [change],
  );

  useEffect(() => {
    dropParcel();
    noteRecent(slug);
    followClassic();
  }, [slug]);

  const untouched = sameState(state, start);
  const input = String(state[INPUT[slug]]);
  const secret = useMemo(() => slug === "jwt" || looksSecret(input), [slug, input]);
  const worth = useMemo(() => (keep && !untouched && !secret ? keepable(slug, state) : null), [keep, untouched, secret, slug, state]);

  /** What was handed over lies on top of what was here before, with one step of undo between the two. */
  const cover = useCallback(
    (before: AnyState, handed: AnyState) => {
      const next = settle(slug, handed, before as States[typeof slug]) as AnyState;
      reset(before);
      if (sameState(before, next)) return;
      change(next);
      if (before[INPUT[slug]] === "" || isSample(slug, before as States[typeof slug])) return;
      toast(t("This tool still had a text from last time. The new one lies on top of it."), { id: "beneath", action: { label: t("Undo"), onClick: () => reset(before) } });
    },
    [slug, reset, change],
  );
  useEffect(() => {
    if (left && parcel) cover(left.state, parcel.state);
  }, [left, parcel, cover]);

  const arrived = useRef(false);
  const bring = useCallback(
    (kept: unknown) => {
      const first = !arrived.current;
      arrived.current = true;
      // Switched off in the classic design since then, or older than what still lies here.
      if (first && (left || !keepsWork())) return;
      const before = settle(slug, kept) as AnyState;
      if (first && parcel) {
        cover(before, parcel.state);
        return;
      }
      reset(before);
      setTrail([]);
    },
    [slug, reset, cover, parcel, left],
  );
  const draft = useDraft<AnyState>(draftName(slug), worth, bring);
  const { ready, savedAt, pending, forget } = draft;

  useClassicWork(draftName(slug), {
    ready,
    empty: (untouched || input === "") && !opened,
    read: () => {
      const theirs = classicKeeps() && keepsWork() ? readClassic(slug, localStorage.getItem(classicKey(slug))) : null;
      return theirs && JSON.stringify(theirs);
    },
    open: (theirs) => {
      change(settle(slug, JSON.parse(theirs)) as AnyState);
      setTrail([]);
      setOpened(null);
    },
  });

  const mine = !untouched || opened !== null;
  const kept = worth !== null && savedAt !== null && !pending && !opened;
  useEffect(() => {
    lay(slug, mine ? ({ state, trail, opened } satisfies Left) : null, kept);
  }, [slug, mine, state, trail, opened, kept]);
  // Back at the sample there is nothing worth keeping any more.
  useEffect(() => {
    if (savedAt !== null && untouched && canUndo) void forget();
  }, [savedAt, untouched, canUndo, forget]);

  const use = files[slug];
  const intake = useIntake({
    accept: "",
    dropText: use?.as === "name" ? t("Drop a file to look up its type") : t("Drop a file to open it here"),
    onFiles: ([file]) => {
      if (!use) {
        toast(t("This tool does not open files. Base64, Compress and Hash do."), { id: "file" });
        return;
      }
      if (file.size > use.most) {
        toast.error(t("{name} is too large for this tool. It opens files up to {size}.", { name: file.name, size: byteCount(use.most) }), { id: "file" });
        return;
      }
      if (use.as === "name") {
        set({ [INPUT[slug]]: file.name }, "file");
        return;
      }
      if (use.as === "stream") {
        setOpened({ file, bytes: new Uint8Array() });
        return;
      }
      setReading(true);
      file
        .arrayBuffer()
        .then((buffer) => {
          const bytes = new Uint8Array(buffer);
          if (use.as === "bytes") {
            setOpened({ file, bytes });
            return;
          }
          const read = new TextDecoder().decode(bytes);
          set({ [INPUT[slug]]: read }, "file");
          if (read.includes("\u0000") || read.includes("\ufffd")) toast(t("{name} does not look like a text file, so parts of it cannot be shown.", { name: file.name }), { id: "file" });
        })
        .catch(() => toast.error(t("{name} could not be read. It may have been moved or changed.", { name: file.name }), { id: "file" }))
        .finally(() => setReading(false));
    },
  });

  const wiped = (next: AnyState, says: string) => {
    const file = opened;
    change(next);
    setOpened(null);
    toast(says, {
      id: "wiped",
      action: {
        label: t("Undo"),
        onClick: () => {
          change(state);
          setOpened(file);
        },
      },
    });
  };
  const empty = cleared(slug, state as States[typeof slug]) as AnyState;
  const bench: Bench = {
    slug,
    state,
    set,
    untouched: untouched && !opened,
    undo,
    redo,
    canUndo,
    canRedo,
    sample: () => (untouched && !opened ? undefined : wiped(start, t("The sample is back."))),
    clear: () => wiped(empty, t("Cleared.")),
    isClear: sameState(state, empty) && !opened,
    trail,
    intake: use ? intake : null,
    opened,
    reading,
    close: () => setOpened(null),
    draft,
    secret,
    turn,
    offerTurn,
  };
  return (
    <BenchContext value={bench}>
      {children}
      {intake.field}
    </BenchContext>
  );
}
