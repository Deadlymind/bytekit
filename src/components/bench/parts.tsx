"use client";

import { AlertTriangle, Check, Copy, Download, FileUp, Info, X } from "lucide-react";
import { type ComponentProps, type ReactNode, useId, useRef, useState } from "react";
import { loose } from "@/components/say/loose";
import { inWords } from "@/components/say/said";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { copy, fileName, save } from "@/kit";
import { isStep, type Level, type Note } from "@/lib/bench/steps";
import { byteCount, characters } from "@/lib/bytekit/display";
import { directionOf } from "@/lib/direction";
import { useLocale } from "@/use-locale";
import { useBench } from "./bench";
import s from "./bench.module.css";
import { type From, PassOn } from "./pass-on";
import { useWhenDone } from "./use-outcome";

/** Longer texts would make the field slow. Copying and saving always take all of it. */
const SHOWN = 200_000;

/** The windows of a card: two beside each other where there is room. With `lean`, the second one is the larger one. */
export function Panes({ children, single, lean }: { children: ReactNode; single?: boolean; lean?: boolean }) {
  return (
    <div className={s.panes} data-single={single || undefined} data-lean={lean || undefined}>
      {children}
    </div>
  );
}

export function Pane({ label, htmlFor, meta, beside, actions, children, wide, low, stay }: { label: string; htmlFor?: string; meta?: ReactNode; /** A button that belongs to the heading. */ beside?: ReactNode; actions?: ReactNode; children: ReactNode; wide?: boolean; low?: boolean; /** Stays in view beside a long result. */ stay?: boolean }) {
  useLocale();
  return (
    <section className={s.pane} data-wide={wide || undefined} data-low={low || undefined} data-stay={stay || undefined}>
      <header className={s.label}>
        <h2>{htmlFor ? <label htmlFor={htmlFor}>{t(label)}</label> : t(label)}</h2>
        {meta ? (
          <span className={s.meta} data-long={(typeof meta === "string" && meta.length > 24) || undefined}>
            {meta}
          </span>
        ) : null}
        {beside}
        {actions ? <div className={s.actions}>{actions}</div> : null}
      </header>
      <div className={s.body}>{children}</div>
    </section>
  );
}

const icons: Record<Level, typeof Info> = { info: Info, good: Check, warn: AlertTriangle, bad: X };

