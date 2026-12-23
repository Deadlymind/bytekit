/** The list of tools. Everything that shows, links or searches them reads from here. */

export type Family = "encode" | "web" | "hash" | "convert" | "format" | "system";

/** Cards of one family are cut from the same stock, so the colour says what a card is for. */
export const FAMILIES: { id: Family; label: string }[] = [
  { id: "encode", label: "Encode & decode" },
  { id: "web", label: "Web & network" },
  { id: "hash", label: "Hashes, IDs and keys" },
  { id: "convert", label: "Convert" },
  { id: "format", label: "Text & data" },
  { id: "system", label: "System" },
];

export const SLUGS = [
  "base64",
  "url-encode",
  "html-entities",
  "unicode-escape",
  "compress",
  "url-parser",
  "jwt",
  "http-headers",
  "subnet",
  "http-status",
  "mime-types",
  "hash",
  "uuid",
  "certificate",
  "timestamp",
  "number-base",
  "color",
  "data-size",
  "duration",
  "json",
  "query-to-json",
  "string-escape",
  "text-inspector",
  "chmod",
  "cron",
] as const;
export type Slug = (typeof SLUGS)[number];

export interface Tool {
  slug: Slug;
  /** Short name, used in lists. */
  name: string;
  /** What is punched into its card. The card code knows no accents, so this stays as it is in every language. */
  punch: string;
  family: Family;
  /** Page heading. */
  title: string;
  /** One line shown with the name. */
  summary: string;
  /** Extra words the search should match. */
  keywords: string[];
}

