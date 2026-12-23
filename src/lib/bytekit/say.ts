// A sentence for people that is put into words when it is shown: the English
// text is the key for the translation, and values stay separate from it.

/** Lengths of time and large numbers are written the way the language of the page does it. */
export type SayValue = string | number | { seconds: number } | { number: number };
export type Say = { text: string; values?: Record<string, SayValue> };

export const say = (text: string, values?: Record<string, SayValue>): Say => (values ? { text, values } : { text });
