/** Up to this length the browser finds the direction by itself, and for each paragraph anew. */
const SHORT = 20_000;
/** Hebrew, Arabic, Syriac, Thaana, N'Ko and the other scripts that are written from right to left. */
const LEFTWARD = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u;

/**
 * The direction of a field with this text. Asked for dir="auto", Chrome reads a long paragraph again for each
 * of its lines: a text of 680,000 letters then took nine seconds to appear. With the answer given it takes a
 * tenth of one.
 */
export function directionOf(text: string, hint = ""): "auto" | "ltr" | "rtl" | undefined {
  // An empty field has the direction of the page, unless its hint begins with code.
  if (text === "") return hint && !leftward(hint) ? "ltr" : undefined;
  if (text.length <= SHORT) return "auto";
  return leftward(text) ? "rtl" : "ltr";
}

function leftward(text: string): boolean {
  const first = /\p{L}/u.exec(text.slice(0, SHORT))?.[0];
  return first !== undefined && LEFTWARD.test(first);
}
