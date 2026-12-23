import { describe, expect, it } from "vitest";
import { inspectText, trimTrailingWhitespace } from "../bytekit/inspect";
import { cleanToken } from "../bytekit/jwt";
import { queryToJson } from "../bytekit/query-json";
import { readBlock } from "../bytekit/subnet";
import { parseTime } from "../bytekit/time";
import { durationDoubt, parseDuration, parseSize } from "../bytekit/units";
import { looksSecret, recognise } from ".";

// A search that starts again at every letter of a long row takes four times as
// long for twice the text: 32,000 commas once took two seconds, and a million
// would have stopped the page for half an hour.

const ROW = 60_000;
const rows: [name: string, text: string][] = [
  ["commas", `${",".repeat(ROW)}x`],
  ["semicolons", `https://a.b/?${";".repeat(ROW)}#`],
  ["spaces", `a: ${" ".repeat(ROW)};`],
  ["spaces after a time", `2023-11-14 12:34${" ".repeat(ROW)}x`],
  ["tabs", `#${"\t".repeat(ROW)} 1`],
  ["line breaks", `#${"\n".repeat(ROW)} 1`],
  ["digits", `#${"0".repeat(ROW)} 1`],
  ["digits at the end", `"${"1".repeat(ROW)}`],
  ["slashes", `#${"/".repeat(ROW)} 1`],
  ["equals signs", `${"=".repeat(ROW)}x`],
  ["letters with dots", `a: ${"a.".repeat(ROW / 2)};`],
  ["starts of tokens", "eyJ-".repeat(ROW / 4)],
  ["one name again and again", "&a".repeat(ROW / 2)],
];
const reads: [name: string, read: (text: string) => unknown][] = [
  ["recognition", (text) => recognise(text)],
  ["secrets", looksSecret],
  ["line endings", inspectText],
  ["trimming", trimTrailingWhitespace],
  ["tokens", cleanToken],
  ["durations", parseDuration],
  ["doubts", durationDoubt],
  ["sizes", parseSize],
  ["dates", parseTime],
  ["subnets", readBlock],
  ["queries", (text) => queryToJson(text)],
];

describe.each(reads)("long rows of one character: %s", (_, read) => {
  it.each(rows)("%s", (_, text) => {
    const start = performance.now();
    try {
      read(text);
    } catch {
      // An error is an answer, too.
    }
    expect(performance.now() - start).toBeLessThan(1500);
  });
});
