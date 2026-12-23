// A sentence for people that is put into words when it is shown: the English
// text is the key for the translation, and values stay separate from it.

/** Lengths of time and large numbers are written the way the language of the page does it. As a text they keep all digits. */
export type SayValue = string | number | { seconds: number | string } | { number: number | string } | { digits: string };
export type Say = {
  text: string;
  /** The sentence for one, when `text` is the one for several: values.count says how many. */
  one?: string;
  values?: Record<string, SayValue>;
};

export const say = (text: string, values?: Record<string, SayValue>): Say => (values ? { text, values } : { text });

export const sayMany = (count: number, one: string, text: string): Say => ({ text, one, values: { count } });
