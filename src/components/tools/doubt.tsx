"use client";

import { Remark } from "@/components/bench/parts";
import { t } from "@/i18n";
import type { ReadNumber } from "@/lib/bytekit/number";
import { useLocale } from "@/use-locale";

/** Says so when a number such as 1,500 could mean two things. */
export function Doubt({ of }: { of: ReadNumber["doubt"] }) {
  useLocale();
  return of ? <Remark level="warn">{t("The number is read as {read}. In some countries it would mean {other}.", of)}</Remark> : null;
}
