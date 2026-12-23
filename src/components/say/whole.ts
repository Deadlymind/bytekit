const JOINER = "\u2060";

/** Browsers break a line after every hyphen. This keeps "SHA-2" and "UTF-8" in one piece, with signs that nobody sees. */
export const whole = (text: string): string => text.replace(/-(?=\d)/g, `${JOINER}-${JOINER}`);
