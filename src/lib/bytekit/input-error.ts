/** A character to point at in a message: itself, or its code point when nobody would see it. */
export const visible = (char: string): string => (/[\p{C}\p{Z}\p{M}]/u.test(char) ? `U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}` : char);

/** Keep the source message and its arguments separate until rendering, so a
 * language change can update a validation error without parsing the input again. */
export class InputError extends Error {
  constructor(
    readonly key: string,
    readonly values: Record<string, string | number> = {},
    readonly detail?: InputError,
  ) {
    super(key.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? "")));
  }
}
