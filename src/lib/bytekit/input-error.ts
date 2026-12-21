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