export const TOOLS: Tool[] = [
  {
    slug: "base64",
    name: "Base64",
    punch: "Base64",
    family: "encode",
    title: "Base64 encoder and decoder",
    summary: "Encode and decode text and files, standard or URL-safe.",
    keywords: ["base64url", "data url", "data uri", "btoa", "atob", "image to base64", "decode base64"],
  },
  {
    slug: "url-encode",
    name: "URL encode",
    punch: "URL encode",
    family: "encode",
    title: "URL encoder and decoder",
    summary: "Percent-encode a value or a whole URL, and decode it again.",
    keywords: ["percent encoding", "encodeURIComponent", "encodeURI", "urlencode", "urldecode", "form urlencoded", "%20"],
  },
  {
    slug: "html-entities",
    name: "HTML entities",
    punch: "HTML entities",
    family: "encode",
    title: "HTML entity encoder and decoder",
    summary: "Escape text for HTML and decode &amp;-style references.",
    keywords: ["html escape", "unescape html", "&amp;", "&lt;", "&nbsp;", "named entities", "numeric character reference"],
  },
  {
    slug: "unicode-escape",
    name: "Unicode escapes",
    punch: "Unicode",
    family: "encode",
    title: "Unicode escape encoder and decoder",
    summary: "Convert text to \\uXXXX, U+ code points or UTF-8 bytes, and back.",
    keywords: ["unicode escape", "\\u", "code point", "utf-8 bytes", "utf-16", "surrogate pair", "unescape unicode", "emoji code"],
  },
  {
    slug: "compress",
    name: "Compress",
    punch: "Compress",
    family: "encode",
    title: "Gzip and deflate, both ways",
    summary: "Compress text or a file, unpack it again, and compare the sizes.",
    keywords: ["gzip", "gunzip", "deflate", "inflate", "zlib", "decompress", "unzip gz", "content-encoding", "H4sI"],
  },
  {
    slug: "url-parser",
    name: "URL parser",
    punch: "URL parser",
    family: "web",
    title: "URL parser and query string editor",
    summary: "Split a URL into parts and edit its query parameters in a table.",
    keywords: ["query string", "query params", "parse url", "url components", "hostname", "search params", "utm"],
  },
  {
    slug: "jwt",
    name: "JWT decoder",
    punch: "JWT",
    family: "web",
    title: "JWT decoder and verifier",
    summary: "Read a token's header and claims, check its expiry and an HMAC signature.",
    keywords: ["json web token", "jwt debugger", "decode jwt", "bearer token", "hs256", "claims", "exp", "id token", "access token"],
  },
  {
    slug: "http-headers",
    name: "HTTP headers",
    punch: "Headers",
    family: "web",
    title: "HTTP header reader",
    summary: "Cache-Control, Set-Cookie and Content-Security-Policy, explained part by part.",
    keywords: ["cache-control", "set-cookie", "content-security-policy", "csp", "hsts", "samesite", "max-age", "security headers", "response headers"],
  },
  {
    slug: "subnet",
    name: "Subnet calculator",
    punch: "Subnet",
    family: "web",
    title: "IPv4 and IPv6 subnet calculator",
    summary: "Network, range, mask and number of addresses for any CIDR block.",
    keywords: ["cidr", "netmask", "subnet mask", "ip range", "ipv4", "ipv6", "broadcast address", "wildcard mask", "ip calculator", "/24"],
  },
  {
    slug: "http-status",
    name: "HTTP status codes",
    punch: "HTTP status",
    family: "web",
    title: "HTTP status code reference",
    summary: "Look up what any HTTP status code means and when to use it.",
    keywords: ["http codes", "404", "500", "301 vs 302", "401 vs 403", "status code list", "rest api", "502 bad gateway"],
  },
  {
    slug: "mime-types",
    name: "MIME types",
    punch: "MIME types",
    family: "web",
    title: "MIME type lookup",
    summary: "Find the media type for a file extension, or the reverse.",
    keywords: ["content type", "media type", "file extension", "mime lookup", "application/json", "image/svg+xml", "content-type header"],
  },
  {
    slug: "hash",
    name: "Hash generator",
    punch: "Hash",
    family: "hash",
    title: "MD5, SHA-1 and SHA-2 hash generator",
    summary: "MD5 and SHA hashes of text or files, HMAC, and checksum compare.",
    keywords: ["sha256", "sha512", "md5", "sha1", "checksum", "hmac", "file hash", "verify checksum", "digest"],
  },
  {
    slug: "uuid",
    name: "UUID generator",
    punch: "UUID",
    family: "hash",
    title: "UUID, ULID and NanoID generator",
    summary: "Generate UUID v4/v7, ULID and NanoID in bulk, and inspect a UUID.",
    keywords: ["guid", "uuid v4", "uuid v7", "ulid", "nanoid", "random id", "unique id", "bulk uuid", "uuid decoder"],
  },
  {
    slug: "certificate",
    name: "Certificate reader",
    punch: "Certificate",
    family: "hash",
    title: "Certificate and key reader",
    summary: "Names, dates, key and fingerprints of a certificate, a request or a key.",
    keywords: ["x509", "pem", "der", "crt", "ssl certificate", "tls", "csr", "fingerprint", "public key", "ssh key", "openssl x509"],
  },
  {
    slug: "timestamp",
    name: "Timestamps",
    punch: "Timestamp",
    family: "convert",
    title: "Unix timestamp converter",
    summary: "Unix seconds and milliseconds to dates, ISO 8601 and time zones.",
    keywords: ["epoch", "unix time", "epoch converter", "iso 8601", "time zone converter", "date to timestamp", "milliseconds", "utc"],
  },
  {
    slug: "number-base",
    name: "Number bases",
    punch: "Number base",
    family: "convert",
    title: "Number base converter",
    summary: "Binary, octal, decimal and hex for integers of any size, with a bit view.",
    keywords: ["hex to decimal", "binary to decimal", "decimal to hex", "binary converter", "radix", "two's complement", "bitwise", "bigint"],
  },
  {
    slug: "color",
    name: "Colour converter",
    punch: "Colour",
    family: "convert",
    title: "Colour converter",
    summary: "Convert a colour between HEX, RGB, HSL and OKLCH.",
    keywords: ["color converter", "hex to rgb", "rgb to hex", "hsl", "oklch", "css color", "contrast ratio", "color picker"],
  },
  {
    slug: "data-size",
    name: "Data size",
    punch: "Data size",
    family: "convert",
    title: "Data size converter",
    summary: "Bytes, KB, MB, GB and their binary and bit cousins.",
    keywords: ["bytes to mb", "mb to gb", "gib", "mib", "kib", "megabit", "file size converter", "bandwidth", "download time"],
  },
  {
    slug: "duration",
    name: "Duration",
    punch: "Duration",
    family: "convert",
    title: "Duration converter",
    summary: "Convert a length of time between units, ISO 8601 and clock format.",
    keywords: ["seconds to hours", "milliseconds to seconds", "iso 8601 duration", "time converter", "pt1h30m", "ttl", "timeout"],
  },
  {
    slug: "json",
    name: "JSON formatter",
    punch: "JSON",
    family: "format",
    title: "JSON formatter and checker",
    summary: "Indent, sort or shrink JSON, and see where it is broken.",
    keywords: ["json format", "json beautify", "pretty print json", "minify json", "json validator", "json lint", "sort keys"],
  },
  {
    slug: "query-to-json",
    name: "Query to JSON",
    punch: "Query to JSON",
    family: "format",
    title: "Query string to JSON converter",
    summary: "Turn a query string or form data into JSON, and back.",
    keywords: ["querystring", "form data to json", "url params to json", "json to query string", "x-www-form-urlencoded", "qs", "bracket notation"],
  },
  {
    slug: "string-escape",
    name: "String escaper",
    punch: "String escape",
    family: "format",
    title: "String escaper and unescaper",
    summary: "Escape text for JSON, JavaScript, SQL or a shell command.",
    keywords: ["escape string", "json escape", "javascript escape", "sql escape", "shell escape", "bash quote", "unescape", "backslash"],
  },
  {
    slug: "text-inspector",
    name: "Line endings",
    punch: "Line endings",
    family: "format",
    title: "Line-ending and encoding inspector",
    summary: "Reveal CRLF vs LF, a BOM, and invisible characters in text.",
    keywords: ["crlf to lf", "line endings", "bom", "byte order mark", "zero width space", "invisible characters", "non-breaking space", "dos2unix", "encoding detector"],
  },
  {
    slug: "chmod",
    name: "chmod",
    punch: "chmod",
    family: "system",
    title: "chmod calculator",
    summary: "Work out Unix file permissions in octal and rwx notation.",
    keywords: ["file permissions", "chmod 755", "chmod 644", "rwx", "octal permissions", "linux permissions", "umask", "setuid", "sticky bit"],
  },
  {
    slug: "cron",
    name: "Cron explainer",
    punch: "cron",
    family: "system",
    title: "Cron expression explainer",
    summary: "Read a cron schedule in plain language and see its next runs.",
    keywords: ["crontab", "cron schedule", "cron syntax", "cron parser", "cron next run", "schedule expression", "github actions schedule"],
  },
];

