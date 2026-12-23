import { practiceAuthority, sampleCertificate } from "../samples/certificates";
import type { Slug } from "../tools";
// What each tool remembers: the fields, what they may hold, and the sample a tool opens with.

export type Field<T> = { start: T; ok: (value: unknown) => value is T };

const text = (start: string): Field<string> => ({ start, ok: (value): value is string => typeof value === "string" });
const flag = (start: boolean): Field<boolean> => ({ start, ok: (value): value is boolean => typeof value === "boolean" });
const whole = (start: number, least: number, most: number): Field<number> => ({ start, ok: (value): value is number => typeof value === "number" && Number.isInteger(value) && value >= least && value <= most });
/** The first one is where the field starts. */
const one = <const T extends string>(start: T, ...others: T[]): Field<T> => {
  const all: string[] = [start, ...others];
  return { start, ok: (value): value is T => typeof value === "string" && all.includes(value) };
};

export const sampleToken =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjbGVyay0wMjkiLCJuYW1lIjoiTm9yYSBQdW5jaCIsInJvbGUiOiJjYXJkIHJlYWRlciIsImlhdCI6MTc2NzIyNTYwMCwiZXhwIjoyMDgyNzU4NDAwfQ.fg4-4HTjLkjaW5DVwjrgeQhSyPGeFt47mT5WO-SC0XY";
export const sampleSecret = "do-not-fold-spindle-or-mutilate";

export const FIELDS = {
  base64: {
    mode: one("encode", "decode"),
    input: text("Do not fold, spindle or mutilate."),
    urlSafe: flag(false),
    padding: flag(true),
    wrap: one("0", "64", "76"),
    dataUrl: flag(false),
  },
  "url-encode": { mode: one("encode", "decode"), variant: one("component", "strict", "uri", "form", "all"), plus: flag(false), input: text("cards & holes: 80 columns, 12 rows?") },
  "html-entities": { mode: one("encode", "decode"), scope: one("minimal", "non-ascii", "all"), named: flag(true), hex: flag(false), input: text(`<p title="Nora's card">Punched & sorted, 80 × 12 © 1928</p>`) },
  "unicode-escape": {
    mode: one("encode", "decode"),
    format: one("js", "es6", "python", "codepoints", "css", "utf8-escape", "utf8-hex", "utf16-hex"),
    decodeAs: one("escapes", "utf-8", "utf-16"),
    keepAscii: flag(true),
    lowercase: flag(false),
    input: text("Größe 洞 ✓ 👋"),
  },
  compress: {
    mode: one("pack", "unpack"),
    wrapper: one("gzip", "deflate", "deflate-raw"),
    show: one("base64", "hex"),
    input: text("Card 29: do not fold, spindle or mutilate.\nCard 30: do not fold, spindle or mutilate.\nCard 31: do not fold, spindle or mutilate.\nCard 32: do not fold, spindle or mutilate.\n"),
  },
  "url-parser": { input: text("https://cards.example:8443/drawer/nine/deck%201?sort=colour&hole=12&hole=1&utm_source=newsletter#card-29") },
  jwt: { token: text(sampleToken), secret: text(sampleSecret), secretEncoding: one("text", "base64", "hex") },
  "http-headers": {
    input: text(`HTTP/1.1 200 OK
Content-Type: text/html; charset=utf-8
Cache-Control: public, max-age=600, stale-while-revalidate=30
Set-Cookie: drawer=nine; Path=/; Secure; HttpOnly; SameSite=Lax
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; img-src * data:
Strict-Transport-Security: max-age=31536000; includeSubDomains`),
  },
  subnet: { input: text("10.29.80.12/22"), split: text("24"), other: text("") },
  "http-status": { query: text(""), family: one("all", "1", "2", "3", "4", "5") },
  "mime-types": { query: text(""), category: one("all", "text", "image", "audio", "video", "font", "application", "archive", "document", "code") },
  hash: { input: text("Do not fold, spindle or mutilate."), algorithm: one("SHA-256", "SHA-512", "SHA-384", "SHA-1", "MD5"), format: one("hex", "HEX", "base64"), hmac: flag(false), key: text(""), keyEncoding: one("text", "hex", "base64"), expected: text("") },
  uuid: {
    kind: one("uuid4", "uuid7", "ulid", "nanoid"),
    count: whole(5, 1, 1000),
    style: one("lower", "upper", "nodash", "braces", "urn"),
    size: whole(21, 2, 128),
    preset: one("default", "alphanumeric", "lowercase", "nolookalikes", "hex", "digits"),
    inspect: text("0199d6c1-7e00-7029-8080-123456789abc"),
  },
  certificate: { input: text(`${sampleCertificate}\n${practiceAuthority}`), host: text("") },
  timestamp: { input: text("1234567890"), unit: one("auto", "s", "ms", "us", "ns"), zone: text("local"), assumeUtc: flag(false) },
  "number-base": { base: one("10", "16", "2", "8", "custom"), text: text("1928"), custom: whole(36, 2, 36), uppercase: flag(false), grouped: flag(true), width: one("auto", "8", "16", "32", "64", "128", "256") },
  color: { text: text("#f6c9bd"), other: text("#1b2026") },
  "data-size": { input: text("1.5 GiB"), unit: text("MB") },
  duration: { input: text("2d 5h 30m"), unit: text("s") },
  json: {
    input: text(`{"deck":"Drawer nine","cards":[{"no":29,"stock":"salmon","holes":[12,1]},{"no":80,"stock":"manila","holes":[]}],"sorted":true,"weight":1.10}`),
    indent: one("2", "4", "tab", "none"),
    sort: flag(false),
  },
  "query-to-json": {
    mode: one("to-json", "to-query"),
    nested: flag(true),
    dots: flag(false),
    coerce: flag(false),
    style: one("brackets", "indices", "repeat", "comma"),
    encode: flag(true),
    input: text("deck=drawer+nine&hole[]=12&hole[]=1&reader[name]=Nora&reader[shift]=night&sorted=true"),
  },
  "string-escape": {
    mode: one("escape", "unescape"),
    target: one("json", "js-double", "js-single", "js-template", "sql", "sql-mysql", "shell-posix", "shell-ansi", "shell-double", "powershell", "cmd"),
    wrap: flag(true),
    input: text(`Nora said: "Don't fold it."\nC:\\decks\\nine\t29`),
  },
  "text-inspector": {
    text: text("Deck nine\u00a0is sorted.\r\nRead\u200b the card twice. \n\tKeep it dry.\n"),
    eol: one("keep", "lf", "crlf", "cr"),
    hidden: flag(false),
    trim: flag(false),
    bom: flag(false),
    final: flag(false),
  },
  chmod: { text: text("755"), file: text("punch.sh") },
  cron: { input: text("*/15 9-17 * * 1-5"), zone: one("local", "utc") },
} satisfies Record<Slug, Record<string, Field<string> | Field<boolean> | Field<number>>>;

