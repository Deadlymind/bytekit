import { InputError } from "./input-error";
/** String escaping for JSON, JavaScript, SQL and shells, and the reverse. */

export type EscapeTarget =
  | "json"
  | "js-single"
  | "js-double"
  | "js-template"
  | "sql"
  | "sql-mysql"
  | "shell-posix"
  | "shell-ansi"
  | "shell-double"
  | "powershell"
  | "cmd";

export interface EscapeTargetInfo {
  id: EscapeTarget;
  group: "JSON" | "JavaScript" | "SQL" | "Shell";
  label: string;
  hint: string;
}

export const ESCAPE_TARGETS: EscapeTargetInfo[] = [
  { id: "json", group: "JSON", label: "JSON string", hint: "Double quotes, backslash escapes and \\uXXXX for control characters." },
  { id: "js-double", group: "JavaScript", label: 'Double-quoted "…"', hint: "Also safe to paste inside a <script> tag: </script> is broken up." },
  { id: "js-single", group: "JavaScript", label: "Single-quoted '…'", hint: "Escapes single quotes, backslashes and line breaks." },
  { id: "js-template", group: "JavaScript", label: "Template literal `…`", hint: "Escapes backticks and ${ so nothing is interpolated." },
  { id: "sql", group: "SQL", label: "Standard SQL '…'", hint: "Doubles single quotes. Right for PostgreSQL, SQLite, SQL Server and Oracle." },
  { id: "sql-mysql", group: "SQL", label: "MySQL / MariaDB '…'", hint: "Backslash escapes as well as doubled quotes, for the default MySQL mode." },
  { id: "shell-posix", group: "Shell", label: "POSIX single quotes '…'", hint: "Works in sh, bash, zsh, dash and fish. Nothing inside is expanded." },
  { id: "shell-ansi", group: "Shell", label: "Bash ANSI-C $'…'", hint: "Keeps the string on one line by writing line breaks as \\n. bash, zsh and ksh." },
  { id: "shell-double", group: "Shell", label: 'Double quotes "…"', hint: "Escapes $, backticks, backslashes and double quotes." },
  { id: "powershell", group: "Shell", label: "PowerShell '…'", hint: "Single-quoted literal string: only the quote itself is doubled." },
  { id: "cmd", group: "Shell", label: "Windows cmd.exe", hint: "Caret-escapes the characters cmd treats specially. Percent signs are doubled for batch files." },
];

export class EscapeError extends InputError {}

const hex = (n: number, width: number) => n.toString(16).padStart(width, "0");

function escapeJs(text: string, quote: string): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const code = text.charCodeAt(i);
    switch (char) {
      case "\\":
        out += "\\\\";
        break;
      case "\n":
        out += "\\n";
        break;
      case "\r":
        out += "\\r";
        break;
      case "\t":
        out += "\\t";
        break;
      case "\b":
        out += "\\b";
        break;
      case "\f":
        out += "\\f";
        break;
      case "\v":
        out += "\\v";
        break;
      case "\u2028":
        out += "\\u2028";
        break;
      case "\u2029":
        out += "\\u2029";
        break;
      default:
        if (char === quote) out += `\\${char}`;
        else if (quote === "`" && char === "$" && text[i + 1] === "{") out += "\\$";
        else if (code === 0) out += /[0-9]/.test(text[i + 1] ?? "") ? "\\x00" : "\\0";
        else if (code < 32 || code === 127) out += `\\x${hex(code, 2)}`;
        else out += char;
    }
  }
  // Keep the result safe inside an inline <script> element.
  return out.replace(/<\/(script)/gi, "<\\/$1").replace(/<!--/g, "<\\!--");
}

function escapeAnsiC(text: string): string {
  let out = "";
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (char === "\\") out += "\\\\";
    else if (char === "'") out += "\\'";
    else if (char === "\n") out += "\\n";
    else if (char === "\r") out += "\\r";
    else if (char === "\t") out += "\\t";
    else if (code === 27) out += "\\e";
    else if (code < 32 || code === 127) out += `\\x${hex(code, 2)}`;
    else out += char;
  }
  return out;
}

function failOnNul(text: string, where: string) {
  if (text.includes("\0")) throw new EscapeError("{where} cannot hold a NUL character. Remove it or use a different format.", { where });
}

/**
 * Escapes `text` for the target. With `wrap` (the default) the result includes its surrounding quotes
 * and can be pasted as it is; without it you get only the escaped contents.
 */
