// The punched card code. It is the one of 1964 (EBCDIC on cards), which has
// lower-case letters as well: "A" is a hole in rows 12 and 1, "a" in 12, 0 and 1.
// One character is one column, and a column has twelve rows.

/** The rows of a card from the upper edge to the lower one, by the names printed in the manuals. */
export const ROWS = [12, 11, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export type Row = (typeof ROWS)[number];

/** A card of the usual kind has eighty columns. */
export const COLUMNS = 80;

const codes = new Map<string, readonly Row[]>();
const digit = (n: number): Row => n as Row;

for (let n = 0; n <= 9; n += 1) codes.set(String(n), [digit(n)]);
const letters = (from: string, zone: readonly Row[], first: number, count: number) => {
  for (let n = 0; n < count; n += 1) codes.set(String.fromCharCode(from.charCodeAt(0) + n), [...zone, digit(first + n)]);
};
letters("A", [12], 1, 9);
letters("J", [11], 1, 9);
letters("S", [0], 2, 8);
letters("a", [12, 0], 1, 9);
letters("j", [12, 11], 1, 9);
letters("s", [11, 0], 2, 8);

const signs: Record<string, readonly Row[]> = {
  " ": [],
  "&": [12],
  "-": [11],
  "/": [0, 1],
  ".": [12, 3, 8],
  "<": [12, 4, 8],
  "(": [12, 5, 8],
  "+": [12, 6, 8],
  "|": [12, 7, 8],
  "!": [11, 2, 8],
  $: [11, 3, 8],
  "*": [11, 4, 8],
  ")": [11, 5, 8],
  ";": [11, 6, 8],
  "^": [11, 7, 8],
  "\\": [0, 2, 8],
  ",": [0, 3, 8],
  "%": [0, 4, 8],
  _: [0, 5, 8],
  ">": [0, 6, 8],
  "?": [0, 7, 8],
  "`": [1, 8],
  ":": [2, 8],
  "#": [3, 8],
  "@": [4, 8],
  "'": [5, 8],
  "=": [6, 8],
  '"': [7, 8],
  "~": [11, 0, 1],
  "{": [12, 0],
  "}": [11, 0],
  "[": [11, 0, 5, 8],
  "]": [12, 11, 0, 5, 8],
};
for (const [sign, rows] of Object.entries(signs)) codes.set(sign, rows);

const back = new Map([...codes].map(([letter, rows]) => [rows.join(), letter]));

/** The holes of one character, or null when the card code has none for it, such as for "é". */
export const holesOf = (letter: string): readonly Row[] | null => codes.get(letter) ?? null;

/** A text as it was typed at a card punch, which has no accents: "beschädigen" becomes "beschaedigen", "zginać" becomes "zginac". */
export function withoutAccents(text: string, language: string): string {
  const spelled = language === "de" ? text.replace(/[äöüÄÖÜ]/g, (letter) => `${letter.normalize("NFD")[0]}${letter < "a" ? "E" : "e"}`).replace(/ß/g, "ss") : text;
  const others: Record<string, string> = { ł: "l", Ł: "L", ı: "i", đ: "d", Đ: "D", ø: "o", Ø: "O", "’": "'" };
  return spelled
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[łŁıđĐøØ’]/g, (letter) => others[letter])
    .normalize("NFC");
}

export type Column = { letter: string; rows: readonly Row[]; known: boolean };

/** Every character of a text as a column. Line breaks and tabs stay empty columns. */
export function punch(text: string, limit = Number.POSITIVE_INFINITY): Column[] {
  const columns: Column[] = [];
  for (const letter of text) {
    if (columns.length >= limit) break;
    const blank = /\s/.test(letter);
    const rows = blank ? [] : holesOf(letter);
    columns.push({ letter: blank ? " " : letter, rows: rows ?? [], known: blank || rows !== null });
  }
  return columns;
}

/** Reads a column back, the way a card reader does. */
export const read = (rows: readonly number[]): string | null => back.get(ROWS.filter((row) => rows.includes(row)).join()) ?? null;

/** The holes in the words of the manuals: "12, 0, 1", from the upper edge down. */
export const spell = (rows: readonly Row[]): string => ROWS.filter((row) => rows.includes(row)).join(", ");

/** The measures of the drawing: one column is `pitch` wide, one row `step` high. */
export const PITCH = 12;
export const STEP = 17;
const WIDE = 6.4;
const HIGH = 11.6;

const round = (value: number) => Number(value.toFixed(2));

export type Measure = { step: number; wide: number; high: number };

/** One outline for all holes, so a card is a single path however much is punched into it. */
export function holePath(columns: readonly Pick<Column, "rows">[], { step, wide, high }: Measure = { step: STEP, wide: WIDE, high: HIGH }): string {
  let path = "";
  columns.forEach(({ rows }, column) => {
    for (const row of rows) {
      const x = round(column * PITCH + (PITCH - wide) / 2);
      const y = round(ROWS.indexOf(row) * step + (step - high) / 2);
      path += `M${x} ${y}h${wide}v${high}h-${wide}z`;
    }
  });
  return path;
}

/** The card as a drawing of its own, to keep or to print. Its measures are those of a real one: 187.3 by 82.6 mm. */
export function cardDrawing(text: string, { stock = "#bfd9f2", ink = "#1b2026", line = "#b3261e", hole = ink }: { stock?: string; ink?: string; line?: string; hole?: string } = {}): string {
  const columns = punch(text, COLUMNS);
  const side = 30;
  const top = 46;
  const width = COLUMNS * PITCH + 2 * side;
  const height = Math.round((width * 82.6) / 187.3);
  const step = (height - top - 28) / ROWS.length;
  const escape = (letter: string) => letter.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const holes = columns
    .flatMap(({ rows }, column) => rows.map((row) => `<rect x="${round(side + column * PITCH + (PITCH - WIDE) / 2)}" y="${round(top + ROWS.indexOf(row) * step + step * 0.16)}" width="${WIDE}" height="${round(step * 0.68)}"/>`))
    .join("");
  const printed = columns.map(({ letter }, column) => (letter === " " ? "" : `<text x="${round(side + (column + 0.5) * PITCH)}" y="30">${escape(letter)}</text>`)).join("");
  const digits = ROWS.slice(2)
    .map((row, index) =>
      Array.from({ length: COLUMNS }, (_, column) =>
        columns[column]?.rows.includes(row) ? "" : `<text x="${round(side + (column + 0.5) * PITCH)}" y="${round(top + (index + 2) * step + step * 0.62)}">${row}</text>`,
      ).join(""),
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="187.3mm" height="82.6mm" viewBox="0 0 ${width} ${height}"><path d="M40 0H${width}V${height}H0V40z" fill="${stock}"/><path d="M0 40.5H${width}" stroke="${line}" stroke-width="1.4"/><g font-family="Sometype Mono, ui-monospace, Consolas, monospace" text-anchor="middle" fill="${ink}"><g font-size="13" font-weight="700">${printed}</g><g font-size="8" opacity=".38">${digits}</g></g><g fill="${hole}">${holes}</g></svg>`;
}
