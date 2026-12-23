// What can be chosen from. The settings show these lists on every page, so they stand apart from the engines that use them.

export type HashAlgorithm = "MD5" | "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512";
export const HASH_ALGORITHMS: HashAlgorithm[] = ["MD5", "SHA-1", "SHA-256", "SHA-384", "SHA-512"];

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

export type UnicodeFormat = "js" | "es6" | "python" | "codepoints" | "css" | "utf8-escape" | "utf8-hex" | "utf16-hex";

export const UNICODE_FORMATS: { id: UnicodeFormat; label: string; example: string }[] = [
  { id: "js", label: "\\uXXXX (JavaScript, JSON, Java, C#)", example: "\\u2713" },
  { id: "es6", label: "\\u{X} (ES2015+, Rust, Swift)", example: "\\u{1F600}" },
  { id: "python", label: "\\uXXXX / \\UXXXXXXXX (Python, C)", example: "\\U0001F600" },
  { id: "codepoints", label: "U+XXXX code points", example: "U+2713" },
  { id: "css", label: "CSS escapes", example: "\\2713 " },
  { id: "utf8-escape", label: "\\xXX UTF-8 bytes", example: "\\xE2\\x9C\\x93" },
  { id: "utf8-hex", label: "UTF-8 bytes as hex", example: "e2 9c 93" },
  { id: "utf16-hex", label: "UTF-16 code units as hex", example: "d83d de00" },
];

export const NANOID_ALPHABET = "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict";
export const NANOID_PRESETS: { id: string; label: string; alphabet: string }[] = [
  { id: "default", label: "URL-safe (A–Z a–z 0–9 _ -)", alphabet: NANOID_ALPHABET },
  { id: "alphanumeric", label: "Letters and digits", alphabet: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz" },
  { id: "lowercase", label: "Lowercase and digits", alphabet: "0123456789abcdefghijklmnopqrstuvwxyz" },
  { id: "nolookalikes", label: "No lookalikes", alphabet: "346789ABCDEFGHJKLMNPQRTUVWXYabcdefghijkmnpqrtwxyz" },
  { id: "hex", label: "Hex", alphabet: "0123456789abcdef" },
  { id: "digits", label: "Digits", alphabet: "0123456789" },
];

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

export const COMMON_TIME_ZONES = [
  "UTC",
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "America/Sao_Paulo",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Africa/Cairo",
  "Africa/Johannesburg",
  "Europe/Moscow",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Bangkok",
  "Asia/Shanghai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Pacific/Auckland",
];

export interface SizeUnit {
  id: string;
  label: string;
  /** Size of one unit in bits. */
  bits: number;
  system: "base" | "si" | "iec" | "si-bit" | "iec-bit";
}

export const SIZE_UNITS: SizeUnit[] = [
  { id: "bit", label: "bits", bits: 1, system: "base" },
  { id: "B", label: "bytes", bits: 8, system: "base" },
  { id: "kB", label: "kilobytes", bits: 8e3, system: "si" },
  { id: "MB", label: "megabytes", bits: 8e6, system: "si" },
  { id: "GB", label: "gigabytes", bits: 8e9, system: "si" },
  { id: "TB", label: "terabytes", bits: 8e12, system: "si" },
  { id: "PB", label: "petabytes", bits: 8e15, system: "si" },
  { id: "KiB", label: "kibibytes", bits: 8 * 2 ** 10, system: "iec" },
  { id: "MiB", label: "mebibytes", bits: 8 * 2 ** 20, system: "iec" },
  { id: "GiB", label: "gibibytes", bits: 8 * 2 ** 30, system: "iec" },
  { id: "TiB", label: "tebibytes", bits: 8 * 2 ** 40, system: "iec" },
  { id: "PiB", label: "pebibytes", bits: 8 * 2 ** 50, system: "iec" },
  { id: "kbit", label: "kilobits", bits: 1e3, system: "si-bit" },
  { id: "Mbit", label: "megabits", bits: 1e6, system: "si-bit" },
  { id: "Gbit", label: "gigabits", bits: 1e9, system: "si-bit" },
  { id: "Kibit", label: "kibibits", bits: 2 ** 10, system: "iec-bit" },
  { id: "Mibit", label: "mebibits", bits: 2 ** 20, system: "iec-bit" },
  { id: "Gibit", label: "gibibits", bits: 2 ** 30, system: "iec-bit" },
];

export interface DurationUnit {
  id: string;
  label: string;
  /** Length in nanoseconds. */
  ns: number;
}

export const DURATION_UNITS: DurationUnit[] = [
  { id: "ns", label: "nanoseconds", ns: 1 },
  { id: "us", label: "microseconds", ns: 1e3 },
  { id: "ms", label: "milliseconds", ns: 1e6 },
  { id: "s", label: "seconds", ns: 1e9 },
  { id: "min", label: "minutes", ns: 60e9 },
  { id: "h", label: "hours", ns: 3600e9 },
  { id: "d", label: "days", ns: 86400e9 },
  { id: "w", label: "weeks", ns: 604800e9 },
  { id: "mo", label: "months (30.44 days)", ns: 2629746e9 },
  { id: "y", label: "years (365.2425 days)", ns: 31556952e9 },
];
