"use client";

import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { sweep } from "@/components/bench/lying";
import { changeChains, classicWork, clearWork, followClassic, forgetTools, type Saved, savedWork, useChains, useKeep, useRecent, useStars } from "@/components/bench/store";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { locale, t } from "@/i18n";
import { toast } from "@/kit";
import { datesIn } from "@/lib/dates";
import { getTool, type Slug } from "@/lib/tools";
import { useLocale } from "@/use-locale";
import s from "./pages.module.css";

/** What ByteKit has kept in this browser, looked up right now, and the button that removes it. */
export function StoredWork() {
  const lang = useLocale();
  const [found, setFound] = useState<{ here: Saved[]; classic: Slug[] } | null>(null);
  const [asking, setAsking] = useState(false);
  const chains = useChains();
  const stars = useStars();
  const recent = useRecent();
  const keep = useKeep();
  const look = useCallback(() => savedWork().then((here) => setFound({ here, classic: classicWork() })), []);
  useEffect(() => {
    followClassic();
    void look();
  }, [look]);

  const list = new Intl.ListFormat(lang);
  const names = (slugs: Slug[]) => list.format(slugs.map((slug) => t(getTool(slug).name)));
  const rows: { what: string; which: string }[] = [
    ...(found?.here ?? []).map(({ slug, at }) => ({ what: slug === "chain" ? t("A text for a chain") : t("A text for the tool {tool}", { tool: t(getTool(slug).name) }), which: t("kept on {date}", { date: new Date(at).toLocaleString(datesIn(lang), { dateStyle: "long", timeStyle: "short" }) }) })),
    ...(found?.classic.length ? [{ what: t("Texts in the classic design"), which: names(found.classic) }] : []),
    ...(chains.length ? [{ what: t("Your chains"), which: list.format(chains.map(({ name }) => name)) }] : []),
    ...(stars.length ? [{ what: t("Favourites"), which: names(stars) }] : []),
    ...(recent.length ? [{ what: t("Last used"), which: names(recent) }] : []),
  ];
  const clear = async () => {
    setAsking(false);
    const again = sweep();
    const back = await clearWork(true);
    const [had, tools] = [chains, forgetTools()];
    changeChains(() => []);
    await look();
    toast.success(t("Your saved work is gone from this browser."), {
      id: "stored",
      duration: 15_000,
      action: {
        label: t("Undo"),
        onClick: () => {
          again();
          tools();
          changeChains(() => had);
          void back().then(look);
        },
      },
    });
  };
  return (
    <section className={s.stored} aria-labelledby="stored-title">
      <h2 id="stored-title">{t("What is kept in this browser right now")}</h2>
      {!found ? (
        <p>{t("Looking…")}</p>
      ) : rows.length ? (
        <dl>
          {rows.map(({ what, which }) => (
            <div key={what}>
              <dt>{what}</dt>
              {/* Two hundred chains scroll in their own place, also with the arrow keys. */}
              <dd data-user-content="" tabIndex={which.length > 400 ? 0 : undefined}>
                <bdi>{which}</bdi>
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>{t("Nothing.")}</p>
      )}
      <p>{keep ? t("“Keep my work” is switched on, so new texts are kept as well.") : t("“Keep my work” is switched off, so nothing you type is kept.")}</p>
      <Button kind="main" icon={Trash2} disabled={!rows.length} title={rows.length ? undefined : t("There is nothing to clear")} onClick={() => setAsking(true)}>
        {t("Clear saved work")}
      </Button>
      <Dialog open={asking} onClose={() => setAsking(false)} title={t("Clear saved work?")}>
        <p>{t("This removes everything on the list from this browser: the texts of both designs, your chains, your favourites and the tools you used last.")}</p>
        <p className={s.ways}>
          <Button kind="main" onClick={() => void clear()}>
            {t("Clear saved work")}
          </Button>
          <Button kind="quiet" onClick={() => setAsking(false)}>
            {t("Keep it")}
          </Button>
        </p>
      </Dialog>
    </section>
  );
}

/** A date in the words of the language of the page. */
export function LastChanged({ date }: { date: string }) {
  useLocale();
  return <p className={s.small}>{t("Last changed on {date}.", { date: new Date(date).toLocaleDateString(datesIn(locale()), { dateStyle: "long", timeZone: "UTC" }) })}</p>;
}