export function Remark({ level = "info", children }: { level?: Level; children: ReactNode }) {
  const Icon = icons[level];
  return (
    <div className={s.remark} data-level={level}>
      <Icon size={19} strokeWidth={2.25} aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

export function Remarks({ notes }: { notes: Note[] }) {
  const lang = useLocale();
  return notes.map(({ level, says }) => (
    <Remark key={says.text} level={level}>
      {inWords(says, lang)}
    </Remark>
  ));
}

/** What went wrong, right under the field it is about. */
export function Trouble({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="status" className={s.trouble}>
      {children}
    </p>
  );
}

/** The first click into a sample selects all of it, so that typing replaces it. The second one sets the cursor. */
function useOffer() {
  const { untouched } = useBench();
  const offered = useRef(false);
  return {
    onClick: ({ currentTarget }: { currentTarget: HTMLInputElement | HTMLTextAreaElement }) => {
      if (!untouched || offered.current || currentTarget.selectionStart !== currentTarget.selectionEnd) return;
      offered.current = true;
      currentTarget.select();
    },
    onBlur: () => {
      offered.current = false;
    },
  };
}

/** What is typed here is code: no help with spelling, and the letters of the machine in every language. */
const plainField = { autoComplete: "off", autoCapitalize: "off", autoCorrect: "off", spellCheck: false, translate: "no" } as const;

/** The file that lies on the bench instead of a text. */
export function FileCard({ children }: { children?: ReactNode }) {
  useLocale();
  const { opened, close } = useBench();
  if (!opened) return null;
  return (
    <div className={s.file}>
      <p>
        <b data-user-content="" dir="auto">
          {opened.file.name}
        </b>
        <span>{byteCount(opened.file.size)}</span>
      </p>
      {children}
      <Button kind="plain" icon={X} onClick={close}>
        {t("Close the file")}
      </Button>
    </div>
  );
}

type WritingProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string | null;
  /** Shown instead of the number of characters. */
  meta?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  wide?: boolean;
  low?: boolean;
  stay?: boolean;
  /** What stands in the window while a file is open. */
  file?: ReactNode;
  /** Where in the text the error is. */
  errorAt?: number;
  /** Its lines stay whole, and the window can be pushed sideways. */
  lines?: boolean;
} & Pick<ComponentProps<"textarea">, "onPaste">;

/** The window for a text of any length. */
export function Writing({ label, value, onChange, placeholder, error, errorAt, lines, meta, actions, children, wide, low, stay, file, onPaste }: WritingProps) {
  useLocale();
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const show = () => {
    if (errorAt === undefined || !area.current) return;
    area.current.setSelectionRange(errorAt, Math.min(errorAt + 1, value.length));
    // Only a field that gets the focus scrolls to its cursor.
    area.current.blur();
    area.current.focus();
  };
  const { intake, opened, reading } = useBench();
  const offer = useOffer();
  const hint = placeholder ? t(placeholder) : undefined;
  const hasFile = opened !== null;
  return (
    <Pane
      label={label}
      htmlFor={hasFile ? undefined : id}
      wide={wide}
      low={low}
      stay={stay}
      meta={meta ?? (hasFile || !value ? undefined : characters(value))}
      actions={
        <>
          {actions}
          {intake ? (
            <Button kind="quiet" icon={FileUp} disabled={reading} onClick={intake.pick}>
              {reading ? t("Reading…") : t("Open a file")}
            </Button>
          ) : null}
        </>
      }
    >
      {hasFile ? (
        (file ?? <FileCard />)
      ) : (
        <textarea ref={area} id={id} className={s.area} value={value} wrap={lines && value.includes("\n") ? "off" : undefined} dir={directionOf(value, hint)} placeholder={hint} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} onChange={(event) => onChange(event.target.value)} onPaste={onPaste} {...plainField} {...offer} />
      )}
      {error && !hasFile ? (
        <Trouble id={`${id}-error`}>
          {error}
          {errorAt === undefined ? null : (
            <button type="button" onClick={show}>
              {t("Show the place")}
            </button>
          )}
        </Trouble>
      ) : null}
      {children}
    </Pane>
  );
}

/** One line in large letters, for tools whose input is short. */
export function Line({ label, value, onChange, placeholder, error, actions, children, wide = true, after }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; error?: string | null; actions?: ReactNode; children?: ReactNode; wide?: boolean; after?: ReactNode }) {
  useLocale();
  const id = useId();
  const offer = useOffer();
  const hint = placeholder ? t(placeholder) : undefined;
  return (
    <Pane label={label} htmlFor={id} wide={wide} low actions={actions}>
      <div className={s.lineRow}>
        <input id={id} type="text" className={s.line} value={value} dir={directionOf(value, hint)} placeholder={hint} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} onChange={(event) => onChange(event.target.value)} {...plainField} {...offer} />
        {after}
      </div>
      {error ? <Trouble id={`${id}-error`}>{error}</Trouble> : null}
      {children}
    </Pane>
  );
}

export type Exported = { name: string; ending: string; type?: string; bytes?: Uint8Array };

type Actions = { text: string; file?: Exported; /** Why there is nothing to copy. */ why?: string; /** The result still belongs to an earlier text. */ pending?: boolean };

/** Copy, save and pass on: the same three in the same order, wherever there is a result. */
export function Exports({ text, file, why, pending = false, here, passed }: Actions & From) {
  useLocale();
  const nothing = t(why ?? "There is no result yet");
  const blob = () => new Blob([(file?.bytes as Uint8Array<ArrayBuffer> | undefined) ?? text], { type: file?.type ?? "text/plain;charset=utf-8" });
  const has = text !== "" || Boolean(file?.bytes?.length);
  const press = useWhenDone(pending, (what: "copy" | "save") => {
    if (what === "copy" && text) void copy(text);
    if (what === "save" && has && file) save(blob(), fileName(file.name, file.ending));
  });
  return (
    <>
      {file ? (
        <Button kind="quiet" icon={Download} disabled={!has} title={has ? undefined : nothing} onClick={() => press("save")}>
          {t("Save")}
        </Button>
      ) : null}
      <PassOn text={text} why={nothing} pending={pending} here={here} passed={passed} />
      <Button kind="main" icon={Copy} disabled={!text} title={text ? undefined : nothing} onClick={() => press("copy")}>
        {t("Copy")}
      </Button>
    </>
  );
}