export function escapeString(text: string, target: EscapeTarget, wrap = true): string {
  switch (target) {
    case "json": {
      const quoted = JSON.stringify(text.toWellFormed ? text.toWellFormed() : text);
      return wrap ? quoted : quoted.slice(1, -1);
    }
    case "js-double": {
      const body = escapeJs(text, '"');
      return wrap ? `"${body}"` : body;
    }
    case "js-single": {
      const body = escapeJs(text, "'");
      return wrap ? `'${body}'` : body;
    }
    case "js-template": {
      const body = escapeJs(text, "`");
      return wrap ? `\`${body}\`` : body;
    }
    case "sql": {
      failOnNul(text, "A standard SQL string");
      const body = text.replace(/'/g, "''");
      return wrap ? `'${body}'` : body;
    }
    case "sql-mysql": {
      const body = text.replace(/[\0\b\t\n\r\x1a"'\\]/g, (c) => {
        switch (c) {
          case "\0":
            return "\\0";
          case "\b":
            return "\\b";
          case "\t":
            return "\\t";
          case "\n":
            return "\\n";
          case "\r":
            return "\\r";
          case "\x1a":
            return "\\Z";
          case "'":
            return "''";
          default:
            return `\\${c}`;
        }
      });
      return wrap ? `'${body}'` : body;
    }
    case "shell-posix": {
      failOnNul(text, "A shell argument");
      const body = text.replace(/'/g, "'\\''");
      return wrap ? `'${body}'` : body;
    }
    case "shell-ansi": {
      failOnNul(text, "A shell argument");
      const body = escapeAnsiC(text);
      return wrap ? `$'${body}'` : body;
    }
    case "shell-double": {
      failOnNul(text, "A shell argument");
      const body = text.replace(/[$`"\\]/g, "\\$&");
      return wrap ? `"${body}"` : body;
    }
    case "powershell": {
      const body = text.replace(/['\u2018\u2019\u201a\u201b]/g, "$&$&");
      return wrap ? `'${body}'` : body;
    }
    case "cmd": {
      if (/[\r\n]/.test(text)) throw new EscapeError("cmd.exe has no way to escape a line break inside an argument.");
      const body = text.replace(/[\^&|<>()"!]/g, "^$&").replace(/%/g, "%%");
      return body;
    }
  }
}

function stripWrap(text: string, open: string, close = open): string {
  const t = text.trim();
  return t.length >= open.length + close.length && t.startsWith(open) && t.endsWith(close) ? t.slice(open.length, t.length - close.length) : text;
}

function unescapeBackslashes(text: string, extra: Record<string, string> = {}): string {
  const simple: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", ...extra };
  return text.replace(/\\(u\{[0-9a-fA-F]{1,6}\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[0-3][0-7]{0,2}|[4-7][0-7]?|\r\n|[\s\S])/g, (match, body: string) => {
    // \0, \033, \101: octal, as in bash $'…' and in non-strict JavaScript strings.
    if (/^[0-7]+$/.test(body)) return String.fromCharCode(parseInt(body, 8));
    if (body[0] === "u" && body.length > 1) {
      const code = parseInt(body.replace(/[u{}]/g, ""), 16);
      return code > 0x10ffff ? match : String.fromCodePoint(code);
    }
    if (body[0] === "x" && body.length === 3) return String.fromCharCode(parseInt(body.slice(1), 16));
    if (body === "\n" || body === "\r\n") return ""; // line continuation
    return simple[body] ?? body;
  });
}

/** Reverses {@link escapeString}. Surrounding quotes are optional. */
export function unescapeString(text: string, target: EscapeTarget): string {
  switch (target) {
    case "json": {
      const trimmed = text.trim();
      const candidate = trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2 ? trimmed : `"${text.replace(/(?<!\\)((?:\\\\)*)"/g, '$1\\"')}"`;
      try {
        const value: unknown = JSON.parse(candidate);
        if (typeof value !== "string") throw new Error("not a string");
        return value;
      } catch {
        throw new EscapeError("This is not a valid JSON string. Check for a lone backslash, a bad \\u escape or a raw line break.");
      }
    }
    case "js-double":
      return unescapeBackslashes(stripWrap(text, '"'));
    case "js-single":
      return unescapeBackslashes(stripWrap(text, "'"));
    case "js-template":
      return unescapeBackslashes(stripWrap(text, "`"));
    case "sql":
      return stripWrap(text, "'").replace(/''/g, "'");
    case "sql-mysql":
      return stripWrap(text, "'")
        .replace(/''/g, "'")
        .replace(/\\([\s\S])/g, (_, c: string) => ({ "0": "\0", b: "\b", t: "\t", n: "\n", r: "\r", Z: "\x1a" })[c] ?? c);
    case "shell-posix":
      return stripWrap(text, "'").replace(/'\\''/g, "'").replace(/'"'"'/g, "'");
    case "shell-ansi":
      return unescapeBackslashes(stripWrap(text, "$'", "'"), { a: "\x07", e: "\x1b", E: "\x1b" });
    case "shell-double":
      return stripWrap(text, '"').replace(/\\([$`"\\\n])/g, (_, c: string) => (c === "\n" ? "" : c));
    case "powershell":
      return stripWrap(text, "'").replace(/(['\u2018\u2019\u201a\u201b])\1/g, "$1");
    case "cmd":
      return text.replace(/\^([\s\S])/g, "$1").replace(/%%/g, "%");
  }
}
