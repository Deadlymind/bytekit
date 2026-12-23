/** Which rules a date is written by. English follows the texts of this app: 23 December 2026. */
export const datesIn = (lang: string): string => (lang === "en" ? "en-GB" : lang);
