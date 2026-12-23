import { InputError } from "./input-error";
/** Query string / form data to JSON, and back. */

import { readJson } from "./json";
import { parseQuery, urlEncode, type QueryParam } from "./url";

export interface QueryToJsonOptions {
  /** Turn `user[name]=a` and `tags[]=x` into nested objects and arrays. Otherwise keys are kept as written. */
  nested?: boolean;
  /** Also split keys on dots: `user.name=a`. Only used together with `nested`. */
  dots?: boolean;
  /** Turn `true`, `false`, `null` and numbers into JSON values instead of strings. */
  coerce?: boolean;
}

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type Node = Map<string, Node | Json> & { isList?: boolean };

/**
 * Splits raw input into key/value pairs. Understands a query string, a whole URL (the part after `?`),
 * a URL-encoded body, and the `key: value` lines that browser dev tools show for form data.
 */
export function splitPairs(input: string): QueryParam[] {
  let text = input.trim();
  if (text === "") return [];
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  const looksLikeLines = lines.length > 1 && !text.includes("&") && lines.every((l) => /^[^=:]+[:=]/.test(l.trim()) || !/[=&]/.test(l));
  if (looksLikeLines) {
    return lines.map((line) => {
      const trimmed = line.trim();
      const colon = trimmed.indexOf(":");
      const eq = trimmed.indexOf("=");
      // Dev tools print "key: value"; .env style prints "key=value". Use whichever separator comes first.
      const useColon = colon !== -1 && (eq === -1 || colon < eq);
      const at = useColon ? colon : eq;
      if (at === -1) return { key: trimmed, value: "" };
      return { key: trimmed.slice(0, at).trim(), value: trimmed.slice(at + 1).trim() };
    });
  }
  text = text.replace(/\r?\n/g, "");
  const hash = text.indexOf("#");
  const question = text.indexOf("?");
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) || (question !== -1 && !text.slice(0, question).includes("="))) {
    if (question === -1) return [];
    text = text.slice(question + 1, hash > question ? hash : undefined);
  } else if (text.startsWith("?")) {
    text = text.slice(1);
  }
  return parseQuery(text);
}

function coerceValue(value: string): Json {
  if (value === "true") return true;
  if (value === "false") return false;
  if (value === "null") return null;
  // Only plain decimal numbers that survive a round trip; "007", "1e5" and long IDs stay strings.
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(value)) {
    const n = Number(value);
    if (Number.isFinite(n) && String(n) === value) return n;
  }
  return value;
}

/** `a[b][]` → ["a", "b", ""]; with dots, `a.b[0]` → ["a", "b", "0"]. */
export function keyPath(key: string, dots: boolean): string[] {
  const firstBracket = key.indexOf("[");
  if (firstBracket <= 0 || !key.endsWith("]")) return dots && key.includes(".") ? key.split(".") : [key];
  const head = key.slice(0, firstBracket);
  const rest = key.slice(firstBracket);
  if (!/^(\[[^\[\]]*\])+$/.test(rest)) return [key];
  const inner = rest.slice(1, -1).split("][");
  return [...(dots ? head.split(".") : [head]), ...inner];
}

function toJson(node: Node | Json): Json {
  if (!(node instanceof Map)) return node;
  const keys = [...node.keys()];
  const isArray = keys.length > 0 && keys.every((k, i) => k === String(i));
  if (isArray) return keys.map((k) => toJson(node.get(k)!));
  const out: { [key: string]: Json } = {};
  for (const [k, v] of node) {
    // defineProperty so that a key such as "__proto__" becomes an ordinary property.
    Object.defineProperty(out, k, { value: toJson(v), enumerable: true, writable: true, configurable: true });
  }
  return out;
}

export function pairsToJson(pairs: QueryParam[], options: QueryToJsonOptions = {}): Json {
  const root: Node = new Map();
  const convert = (v: string): Json => (options.coerce ? coerceValue(v) : v);
  for (const { key, value } of pairs) {
    const path = options.nested ? keyPath(key, options.dots ?? false) : [key];
    let node = root;
    for (let i = 0; i < path.length; i++) {
      const last = i === path.length - 1;
      let segment = path[i];
      if (segment === "" && i > 0) segment = String(node.size); // "[]" appends
      if (last) {
        const existing = node.get(segment);
        if (existing === undefined) node.set(segment, convert(value));
        else if (existing instanceof Map && [...existing.keys()].every((k, n) => k === String(n))) existing.set(String(existing.size), convert(value));
        else {
          // A repeated key becomes an array of its values.
          const list: Node = new Map();
          list.set("0", existing);
          list.set("1", convert(value));
          node.set(segment, list);
        }
      } else {
        let child = node.get(segment);
        if (!(child instanceof Map)) {
          // "a=1&a[b]=2": the plain value goes first, under an empty name.
          const plain = child;
          child = new Map() as Node;
          if (plain !== undefined) child.set(path[i + 1] === "" ? "0" : "", plain);
          node.set(segment, child);
        }
        node = child;
      }
    }
  }
  return toJson(root);
}

export function queryToJson(input: string, options: QueryToJsonOptions = {}): { json: string; count: number } {
  const pairs = splitPairs(input);
  return { json: JSON.stringify(pairsToJson(pairs, options), null, 2), count: pairs.length };
}

export type ArrayStyle = "brackets" | "indices" | "repeat" | "comma";

export class QueryJsonError extends InputError {}

function flatten(value: Json, prefix: string, style: ArrayStyle, out: QueryParam[]) {
  if (Array.isArray(value)) {
    if (style === "comma" && value.every((v) => v === null || typeof v !== "object")) {
      out.push({ key: prefix, value: value.map((v) => (v === null ? "" : String(v))).join(",") });
      return;
    }
    value.forEach((item, i) => {
      const nested = item !== null && typeof item === "object";
      const key = style === "repeat" && !nested ? prefix : style === "brackets" && !nested ? `${prefix}[]` : `${prefix}[${i}]`;
      flatten(item, key, style, out);
    });
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) flatten(v, prefix === "" ? k : `${prefix}[${k}]`, style, out);
    return;
  }
  out.push({ key: prefix, value: value === null ? "" : String(value) });
}

/** Lists and objects without anything in them, which a query string has no way to write. */
export function emptyParts(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object") return [];
  const entries = Object.entries(value);
  if (!entries.length) return prefix ? [prefix] : [];
  return entries.flatMap(([key, inner]) => emptyParts(inner, prefix ? `${prefix}[${key}]` : key));
}

/** Turns a JSON object into a query string. Nested objects use bracket keys: `user[name]=a`. */
export function jsonToQuery(json: string, style: ArrayStyle = "brackets", encode = true): string {
  let value: Json;
  try {
    // Integers past 2^53 would lose digits as numbers; keep them as the text that was written.
    const reviver = (_key: string, v: unknown, context?: { source?: string }) =>
      typeof v === "number" && !Number.isSafeInteger(v) && context?.source && /^-?\d+$/.test(context.source) ? context.source : v;
    value = JSON.parse(json, reviver as (key: string, value: unknown) => unknown) as Json;
  } catch {
    readJson(json); // Says where it is broken.
    throw new QueryJsonError("This is not valid JSON.");
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new QueryJsonError("The JSON must be an object, such as {\"page\": 2}.");
  const pairs: QueryParam[] = [];
  flatten(value, "", style, pairs);
  const enc = (text: string) => (encode ? urlEncode(text, "form").replace(/%5B/g, "[").replace(/%5D/g, "]").replace(/%2C/g, ",") : text);
  return pairs.map((p) => `${enc(p.key)}=${enc(p.value)}`).join("&");
}
