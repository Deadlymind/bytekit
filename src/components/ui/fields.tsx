"use client";

import { type ComponentProps, type ReactNode, useId, useState } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import s from "./ui.module.css";

export type Option<T extends string> = { value: T; label: string; group?: string };

/** One of a few, all visible. */
export function Choice<T extends string>({ label, hideLabel, value, onChange, options, beside }: { label: string; hideLabel?: boolean; value: T; onChange: (value: T) => void; options: readonly Option<T>[]; beside?: ReactNode }) {
  useLocale();
  const id = useId();
  return (
    <fieldset className={s.group}>
      <legend className={hideLabel ? "sr" : s.name}>{t(label)}</legend>
      <div className={s.slits}>
        {options.map((option) => (
          <label key={option.value} className={s.slit}>
            <input type="radio" name={id} checked={value === option.value} onChange={() => onChange(option.value)} />
            <i aria-hidden="true" />
            <span data-text={t(option.label)}>{t(option.label)}</span>
          </label>
        ))}
        {beside}
      </div>
    </fieldset>
  );
}

/** One of many. */
export function Select<T extends string>({ label, hideLabel, value, onChange, options, className = "" }: { label: string; hideLabel?: boolean; value: T; onChange: (value: T) => void; options: readonly Option<T>[]; className?: string }) {
  useLocale();
  const groups = [...new Set(options.map(({ group }) => group ?? ""))];
  const list = (group: string) =>
    options
      .filter((option) => (option.group ?? "") === group)
      .map((option) => (
        <option key={option.value} value={option.value}>
          {t(option.label)}
        </option>
      ));
  return (
    <label className={`${s.field} ${className}`}>
      <span className={hideLabel ? "sr" : s.name}>{t(label)}</span>
      <select value={value} onChange={(event) => onChange(event.target.value as T)}>
        {groups.length > 1
          ? groups.map((group) =>
              group ? (
                <optgroup key={group} label={t(group)}>
                  {list(group)}
                </optgroup>
              ) : (
                list(group)
              ),
            )
          : list(groups[0] ?? "")}
      </select>
    </label>
  );
}

/** On or off. A switch that cannot be used says why. */
export function Toggle({ label, checked, onChange, disabled, why }: { label: ReactNode; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean; why?: string }) {
  useLocale();
  const text = typeof label === "string" ? t(label) : undefined;
  return (
    <label className={s.slit} data-off={disabled || undefined} title={disabled && why ? t(why) : undefined}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <i aria-hidden="true" />
      <span data-text={text}>{text ?? label}</span>
    </label>
  );
}

/** One line of text with its name above it. */
export function Field({ label, hideLabel, hint, print, className = "", ...rest }: { label: string; hideLabel?: boolean; hint?: ReactNode; print?: boolean; className?: string } & Omit<ComponentProps<"input">, "className">) {
  useLocale();
  const id = useId();
  return (
    <div className={`${s.field} ${className}`}>
      <label htmlFor={id} className={hideLabel ? "sr" : s.name}>
        {t(label)}
      </label>
      <input id={id} className={s.input} data-print={print || undefined} translate={print ? "no" : undefined} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-describedby={hint ? `${id}-hint` : undefined} {...rest} />
      {hint ? (
        <p id={`${id}-hint`} className={s.hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** A whole number that can be typed key by key: a half-typed one waits, and what does not fit says so. */
export function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  useLocale();
  const [typed, setTyped] = useState<string | null>(null);
  const fits = (text: string) => /^\d+$/.test(text) && Number(text) >= min && Number(text) <= max;
  const wrong = typed !== null && typed !== "" && !fits(typed);
  return (
    <Field
      label={label}
      print
      type="text"
      inputMode="numeric"
      className={s.number}
      value={typed ?? String(value)}
      aria-invalid={wrong || undefined}
      hint={wrong ? t("From {min} to {max}", { min, max }) : undefined}
      onChange={(event) => {
        const text = event.target.value.trim();
        setTyped(text);
        if (fits(text)) onChange(Number(text));
      }}
      onKeyDown={(event) => {
        const step = event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        setTyped(null);
        onChange(Math.min(max, Math.max(min, value + step)));
      }}
      onBlur={() => setTyped(null)}
    />
  );
}
