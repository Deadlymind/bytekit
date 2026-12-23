"use client";

import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/fields";
import { t } from "@/i18n";
import { LONGEST_NAME, tidyName } from "@/lib/bench/chains";
import { useLocale } from "@/use-locale";
import s from "./chains.module.css";

/** Asks for the name of a chain. An empty one becomes the suggestion again. */
export function NameDialog({ open, title, suggestion, does, children, onName, onClose }: { open: boolean; title: string; suggestion: string; /** What the button says. */ does: string; children?: ReactNode; onName: (name: string) => void; onClose: () => void }) {
  useLocale();
  const [typed, setTyped] = useState<string | null>(null);
  const close = () => {
    setTyped(null);
    onClose();
  };
  return (
    <Dialog open={open} onClose={close} title={t(title)}>
      <form
        className={s.naming}
        onSubmit={(event) => {
          event.preventDefault();
          onName(tidyName(typed ?? suggestion) || suggestion);
          close();
        }}
      >
        {children}
        <Field label="Name" type="text" value={typed ?? suggestion} maxLength={LONGEST_NAME} onChange={(event) => setTyped(event.target.value)} />
        <Button kind="main" type="submit">
          {t(does)}
        </Button>
      </form>
    </Dialog>
  );
}
