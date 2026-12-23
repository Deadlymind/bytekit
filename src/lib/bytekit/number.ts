// Numbers the way people write them: 1,024.5 and 1.024,5 and 1 024.
import { type Exact, exact } from "./exact";
import { type Say, say } from "./say";

export type ReadNumber = {
  value: number;
  /** The same to the last digit. */
  exact: Exact;
  /** Set when the mark could mean two things. Says how it was read, and the other reading. */
  doubt: Say | null;
};

/** Groups of three, or two as in 1,00,000, with the first one shorter. */
const grouped = (text: string, mark: string): boolean => {
  const [first, ...rest] = text.split(mark);
  return /^\d{1,3}$/.test(first) && first !== "0" && rest.length > 0 && rest.every((group, index) => (index === rest.length - 1 ? /^\d{3}$/ : /^\d{2,3}$/).test(group));
};

/** Null for anything that is not one number. */
export function readNumber(input: string): ReadNumber | null {
  const parts = /^([+\-−]?)\s*([\d.,'’\s\u00a0\u202f]*[\d.])(e[+-]?\d+)?$/i.exec(input.trim());
  if (!parts || !/\d/.test(parts[2])) return null;
  let digits = parts[2];
  // Spaces and apostrophes only ever group.
  if (/['’\s]/.test(digits)) {
    if (!/^\d{1,3}(?:['’\s]\d{3})+(?:[.,]\d*)?$/.test(digits)) return null;
    digits = digits.replace(/['’\s]/g, "");
  }
  const result = (plain: string, doubt: ReadNumber["doubt"] = null): ReadNumber | null => {
    const text = `${parts[1] && parts[1] !== "+" ? "-" : ""}${plain}${parts[3] ?? ""}`;
    const value = Number(text);
    return Number.isFinite(value) && /\d/.test(plain) ? { value, exact: exact(text), doubt } : null;
  };
  const [dots, commas] = [".", ","].map((mark) => digits.split(mark).length - 1);
  if (dots && commas) {
    const [mark, other] = digits.lastIndexOf(".") > digits.lastIndexOf(",") ? [".", ","] : [",", "."];
    const at = digits.lastIndexOf(mark);
    const [whole, rest] = [digits.slice(0, at), digits.slice(at + 1)];
    if (!grouped(whole, other)) return null;
    return result(`${whole.replaceAll(other, "")}.${rest}`);
  }
  const [mark, count] = dots ? [".", dots] : [",", commas];
  if (!count) return result(digits);
  const plain = digits.replaceAll(mark, "");
  if (count > 1) return grouped(digits, mark) ? result(plain) : null;
  const fraction = digits.replace(",", ".");
  if (!grouped(digits, mark)) return result(fraction);
  // One mark and three digits after it: a comma groups in English, a dot does not.
  const [read, other] = mark === "," ? [plain, fraction] : [fraction, plain];
  return result(read, say("The number is read as {read}. In some countries it would mean {other}.", { read: { digits: read }, other: { digits: other } }));
}