/** The same for what lies on the bench. */
export function ResultActions(actions: Actions) {
  const { slug, state, trail } = useBench();
  // Only tools that turn a text into another one can be a step of a chain.
  return <Exports {...actions} here={slug} passed={isStep(slug) ? [...trail, { slug, state }] : []} />;
}

/** The window with what a tool made of the text. */
export function Output({ label, text, file, meta, notes = [], waiting, pending, beside, children, instead, why }: { label: string; text: string; file?: Exported; meta?: ReactNode; notes?: Note[]; /** Why there is no result yet. */ waiting?: string; pending?: boolean; beside?: ReactNode; children?: ReactNode; /** For results that are not text. */ instead?: ReactNode; why?: string }) {
  const lang = useLocale();
  const id = useId();
  const long = text.length > SHOWN;
  return (
    <Pane label={label} htmlFor={instead ? undefined : id} meta={meta ?? (text ? characters(text) : undefined)} beside={beside} actions={<ResultActions text={text} file={file} why={why} pending={pending} />}>
      {instead ?? <textarea id={id} className={s.area} data-result="" readOnly value={long ? text.slice(0, SHOWN) : text} dir={directionOf(text)} placeholder={waiting ? t(waiting) : undefined} aria-busy={pending || undefined} spellCheck={false} translate="no" />}
      {long ? (
        <Remark>{t("Here you see the first {count} characters. Copy and Save take all of them.", { count: SHOWN.toLocaleString(lang) })}</Remark>
      ) : null}
      <Remarks notes={notes} />
      {children}
    </Pane>
  );
}

export type Fact = {
  label: string;
  value: string;
  /** Data keeps its letters and its direction. Words do not, and those that Intl has written are already in the language of the page. */
  words?: boolean | "written";
  hint?: ReactNode;
  level?: Level;
  /** What is copied when it differs from what is shown, or false for nothing. */
  copies?: string | false;
};

/** A signature in Base64url has hyphens in it. No line ends there early. */
const SOLID = /^[\w-]{40,}$/;

/** Names and values, each with a button to copy it. Long values stand below their names. */
export function Facts({ facts, columns = 1, long, pending }: { facts: Fact[]; columns?: 1 | 2; long?: boolean; pending?: boolean }) {
  useLocale();
  return (
    <dl className={s.facts} data-columns={columns} data-long={long || undefined}>
      {facts.map(({ label, value, words, hint, level, copies }) => (
        <div key={label} data-level={level}>
          <dt>{t(label)}</dt>
          <dd>
            {words ? <span data-user-content={words === "written" ? "" : undefined}>{value}</span> : <span className="print" data-solid={SOLID.test(value) || undefined} data-user-content="" dir="ltr">{loose(value)}</span>}
            {hint ? <small>{hint}</small> : null}
          </dd>
          {copies === false || !value ? null : (
            <dd className={s.take}>
              <CopyBit text={copies ?? value} name={t(label)} pending={pending} />
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

export function CopyBit({ text, name, pending = false }: { text: string; name: string; pending?: boolean }) {
  useLocale();
  const press = useWhenDone(pending, () => void copy(text));
  return (
    <Button kind="quiet" bare icon={Copy} className={s.bit} onClick={() => press()}>
      {t("Copy: {name}", { name })}
    </Button>
  );
}

/** Something that opens below when it is wanted. */
export function More({ title, children, open, late }: { title: string; children: ReactNode; open?: boolean; /** Drawn only once it is opened, for places of which there are many. */ late?: boolean }) {
  useLocale();
  const [shown, setShown] = useState(open ?? false);
  return (
    <details className={s.more} open={shown} onToggle={(event) => setShown(event.currentTarget.open)}>
      <summary>{t(title)}</summary>
      {late && !shown ? null : children}
    </details>
  );
}
