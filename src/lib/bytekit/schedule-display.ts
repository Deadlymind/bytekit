import { t } from "@/i18n";
import { describeCron, explainFields, usesDayOr, type CronExpression, type CronField } from "./cron";

/** What stands between two parts, and behind a name. */
const MARKS: Record<string, [string, string]> = { ar: ["؛ ", ": "], ur: ["؛ ", ": "], zh: ["；", "："], ja: ["；", "："], fr: ["\u202f; ", "\u00a0: "] };

/** Describe parsed fields, never the user's expression. English keeps the original prose.
 * Explicit field names avoid treating a step over day-of-month as a fixed day interval. */
export function describeSchedule(cron: CronExpression, lang: string) {
  const fields = explainFields(cron);
  if (lang === "en") return { fields, summary: describeCron(cron) };
  const weekday = new Intl.DateTimeFormat(lang, { weekday: "long", timeZone: "UTC" });
  const month = new Intl.DateTimeFormat(lang, { month: "long", timeZone: "UTC", calendar: "gregory" });
  const lists = new Intl.ListFormat(lang, { type: "conjunction" });
  const [between, behind] = MARKS[lang] ?? ["; ", ": "];
  const selected = [cron.minute, cron.hour, cron.dayOfMonth, cron.month, cron.dayOfWeek];
  if (cron.hasSeconds) selected.unshift(cron.second);
  function meaning(field: CronField): string {
    if (field.any) return t("any");
    const name = (n: number) => field.name === "dayOfWeek"
      ? weekday.format(Date.UTC(2023, 0, n + 1))
      : field.name === "month" ? month.format(Date.UTC(2023, n - 1, 1)) : n.toLocaleString(lang);
    return lists.format(field.parts.map(({ start, end, step }) => {
      const range = start === end ? name(start) : name(start) + "–" + name(end);
      return step > 1 ? t("{range} in steps of {step}", { range, step }) : range;
    }));
  }
  const rows = fields.map((row, i) => ({ ...row, label: t(row.label), meaning: meaning(selected[i]) }));
  const describe = (field: CronField) => {
    const row = rows[selected.indexOf(field)];
    return row.label + behind + row.meaning;
  };
  const parts: string[] = [];
  if (cron.minute.values.length === 1 && cron.hour.values.length === 1 && (!cron.hasSeconds || cron.second.values.length === 1)) {
    const clock = new Intl.DateTimeFormat(lang, { timeZone: "UTC", hour: "2-digit", minute: "2-digit", second: cron.hasSeconds ? "2-digit" : undefined, hourCycle: "h23" });
    const time = clock.format(Date.UTC(2023, 0, 1, cron.hour.values[0], cron.minute.values[0], cron.second.values[0]));
    parts.push(t("At {time}", { time }));
  } else {
    if (cron.hasSeconds) parts.push(describe(cron.second));
    parts.push(cron.minute.any ? t("every minute") : describe(cron.minute));
    if (!cron.hour.any) parts.push(describe(cron.hour));
  }
  const days = [cron.dayOfMonth, cron.dayOfWeek].filter(field => !field.any).map(describe);
  if (days.length) parts.push(new Intl.ListFormat(lang, { type: usesDayOr(cron) ? "disjunction" : "conjunction" }).format(days));
  if (!cron.month.any) parts.push(describe(cron.month));
  return { fields: rows, summary: parts.join(between) };
}
