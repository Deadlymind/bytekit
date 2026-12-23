import { InputError } from "./input-error";
/** Query string / form data to JSON, and back. */

import { type JsonNode, readJson, textOf } from "./json";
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
/** `named` as soon as one name does not follow on those before. Nothing but 0, 1, 2 and so on makes a list. */
type Node = Map<string, Node | Json> & { named?: boolean };

function put(node: Node, name: string, value: Node | Json): void {
  if (!node.has(name) && name !== String(node.size)) node.named = true;
  node.set(name, value);
}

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
  if (node.size && !node.named) return [...node.values()].map(toJson);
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
        if (existing === undefined) put(node, segment, convert(value));
        else if (existing instanceof Map && !existing.named) put(existing, String(existing.size), convert(value));
        else {
          // A repeated key becomes an array of its values.
          const list: Node = new Map();
          put(list, "0", existing);
          put(list, "1", convert(value));
          put(node, segment, list);
        }
      } else {
        let child = node.get(segment);
        if (!(child instanceof Map)) {
          // "a=1&a[b]=2": the plain value goes first, under an empty name.
          const plain = child;
          child = new Map() as Node;
          if (plain !== undefined) put(child, path[i + 1] === "" ? "0" : "", plain);
          put(node, segment, child);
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

/** One value of a query: the names that lead to it, and its text. The texts of a list with commas stand side by side. */
type Pair = { path: string[]; values: string[]; joined?: boolean };

const isNested = (node: JsonNode): boolean => node.type === "object" || node.type === "list";
/** A number stays as it was written. JSON.parse would round a long ID and turn 1.10 into 1.1. */
const plain = (node: JsonNode): string => (node.type === "text" ? textOf(node.raw) : "raw" in node && node.raw !== "null" ? node.raw : "");

function flatten(node: JsonNode, path: string[], style: ArrayStyle, out: Pair[]): void {
  if (node.type === "list") {
    if (style === "comma" && !node.items.some(isNested)) {
      if (node.items.length) out.push({ path, values: node.items.map(plain), joined: true });
      return;
    }
    node.items.forEach((item, index) => flatten(item, isNested(item) || style === "indices" || style === "comma" ? [...path, String(index)] : style === "brackets" ? [...path, ""] : path, style, out));
  } else if (node.type === "object") {
    // A name that is there twice counts once, with its last value, as in every program that reads JSON.
    for (const [key, value] of new Map<string, JsonNode>(node.entries.map((entry) => [entry.key, entry.value]))) flatten(value, [...path, key], style, out);
  } else out.push({ path, values: [plain(node)] });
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
  const { root } = readJson(json);
  if (root.type !== "object") throw new QueryJsonError("The JSON must be an object, such as {\"page\": 2}.");
  const pairs: Pair[] = [];
  flatten(root, [], style, pairs);
  const written = (text: string) => (encode ? urlEncode(text, "form") : text);
  // A comma inside a value is easier to read as it is. Between the values of a list it is what tells them apart.
  const value = ({ values, joined }: Pair) => (joined ? values.map(written).join(",") : written(values[0]).replace(/%2C/g, ","));
  return pairs.map((pair) => `${written(pair.path[0])}${pair.path.slice(1).map((name) => `[${written(name)}]`).join("")}=${value(pair)}`).join("&");
}
