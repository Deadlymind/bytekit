import { InputError } from "./input-error";
/** URL encoding, decoding and parsing. */

export type UrlEncodeMode = "component" | "strict" | "uri" | "form" | "all";

/**
 * - `component`: `encodeURIComponent`, for a single value such as a query parameter.
 * - `strict`: like `component`, and `! ' ( ) *` as well, which RFC 3986 reserves and signatures want encoded.
 * - `uri`: `encodeURI`, which keeps the characters that give a URL its structure (`: / ? # & =`).
 * - `form`: `application/x-www-form-urlencoded`, as browsers send it: `+` for a space, and of the signs only `* - . _` stay.
 * - `all`: every byte as `%XX`, including letters and digits.
 */
export function urlEncode(text: string, mode: UrlEncodeMode = "component"): string {
  // Lone surrogates make encodeURIComponent throw; replace them the way TextEncoder would.
  const safe = text.toWellFormed ? text.toWellFormed() : text.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\uFFFD");
  switch (mode) {
    case "uri":
      return encodeURI(safe);
    case "form":
      return encodeURIComponent(safe)
        .replace(/[!'()~]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
        .replace(/%20/g, "+");
    case "all": {
      let out = "";
      for (const byte of new TextEncoder().encode(safe)) out += `%${byte.toString(16).toUpperCase().padStart(2, "0")}`;
      return out;
    }
    case "component":
      return encodeURIComponent(safe);
    case "strict":
      return encodeURIComponent(safe).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  }
}

export interface UrlDecodeResult {
  text: string;
  /** Number of `%` sequences that were not valid and were left as they were. */
  invalid: number;
}

/**
 * Decodes percent-encoding. Unlike `decodeURIComponent` this never throws: a `%` that is not followed
 * by two hex digits, or bytes that are not valid UTF-8, are left untouched and counted.
 */
export function urlDecode(text: string, options: { plusAsSpace?: boolean } = {}): UrlDecodeResult {
  const source = options.plusAsSpace ? text.replace(/\+/g, " ") : text;
  let invalid = 0;
  const out = source.replace(/(?:%[0-9a-fA-F]{2})+|%/g, (run) => {
    if (run === "%") {
      invalid++;
      return run;
    }
    const bytes = new Uint8Array(run.length / 3);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(run.slice(i * 3 + 1, i * 3 + 3), 16);
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      // Decode the valid parts and keep the bytes that are not UTF-8 as they were written.
      let piece = "";
      let i = 0;
      while (i < bytes.length) {
        let decoded: string | null = null;
        let used = 0;
        for (const length of [1, 2, 3, 4]) {
          if (i + length > bytes.length) break;
          try {
            decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(i, i + length));
            used = length;
            break;
          } catch {
            decoded = null;
          }
        }
        if (decoded !== null) {
          piece += decoded;
          i += used;
        } else {
          piece += run.slice(i * 3, i * 3 + 3);
          invalid++;
          i++;
        }
      }
      return piece;
    }
  });
  return { text: out, invalid };
}

export interface QueryParam {
  key: string;
  value: string;
  /** Written without an equals sign. */
  bare?: true;
}

