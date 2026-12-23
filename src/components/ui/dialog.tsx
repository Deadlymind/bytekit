"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import s from "./ui.module.css";

/** A modal sheet: in the middle of a large window, from below on a phone. */
export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useLocale();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const outside = useRef(false);
  useEffect(() => {
    const element = dialog.current;
    if (open && !element?.open) {
      element?.showModal();
      // The browser would start at the button that closes it.
      const field = element?.querySelector<HTMLInputElement>('input[type="text"]');
      field?.focus();
      field?.select();
    }
    if (!open && element?.open) element.close();
  }, [open]);
  return (
    <dialog
      ref={dialog}
      className={s.dialog}
      data-wide={wide || undefined}
      aria-labelledby={id}
      onClose={onClose}
      onPointerDown={(event) => {
        outside.current = event.target === event.currentTarget;
      }}
      // A click beside the sheet closes it. Not the second half of the double click that opened it, and not
      // the end of a line that was drawn with the pointer to select some text.
      onClick={(event) => {
        if (outside.current && event.target === event.currentTarget && event.detail < 2) onClose();
      }}
    >
      {open ? (
        <div className={s.dialogInside}>
          <header>
            <h2 id={id}>{title}</h2>
            <button type="button" className={`${s.button} ${s.quiet} ${s.bare}`} aria-label={t("Close")} onClick={onClose}>
              <X size={20} aria-hidden="true" />
            </button>
          </header>
          {children}
        </div>
      ) : null}
    </dialog>
  );
}