type StateOf<F> = { [K in keyof F]: F[K] extends Field<infer T> ? T : never };
export type States = { [S in Slug]: StateOf<(typeof FIELDS)[S]> };
export type AnyState = Record<string, string | boolean | number>;

/** The field that a pasted or handed over text goes into. */
export const INPUT: { [S in Slug]: keyof States[S] & string } = {
  base64: "input",
  "url-encode": "input",
  "html-entities": "input",
  "unicode-escape": "input",
  compress: "input",
  "url-parser": "input",
  jwt: "token",
  "http-headers": "input",
  subnet: "input",
  "http-status": "query",
  "mime-types": "query",
  hash: "input",
  uuid: "inspect",
  certificate: "input",
  timestamp: "input",
  "number-base": "text",
  color: "text",
  "data-size": "input",
  duration: "input",
  json: "input",
  "query-to-json": "input",
  "string-escape": "input",
  "text-inspector": "text",
  chmod: "text",
  cron: "input",
};

/** Fields that are never written to this browser, whatever stands in them. */
export const SECRET: Partial<Record<Slug, string[]>> = { jwt: ["token", "secret"], hash: ["key"] };

export function startOf<S extends Slug>(slug: S): States[S] {
  return Object.fromEntries(Object.entries(FIELDS[slug]).map(([key, field]) => [key, field.start])) as States[S];
}

/** Takes what fits from something that was stored or handed over, and the sample for the rest. */
export function settle<S extends Slug>(slug: S, value: unknown, base: States[S] = startOf(slug)): States[S] {
  const given: Record<string, unknown> = typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return Object.fromEntries(Object.entries(FIELDS[slug]).map(([key, field]) => [key, Object.hasOwn(given, key) && field.ok(given[key]) ? given[key] : (base as AnyState)[key]])) as States[S];
}

/** Every text field empty, the options as they are. */
export function cleared<S extends Slug>(slug: S, state: States[S]): States[S] {
  const next: AnyState = { ...(state as AnyState) };
  for (const key of new Set([INPUT[slug], ...(EMPTIED[slug] ?? [])])) next[key] = "";
  return next as States[S];
}
const EMPTIED: Partial<Record<Slug, string[]>> = { jwt: ["secret"], hash: ["expected", "key"], certificate: ["host"], subnet: ["other"], chmod: ["file"], color: ["other"] };

export function sameState(a: object, b: object): boolean {
  const [first, second] = [a as AnyState, b as AnyState];
  return Object.keys(first).length === Object.keys(second).length && Object.keys(first).every((key) => first[key] === second[key]);
}

export const isSample = <S extends Slug>(slug: S, state: States[S]): boolean => (state as AnyState)[INPUT[slug]] === (startOf(slug) as AnyState)[INPUT[slug]];