/** Splits a query string (with or without the leading `?`) into decoded pairs, keeping order and duplicates. */
export function parseQuery(query: string): QueryParam[] {
  const text = query.replace(/^[?#]/, "");
  if (text === "") return [];
  return text
    .split("&")
    .filter((part) => part !== "")
    .map((part) => {
      const eq = part.indexOf("=");
      const rawKey = eq === -1 ? part : part.slice(0, eq);
      const rawValue = eq === -1 ? "" : part.slice(eq + 1);
      return {
        key: urlDecode(rawKey, { plusAsSpace: true }).text,
        value: urlDecode(rawValue, { plusAsSpace: true }).text,
        ...(eq === -1 ? { bare: true as const } : {}),
      };
    });
}

function encodeQueryPart(text: string): string {
  // Keep a few characters readable that are safe inside a query string.
  return urlEncode(text, "component").replace(/%20/g, "+").replace(/%2F/g, "/").replace(/%3A/g, ":").replace(/%40/g, "@").replace(/%2C/g, ",").replace(/%3B/g, ";");
}

export function buildQuery(params: QueryParam[]): string {
  return params
    .filter((p) => p.key !== "" || p.value !== "")
    .map((p) => (p.value === "" && p.bare ? encodeQueryPart(p.key) : `${encodeQueryPart(p.key)}=${encodeQueryPart(p.value)}`))
    .join("&");
}

export interface UrlParts {
  protocol: string;
  username: string;
  password: string;
  hostname: string;
  port: string;
  pathname: string;
  /** Query string without the leading `?`. */
  query: string;
  /** Fragment without the leading `#`. */
  hash: string;
}

export interface ParsedUrl extends UrlParts {
  href: string;
  origin: string;
  host: string;
  /** Port in use, including the scheme's default when none is written. */
  effectivePort: string;
  params: QueryParam[];
  pathSegments: string[];
  /** Hostname decoded from Punycode would need a table; this flags that it is an IDN. */
  isPunycode: boolean;
  /** True when a scheme was added because the input had none. */
  assumedScheme: boolean;
}

const DEFAULT_PORTS: Record<string, string> = { "http:": "80", "https:": "443", "ws:": "80", "wss:": "443", "ftp:": "21", "ssh:": "22", "sftp:": "22" };

export class UrlParseError extends InputError {}

export function parseUrl(input: string): ParsedUrl {
  const text = input.trim();
  if (text === "") throw new UrlParseError("Enter a URL to parse.");
  if (/^(?:\/(?!\/)|[?#])/.test(text)) throw new UrlParseError("This is a path without a host. Put the host in front, such as example.com/path.");
  let url: URL;
  let assumedScheme = false;
  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.\-]*:/.test(text) && !/^[^/:?#]+:\d+(?:[/?#]|$)/.test(text);
  try {
    if (hasScheme) {
      url = new URL(text);
    } else {
      url = new URL(text.startsWith("//") ? `https:${text}` : `https://${text}`);
      assumedScheme = true;
    }
  } catch {
    throw new UrlParseError("This is not a valid URL. Check for spaces, a missing host or a bad port.");
  }
  const query = url.search.replace(/^\?/, "");
  return {
    href: url.href,
    origin: url.origin === "null" ? "" : url.origin,
    protocol: url.protocol,
    username: safeDecode(url.username),
    password: safeDecode(url.password),
    hostname: url.hostname,
    host: url.host,
    port: url.port,
    effectivePort: url.port || DEFAULT_PORTS[url.protocol] || "",
    pathname: url.pathname,
    query,
    hash: url.hash.replace(/^#/, ""),
    params: parseQuery(query),
    pathSegments: url.pathname.split("/").filter((s) => s !== "").map(safeDecode),
    isPunycode: /(^|\.)xn--/i.test(url.hostname),
    assumedScheme,
  };
}

function safeDecode(text: string): string {
  return urlDecode(text).text;
}

/** An address in which one part was typed anew, written as a browser sends it. */
export function withPart(parts: UrlParts, key: keyof UrlParts, typed: string): string {
  const value = key === "protocol" ? typed.replace(/[:/\s]/g, "") : key === "pathname" || key === "hash" ? typed.replace(/\P{ASCII}+/gu, (letters) => urlEncode(letters, "component")) : typed;
  return buildUrl({ ...parts, [key]: value });
}

/** Rebuilds a URL from its parts. Parts are written as given, apart from the escaping a URL needs. */
export function buildUrl(parts: UrlParts): string {
  const protocol = parts.protocol.endsWith(":") || parts.protocol === "" ? parts.protocol : `${parts.protocol}:`;
  // mailto:, tel:, urn: and the like have no "//host" part.
  const hasAuthority = parts.hostname !== "" || parts.port !== "" || parts.username !== "" || parts.password !== "";
  let out = protocol === "" ? "" : hasAuthority || protocol === "file:" ? `${protocol}//` : protocol;
  if (parts.username !== "" || parts.password !== "") {
    out += urlEncode(parts.username, "component");
    if (parts.password !== "") out += `:${urlEncode(parts.password, "component")}`;
    out += "@";
  }
  out += parts.hostname;
  if (parts.port !== "") out += `:${parts.port}`;
  let path = parts.pathname;
  if (path !== "" && !path.startsWith("/") && (hasAuthority || protocol === "file:")) path = `/${path}`;
  out += path.replace(/[\s"<>`{}]/g, (c) => urlEncode(c, "all")).replace(/[?#]/g, (c) => urlEncode(c, "all"));
  if (parts.query !== "") out += `?${parts.query.replace(/#/g, "%23").replace(/ /g, "+")}`;
  if (parts.hash !== "") out += `#${parts.hash.replace(/[\s"<>`]/g, (c) => urlEncode(c, "all"))}`;
  return out;
}
