import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { describeMode, toClauses, toOctal, toSymbolic } from "./chmod";

// GNU chmod, stat and umask say what a mode really does. Windows has none of them, macOS has others.
const linux = process.platform === "linux";

/** What the script prints, line by line, in an empty folder of its own. */
function shell(script: string, lines: string[]): string[] {
  const folder = mkdtempSync(join(tmpdir(), "chmod-"));
  try {
    return execFileSync("bash", ["-c", script], { cwd: folder, input: `${lines.join("\n")}\n`, encoding: "utf8" }).trim().split("\n");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

describe.skipIf(!linux)("against the programs of Linux", () => {
  it("the symbolic command gives a file the same mode as the number, and ls shows what we show", () => {
    const modes = Array.from({ length: 216 }, (_, index) => index * 19);
    const script = "touch f; while read -r clauses; do chmod 7777 f; chmod \"$clauses\" f; stat -c '%a %A' f; done";
    const expected = modes.map((mode) => `${mode.toString(8)} -${toSymbolic(mode)}`);
    expect(shell(script, modes.map(toClauses))).toEqual(expected);
    expect(shell(script, modes.map((mode) => toOctal(mode)))).toEqual(expected);
    // Every mode starts three programs, twice.
  }, 30_000);

  it("the umask gives new directories the mode, and new files the same without execute", () => {
    const modes = [0o777, 0o775, 0o770, 0o755, 0o751, 0o750, 0o711, 0o700, 0o644, 0o640, 0o600, 0o400];
    const script = "while read -r mask; do (umask \"$mask\"; mkdir d; : > f); stat -c %a d f; rmdir d; rm -f f; done";
    expect(shell(script, modes.map((mode) => describeMode(mode).umask))).toEqual(modes.flatMap((mode) => [mode.toString(8), (mode & 0o666).toString(8)]));
  });

  it("a directory keeps its set-ID bits, until the number has five digits", () => {
    const script = "mkdir d; while read -r mode; do chmod 6755 d; chmod \"$mode\" d; stat -c %a d; done";
    expect(shell(script, ["750", toClauses(0o750), `0${toOctal(0o750, true)}`, `0${toOctal(0o1750, true)}`])).toEqual(["6750", "6750", "750", "1750"]);
  });
});
