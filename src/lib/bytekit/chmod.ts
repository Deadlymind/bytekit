import { InputError } from "./input-error";
/** Unix file permission maths: octal, symbolic and a plain-language reading. */

export const SETUID = 0o4000;
export const SETGID = 0o2000;
export const STICKY = 0o1000;

export type PermissionClass = "owner" | "group" | "other";
export type PermissionBit = "read" | "write" | "execute";

export const CLASSES: PermissionClass[] = ["owner", "group", "other"];
export const BITS: PermissionBit[] = ["read", "write", "execute"];

const CLASS_SHIFT: Record<PermissionClass, number> = { owner: 6, group: 3, other: 0 };
const BIT_VALUE: Record<PermissionBit, number> = { read: 4, write: 2, execute: 1 };

export function hasBit(mode: number, who: PermissionClass, bit: PermissionBit): boolean {
  return (mode & (BIT_VALUE[bit] << CLASS_SHIFT[who])) !== 0;
}

export function setBit(mode: number, who: PermissionClass, bit: PermissionBit, on: boolean): number {
  const mask = BIT_VALUE[bit] << CLASS_SHIFT[who];
  return on ? mode | mask : mode & ~mask;
}

export class ChmodParseError extends InputError {}

/** `755` or `4755`. The special digit is only written when it is not zero, unless `always4` is set. */
export function toOctal(mode: number, always4 = false): string {
  const text = (mode & 0o7777).toString(8);
  return always4 || mode & 0o7000 ? text.padStart(4, "0") : text.padStart(3, "0");
}

/** The nine-character form `ls -l` prints, for example `rwxr-sr-t`. */
export function toSymbolic(mode: number): string {
  let out = "";
  for (const who of CLASSES) {
    out += hasBit(mode, who, "read") ? "r" : "-";
    out += hasBit(mode, who, "write") ? "w" : "-";
    const x = hasBit(mode, who, "execute");
    const special = who === "owner" ? mode & SETUID : who === "group" ? mode & SETGID : mode & STICKY;
    if (special) out += who === "other" ? (x ? "t" : "T") : x ? "s" : "S";
    else out += x ? "x" : "-";
  }
  return out;
}

function parseSymbolicString(text: string): number | null {
  // Optional file type character first, as in "-rwxr-xr-x" or "drwxr-xr-x".
  const body = text.length === 10 ? text.slice(1) : text;
  if (body.length !== 9 || !/^([r-][w-][xsS-]){2}[r-][w-][xtT-]$/.test(body)) return null;
  let mode = 0;
  CLASSES.forEach((who, i) => {
    const [r, w, x] = body.slice(i * 3, i * 3 + 3);
    if (r === "r") mode = setBit(mode, who, "read", true);
    if (w === "w") mode = setBit(mode, who, "write", true);
    if (x === "x" || x === "s" || x === "t") mode = setBit(mode, who, "execute", true);
    if (x === "s" || x === "S") mode |= who === "owner" ? SETUID : SETGID;
    if (x === "t" || x === "T") mode |= STICKY;
  });
  return mode;
}

/** Applies clauses such as `u=rwx,g=rx,o=` or `a+x,go-w` to a starting mode. */
export function applyClauses(clauses: string, start = 0): number {
  let mode = start;
  for (const clause of clauses.split(",")) {
    const match = /^([ugoa]*)([+\-=])([rwxXst]*)$/.exec(clause.trim());
    if (!match) throw new ChmodParseError("“{clause}” is not a valid clause. Use forms such as u+x, go-w or a=r.", { clause: clause.trim() });
    const whoLetters = match[1] === "" || match[1].includes("a") ? "ugo" : match[1];
    const op = match[2];
    const perms = match[3];
    for (const letter of whoLetters) {
      const who: PermissionClass = letter === "u" ? "owner" : letter === "g" ? "group" : "other";
      let mask = 0;
      if (perms.includes("r")) mask |= 4 << CLASS_SHIFT[who];
      if (perms.includes("w")) mask |= 2 << CLASS_SHIFT[who];
      if (perms.includes("x")) mask |= 1 << CLASS_SHIFT[who];
      if (perms.includes("X") && (mode & 0o111) !== 0) mask |= 1 << CLASS_SHIFT[who];
      if (perms.includes("s") && who === "owner") mask |= SETUID;
      if (perms.includes("s") && who === "group") mask |= SETGID;
      if (perms.includes("t")) mask |= STICKY;
      if (op === "+") mode |= mask;
      else if (op === "-") mode &= ~mask;
      else {
        const clear = (7 << CLASS_SHIFT[who]) | (who === "owner" ? SETUID : who === "group" ? SETGID : 0);
        mode = (mode & ~clear) | mask;
      }
    }
  }
  return mode & 0o7777;
}

