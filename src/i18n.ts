// The selected app dictionary is installed after hydration. Server rendering,
// tests, and workers that have not opted into a dictionary use English.
type Values = Record<string, string | number>;
export type Dictionary = Record<string, string>;
let words: Dictionary = Object.create(null);
let language = "en";
let rules: Intl.PluralRules | undefined;
let numbers: Intl.NumberFormat | undefined;
export function locale(): string {
  return language;
}
export function rtl(): boolean {
  return language === "ar" || language === "ur";
}
export function setDictionary(lang: string, dictionary: Dictionary) {
  language = lang;
  words = Object.assign(Object.create(null), dictionary);
  rules = undefined;
  numbers = undefined;
}
export function normalizeKey(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}
/** Numbers are quantities and look the way the language writes them. A port, a code or a year is passed as a text. */
function written(value: string | number): string {
  if (typeof value === "string") return value;
  numbers ??= new Intl.NumberFormat(language, { maximumFractionDigits: 20 });
  return numbers.format(value);
}
function interpolate(text: string, vars?: Values): string {
  return vars
    ? text.replace(/\{([a-zA-Z_0-9]+)\}/g, (token, key: string) =>
        Object.hasOwn(vars, key) ? written(vars[key]) : token,
      )
    : text;
}
function variant(value: string, category: string): string {
  if (!value.includes("||")) return value;
  const [base, ...parts] = value.split(
    /\|\|(?=(?:zero|one|two|few|many|other)=)/,
  );
  return (
    parts
      .find((part) => part.startsWith(category + "="))
      ?.slice(category.length + 1) || base
  );
}
/** Use only application-owned keys. Interpolated values are opaque, never looked up. */
export function t(key: string, vars?: Values): string {
  const translated = words[normalizeKey(key)];
  return interpolate(translated ? variant(translated, "other") : key, vars);
}
export function plural(
  n: number,
  one: string,
  other: string,
  vars?: Values,
): string {
  rules ??= new Intl.PluralRules(language);
  const category = rules.select(n);
  const key = category === "one" ? one : other;
  const value = words[normalizeKey(key)];
  return interpolate(
    value ? variant(value, category) : Math.abs(n) === 1 ? one : other,
    { ...vars, count: n },
  );
}
