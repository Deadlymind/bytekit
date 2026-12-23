// Texts that open a door. They are never written to this browser.

const patterns = [
  /(?<![\w-])eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/, // JSON Web Token
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bauthorization\s*:\s*\S/i,
  /\b(?:[Bb]earer|BEARER|[Bb]asic|BASIC)\s+(?=[\w+/=.~-]*(?:\d|[a-z][A-Z]|=))[\w+/=.~-]{8,}/,
  /^[ \t]*(?:set-)?cookie\s*:\s*\S/im,
  /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|glpat-[\w-]{16,}|xox[abeoprs]-[\w-]{10,}|sk-[\w-]{20,}|[rsp]k_(?:live|test)_\w{10,}|AIza[\w-]{30,}|(?:AKIA|ASIA)[A-Z0-9]{16}|npm_[A-Za-z0-9]{30,}|SG\.[\w-]{16,}\.[\w-]{16,})/,
  /\b(?:password|passwd|passphrase|pwd|secret|client_secret|api[_-]?key|access[_-]?token|refresh[_-]?token|private[_-]?key)["']?\s*[:=]\s*["']?[^\s"'&]{3,}/i,
  /\b[a-z][a-z0-9+.-]{0,30}:\/\/[^\s/:@]*:[^\s/@]+@/i, // A password inside an address
];

/** Whether a text looks like it holds a token, a password or a private key. */
export const looksSecret = (text: string): boolean => patterns.some((pattern) => pattern.test(text));