/** Reads `755`, `0644`, `4755`, `rwxr-xr-x`, `-rw-r--r--` or `u=rwx,go=rx`. */
export function parseMode(input: string): number {
  const text = input.trim();
  if (text === "") throw new ChmodParseError("Enter a mode such as 755 or rwxr-xr-x.");
  if (/^(0o)?[0-7]{1,4}$/.test(text)) return parseInt(text.replace(/^0o/, ""), 8);
  if (/^\d+$/.test(text)) throw new ChmodParseError("Octal digits go from 0 to 7, and a mode has at most four of them.");
  const symbolic = parseSymbolicString(text);
  if (symbolic !== null) return symbolic;
  if (/[+\-=]/.test(text) && /^[ugoa]*[+\-=]/.test(text)) return applyClauses(text, 0);
  throw new ChmodParseError("Could not read that mode. Try 755, rwxr-xr-x or u=rwx,go=rx.");
}

/** The `u=rwx,g=rx,o=rx` form, which sets the mode exactly whatever it was before. */
export function toClauses(mode: number): string {
  const part = (who: PermissionClass, letter: string) => {
    let perms = "";
    if (hasBit(mode, who, "read")) perms += "r";
    if (hasBit(mode, who, "write")) perms += "w";
    if (hasBit(mode, who, "execute")) perms += "x";
    if (who === "owner" && mode & SETUID) perms += "s";
    if (who === "group" && mode & SETGID) perms += "s";
    if (who === "other" && mode & STICKY) perms += "t";
    return `${letter}=${perms}`;
  };
  return [part("owner", "u"), part("group", "g"), part("other", "o")].join(",");
}

type PermissionFormatter = (rights: string[]) => string;

function listPermissions(mode: number, who: PermissionClass, format?: PermissionFormatter): string {
  const names: string[] = [];
  if (hasBit(mode, who, "read")) names.push("read");
  if (hasBit(mode, who, "write")) names.push("write");
  if (hasBit(mode, who, "execute")) names.push("execute");
  if (names.length === 0) return "no access";
  if (format) return format(names);
  if (names.length === 1) return `${names[0]} only`;
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export interface ModeDescription {
  lines: { who: string; text: string }[];
  special: string[];
  warnings: string[];
  /** The umask that would produce this mode for a new file (from 666) and a new directory (from 777). */
  umask: string;
}

export function describeMode(mode: number, format?: PermissionFormatter): ModeDescription {
  const lines = [
    { who: "Owner", text: listPermissions(mode, "owner", format) },
    { who: "Group", text: listPermissions(mode, "group", format) },
    { who: "Others", text: listPermissions(mode, "other", format) },
  ];
  const special: string[] = [];
  if (mode & SETUID) special.push("setuid: a program runs with the file owner's rights.");
  if (mode & SETGID) special.push("setgid: a program runs with the group's rights; new files in a directory inherit its group.");
  if (mode & STICKY) special.push("sticky: in a directory, only a file's owner (or root) may delete or rename it, as in /tmp.");
  const warnings: string[] = [];
  if (hasBit(mode, "other", "write")) warnings.push("Anyone on the system can modify this.");
  if ((mode & 0o777) === 0o777) warnings.push("777 gives everyone full access. It is rarely the right fix.");
  if (mode & SETUID && hasBit(mode, "other", "write")) warnings.push("A world-writable setuid file is a serious security hole.");
  if (!hasBit(mode, "owner", "read") && !hasBit(mode, "owner", "write")) warnings.push("The owner cannot read or write this (though they can change the mode back).");
  if ((mode & 0o077) === 0 && (mode & 0o700) !== 0) {
    // Private modes are worth pointing out as the right choice for keys.
    special.push("Private to the owner, as SSH requires for key files.");
  }
  return { lines, special, warnings, umask: ((~mode) & 0o777).toString(8).padStart(3, "0") };
}

/** A file name for a shell. A leading ~/ and stars keep their meaning, everything else is taken literally. */
export function shellPath(name: string): string {
  const path = name.startsWith("-") ? `./${name}` : name;
  const home = /^~[\w-]*\//.exec(path)?.[0] ?? "";
  const quoted = (part: string) => (part === "" || /^[\w./:@%+=,-]+$/.test(part) ? part : `'${part.replaceAll("'", "'\\''")}'`);
  return home + path.slice(home.length).split("*").map(quoted).join("*");
}

export const COMMON_MODES: { mode: number; label: string }[] = [
  { mode: 0o644, label: "Regular file: owner writes, everyone reads" },
  { mode: 0o755, label: "Directory or program: owner writes, everyone reads and runs" },
  { mode: 0o600, label: "Private file, such as an SSH private key" },
  { mode: 0o700, label: "Private directory, such as ~/.ssh" },
  { mode: 0o664, label: "Group-editable file" },
  { mode: 0o775, label: "Group-editable directory" },
  { mode: 0o400, label: "Read-only for the owner, such as a .pem key" },
  { mode: 0o444, label: "Read-only for everyone" },
  { mode: 0o750, label: "Owner full, group reads and runs, others nothing" },
  { mode: 0o2775, label: "Shared directory that keeps its group (setgid)" },
  { mode: 0o1777, label: "World-writable with sticky bit, like /tmp" },
  { mode: 0o4755, label: "setuid program, like passwd" },
];
