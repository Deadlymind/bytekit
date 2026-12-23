// A sentence for people that is put into words when it is shown: the English
// text is the key for the translation, and values stay separate from it.

/** Lengths of time are written out in the language of the page. */
export type SayValue = string | number | { seconds: number };
export type Say = { text: string; values?: Record<string, SayValue> };

export const say = (text: string, values?: Record<string, SayValue>): Say => (values ? { text, values } : { text });
