"use client";

import { ChevronDown, type LucideIcon } from "lucide-react";
import { type KeyboardEvent, type MouseEvent, type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import s from "./ui.module.css";

/** Below the button when there is room, above it when there is not, and never outside the window. */
function place(button: HTMLElement, sheet: HTMLElement): void {
  const from = button.getBoundingClientRect();
  sheet.style.maxHeight = "";
  const { offsetWidth: width, offsetHeight: height } = sheet;
  const above = from.top - 14;
  const below = window.innerHeight - from.bottom - 14;
  const down = below >= height || below >= above;
  const room = Math.max(160, down ? below : above);
  sheet.style.maxHeight = `${room}px`;
  // Held at the edge beside the button, it can grow later without covering that.
  sheet.style.top = down ? `${from.bottom + 6}px` : "auto";
  sheet.style.bottom = down ? "auto" : `${window.innerHeight - from.top + 6}px`;
  const start = document.documentElement.dir === "rtl" ? from.right - width : from.left;
  // Without the scroll bar of the page, which would lie over the edge of the sheet.
  const wide = document.documentElement.clientWidth;
  sheet.style.left = `${Math.min(Math.max(8, start), Math.max(8, wide - width - 8))}px`;
}

/**
 * A button with a sheet that opens beside it. The browser's own popover does the closing, by
 * Escape and by a click elsewhere; here it only gets its place, and the arrow keys.
 */
export function Menu({ label, name, icon: Icon, kind = "plain", className = "", panelClass = "", caret = true, disabled, title, onNear, children }: {
  label: ReactNode;
  /** Said instead of the label when that is not text, or is too short. */
  name?: string;
  icon?: LucideIcon;
  kind?: "main" | "plain" | "quiet";
  className?: string;
  panelClass?: string;
  caret?: boolean;
  disabled?: boolean;
  title?: string;
  /** Somebody is about to press the button: time to fetch what the sheet will need. */
  onNear?: () => void;
  /** A function is only asked once the sheet opens, for contents that take some work. Links close the sheet by themselves. */
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = () => document.getElementById(id)?.hidePopover();

  useLayoutEffect(() => {
    if (!shown || !button.current || !panel.current) return;
    place(button.current, panel.current);
    panel.current.querySelector<HTMLElement>("a[href], button:not(:disabled), input")?.focus({ preventScroll: true });
  }, [shown]);

  // Within the app a link changes the page and leaves the rest as it is, the open sheet too.
  const follow = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest("a[href]")) close();
  };
  const press = (event: KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!by || !(event.target instanceof HTMLElement) || event.target.matches("input, select, textarea")) return;
    const stops = [...event.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)")];
    const at = stops.indexOf(event.target);
    if (!stops.length) return;
    event.preventDefault();
    stops[(at + by + stops.length) % stops.length].focus();
  };
  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        onPointerEnter={onNear}
        onFocus={onNear}
        // The second half of a double click would close what the first one has opened.
        onClick={(event) => {
          if (event.detail > 1) event.preventDefault();
        }}
        disabled={disabled}
        aria-label={name}
        title={title}
        className={`${s.button} ${s[kind]} ${className}`}
      >
        {Icon ? <Icon size={18} strokeWidth={2} aria-hidden="true" /> : null}
        <span className={s.label}>{label}</span>
        {caret ? <ChevronDown size={16} strokeWidth={2.25} aria-hidden="true" className={s.caret} /> : null}
      </button>
      <div ref={panel} id={id} popover="auto" className={`${s.menu} ${panelClass}`} data-placed={shown || undefined} onKeyDown={press} onClick={follow} onToggle={(event) => setShown(event.newState === "open")}>
        {typeof children === "function" ? (shown ? children(close) : null) : children}
      </div>
    </>
  );
}
