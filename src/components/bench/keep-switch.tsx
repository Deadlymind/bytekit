"use client";

import type { ReactNode } from "react";
import { Toggle } from "@/components/ui/fields";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { useLocale } from "@/use-locale";
import s from "./bench.module.css";
import { classicWork, clearWork, setKeep, useKeep } from "./store";

/** The switch that decides whether work outlives the page, and what that means right now. `children` says it while the switch is on. */
export function KeepSwitch({ refused, children }: { refused: boolean; children: ReactNode }) {
  useLocale();
  const keep = useKeep();
  const change = (on: boolean) => {
    if (!setKeep(on)) {
      toast.error(t("This browser does not store anything, so nothing can be kept."), { id: "keep" });
      return;
    }
    if (on) return;
    void clearWork().then((back) =>
      toast(classicWork().length ? t("What was kept here is deleted. The classic design still has what you typed there.") : t("What was kept in this browser is deleted."), {
        id: "keep",
        duration: 12_000,
        action: {
          label: t("Undo"),
          onClick: () => {
            setKeep(true);
            void back();
          },
        },
      }),
    );
  };
  return (
    <div className={s.keeping}>
      <p>{refused ? t("This browser does not store anything. Your text is gone when you close the page.") : keep ? children : t("Nothing you type is kept. It is gone when you close the page.")}</p>
      <Toggle label="Keep my work" checked={keep} onChange={change} />
    </div>
  );
}