const bySlug = new Map<string, Tool>(TOOLS.map((tool) => [tool.slug, tool]));

export const findTool = (slug: string): Tool | undefined => bySlug.get(slug);

/** The list and the type of the slugs come from the same place, so there always is one. */
export const getTool = (slug: Slug): Tool => bySlug.get(slug) as Tool;

export const isSlug = (slug: unknown): slug is Slug => typeof slug === "string" && bySlug.has(slug);

export const toolHref = (slug: Slug): string => `/tools/${slug}/`;

export const toolsOf = (family: Family): Tool[] => TOOLS.filter((tool) => tool.family === family);

/** What people often need next to a tool. */
const RELATED: Record<Slug, readonly [Slug, Slug, Slug, Slug]> = {
  base64: ["url-encode", "compress", "hash", "jwt"],
  "url-encode": ["url-parser", "query-to-json", "html-entities", "base64"],
  "html-entities": ["unicode-escape", "url-encode", "string-escape", "text-inspector"],
  "unicode-escape": ["text-inspector", "html-entities", "string-escape", "number-base"],
  compress: ["base64", "hash", "data-size", "mime-types"],
  "url-parser": ["url-encode", "query-to-json", "http-headers", "http-status"],
  jwt: ["base64", "timestamp", "json", "hash"],
  "http-headers": ["http-status", "mime-types", "certificate", "duration"],
  subnet: ["number-base", "url-parser", "http-headers", "certificate"],
  "http-status": ["http-headers", "mime-types", "url-parser", "subnet"],
  "mime-types": ["http-headers", "base64", "http-status", "compress"],
  hash: ["base64", "uuid", "certificate", "compress"],
  uuid: ["hash", "timestamp", "number-base", "base64"],
  certificate: ["hash", "base64", "timestamp", "jwt"],
  timestamp: ["duration", "cron", "uuid", "jwt"],
  "number-base": ["chmod", "color", "data-size", "subnet"],
  color: ["number-base", "mime-types", "base64", "data-size"],
  "data-size": ["number-base", "duration", "compress", "hash"],
  duration: ["timestamp", "cron", "data-size", "http-headers"],
  json: ["query-to-json", "string-escape", "jwt", "text-inspector"],
  "query-to-json": ["json", "url-parser", "url-encode", "string-escape"],
  "string-escape": ["json", "unicode-escape", "html-entities", "url-encode"],
  "text-inspector": ["unicode-escape", "string-escape", "json", "hash"],
  chmod: ["number-base", "cron", "string-escape", "hash"],
  cron: ["timestamp", "duration", "chmod", "string-escape"],
};
export const relatedTools = (slug: Slug): Tool[] => RELATED[slug].map(getTool);

const escaped = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Ranks tools against a search. Every word has to match somewhere, and matches in the name count most. */
export function searchTools(query: string, translate: (text: string) => string = (text) => text): Tool[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return TOOLS;
  const scored = TOOLS.flatMap((tool) => {
    const name = [tool.name, tool.punch, tool.title, translate(tool.name), translate(tool.title)].join(" ").toLowerCase();
    const keywords = tool.keywords.join(" ").toLowerCase();
    const rest = [tool.summary, tool.slug, translate(tool.summary)].join(" ").toLowerCase();
    let score = 0;
    for (const word of words) {
      if (name.startsWith(word)) score += 12;
      else if (new RegExp(`(^|[^\\p{L}\\p{N}])${escaped(word)}`, "u").test(name)) score += 8;
      else if (name.includes(word)) score += 5;
      else if (keywords.includes(word)) score += 4;
      else if (rest.includes(word)) score += 2;
      else return [];
    }
    return [{ tool, score }];
  });
  return scored.sort((a, b) => b.score - a.score).map(({ tool }) => tool);
}
