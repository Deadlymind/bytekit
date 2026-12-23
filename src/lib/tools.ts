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
  /** Browser tab and search result title. */
  seoTitle: string;
  /** One line shown with the name. */
  summary: string;
  /** Meta description. */
  description: string;
  /** Extra words the search should match. */
  keywords: string[];
  /** A few short paragraphs explaining the tool, shown under it. */
  about: string[];
}

export const TOOLS: Tool[] = [
  {
    slug: "base64",
    name: "Base64",
    punch: "Base64",
    family: "encode",
    title: "Base64 encoder and decoder",
    seoTitle: "Base64 Encode and Decode Online (Text and Files)",
    summary: "Encode and decode text and files, standard or URL-safe.",
    description:
      "Free Base64 encoder and decoder that runs in your browser. UTF-8 safe, standard and URL-safe alphabets, file to Base64 and data URLs, with an image preview. Nothing is uploaded.",
    keywords: ["base64url", "data url", "data uri", "btoa", "atob", "image to base64", "decode base64"],
    about: [
      "Base64 writes binary data using 64 printable characters, so that it survives systems that only handle text: email bodies, JSON fields, data URLs, HTTP headers. Every three bytes become four characters, which makes the result about a third larger than the original.",
      "The URL-safe alphabet (RFC 4648, section 5) swaps + and / for - and _ and usually drops the = padding. It is the form used in JWTs and in file names. The decoder here accepts either alphabet, with or without padding, and ignores line breaks.",
      "Text is converted to UTF-8 before encoding, so accents, emoji and non-Latin scripts round-trip correctly. That is the usual stumbling block with the browser's own btoa function, which only accepts Latin-1.",
    ],
  },
  {
    slug: "url-encode",
    name: "URL encode",
    punch: "URL encode",
    family: "encode",
    title: "URL encoder and decoder",
    seoTitle: "URL Encode and Decode Online (Percent-Encoding)",
    summary: "Percent-encode a value or a whole URL, and decode it again.",
    description:
      "Free URL encoder and decoder. Percent-encode a query value, a whole URL or form data, and decode it back, with clear handling of + signs and broken sequences. Runs in your browser.",
    keywords: ["percent encoding", "encodeURIComponent", "encodeURI", "urlencode", "urldecode", "form urlencoded", "%20"],
    about: [
      "A URL may only contain a limited set of characters. Anything else, including spaces, accents and characters that have a special role such as & and =, is written as a percent sign followed by the byte value in hex: a space becomes %20.",
      "Which characters get encoded depends on where the text is going. A single query value needs everything special encoded (the “component” mode, the same as JavaScript's encodeURIComponent). A complete URL should keep its structure, so : / ? & = are left alone. HTML forms use a third variant where a space becomes +.",
      "Decoding never fails here: a % that is not followed by two hex digits, or bytes that are not valid UTF-8, are left as they are and counted, so you can see exactly where the input is damaged.",
    ],
  },
  {
    slug: "html-entities",
    name: "HTML entities",
    punch: "HTML entities",
    family: "encode",
    title: "HTML entity encoder and decoder",
    seoTitle: "HTML Entity Encoder and Decoder (Escape and Unescape HTML)",
    summary: "Escape text for HTML and decode &amp;-style references.",
    description:
      "Escape HTML special characters, convert symbols to named or numeric entities, and decode entities back to text. Handles every named HTML5 entity. Free, in your browser.",
    keywords: ["html escape", "unescape html", "&amp;", "&lt;", "&nbsp;", "named entities", "numeric character reference"],
    about: [
      "Five characters have a special meaning in HTML: & < > \" and '. To show them as text, or to put user input safely into a page, they are written as entities such as &lt;. That is the minimal mode, and it is what you want for escaping.",
      "Entities can also stand for any other character, either by name (&copy; for ©) or by number (&#169; or &#xA9;). Encoding everything outside ASCII is useful when a file's character encoding cannot be trusted.",
      "Decoding understands named, decimal and hex references. Names that are not in the built-in table are resolved with the browser's own HTML parser, which knows the full list in the HTML standard.",
    ],
  },
  {
    slug: "unicode-escape",
    name: "Unicode escapes",
    punch: "Unicode",
    family: "encode",
    title: "Unicode escape encoder and decoder",
    seoTitle: "Unicode Escape Converter: \\uXXXX, Code Points and UTF-8 Bytes",
    summary: "Convert text to \\uXXXX, U+ code points or UTF-8 bytes, and back.",
    description:
      "Convert text to and from Unicode escapes: \\uXXXX for JavaScript and JSON, \\u{…}, Python \\U, CSS escapes, U+ code points, and UTF-8 or UTF-16 bytes in hex. With a per-character breakdown.",
    keywords: ["unicode escape", "\\u", "code point", "utf-8 bytes", "utf-16", "surrogate pair", "unescape unicode", "emoji code"],
    about: [
      "Source code and config files often have to stay ASCII-only, so other characters are written as escapes. JavaScript, JSON, Java and C# use \\u followed by four hex digits of a UTF-16 code unit; characters beyond U+FFFF, such as most emoji, need two of them (a surrogate pair).",
      "Newer syntaxes name the code point directly: \\u{1F600} in JavaScript, Rust and Swift, \\U0001F600 in Python and C. The byte views show how the same character is stored: one to four bytes in UTF-8, one or two 16-bit units in UTF-16.",
      "The table under the converter lists each character with its code point, bytes and a short classification, which helps when a string contains something that cannot be seen.",
    ],
  },
  {
    slug: "compress",
    name: "Compress",
    punch: "Compress",
    family: "encode",
    title: "Gzip and deflate, both ways",
    seoTitle: "Gzip and Deflate Online: Compress and Decompress Text and Files",
    summary: "Compress text or a file, unpack it again, and compare the sizes.",
    description:
      "Compress and decompress gzip, zlib and raw deflate in your browser. Text or files in, Base64 or a file out, with the sizes before and after. Nothing is uploaded.",
    keywords: ["gzip", "gunzip", "deflate", "inflate", "zlib", "decompress", "unzip gz", "content-encoding", "H4sI"],
    about: [
      "Gzip, zlib and raw deflate are three wrappers around the same method. Gzip adds a header and a checksum and is what web servers send; zlib is the shorter wrapper that HTTP calls “deflate”; raw deflate has no wrapper at all and is used in SAML requests and ZIP files.",
      "Compressed data is binary, so text boxes show it as Base64. The size counts the real bytes and not the Base64 characters, which take a third more room.",
      "Short texts often grow, because the wrapper alone takes 18 bytes with gzip. From a few hundred characters on, ordinary text and JSON usually shrink to a third or less.",
    ],
  },
  {
    slug: "url-parser",
    name: "URL parser",
    punch: "URL parser",
    family: "web",
    title: "URL parser and query string editor",
    seoTitle: "URL Parser: Split a URL and Edit Its Query Parameters",
    summary: "Split a URL into parts and edit its query parameters in a table.",
    description:
      "Paste a URL to see its scheme, host, port, path, query parameters and fragment. Edit any part or parameter in a table and the URL is rebuilt as you type. Free and private.",
    keywords: ["query string", "query params", "parse url", "url components", "hostname", "search params", "utm"],
    about: [
      "A URL packs several things into one line: the scheme (https), optional credentials, the host and port, a path, a query string of key=value pairs and a fragment after the #. Long tracking links and API calls are much easier to read once they are split up.",
      "Every part is editable. Change the host, drop a parameter, fix a typo in a value or add a new pair, and the full URL is rebuilt with the correct escaping. Repeated keys and their order are kept, because some servers depend on them.",
      "Parsing uses the same URL standard your browser follows, so what you see here is how a browser will interpret the address.",
    ],
  },
  {
    slug: "jwt",
    name: "JWT decoder",
    punch: "JWT",
    family: "web",
    title: "JWT decoder and verifier",
    seoTitle: "JWT Decoder: Inspect and Verify JSON Web Tokens Privately",
    summary: "Read a token's header and claims, check expiry, verify HS256.",
    description:
      "Decode a JSON Web Token in your browser: header, payload and signature, with exp, iat and nbf shown as dates and an expired check. Verify HS256, HS384 and HS512 signatures with a secret. The token is never sent anywhere.",
    keywords: ["json web token", "jwt debugger", "decode jwt", "bearer token", "hs256", "claims", "exp", "id token", "access token"],
    about: [
      "A JSON Web Token is three Base64URL strings joined by dots: a header that names the signing algorithm, a payload of claims, and a signature. The first two are only encoded, not encrypted, so anyone holding the token can read them. That is what this tool does.",
      "Time claims are numbers of seconds since 1970. They are shown here as dates, with a plain statement of whether the token has expired (exp), is not valid yet (nbf) and when it was issued (iat).",
      "For tokens signed with HS256, HS384 or HS512 you can paste the shared secret to check the signature. Tokens signed with RSA or ECDSA keys (RS256, ES256 and so on) can be read but not verified here.",
      "Tokens are credentials. This page has no backend: decoding and verification happen in your browser's memory, the token and the secret are never stored, and you can confirm in your browser's network panel that nothing is sent.",
    ],
  },
  {
    slug: "http-headers",
    name: "HTTP headers",
    punch: "Headers",
    family: "web",
    title: "HTTP header reader",
    seoTitle: "HTTP Header Reader: Cache-Control, Set-Cookie and CSP Explained",
    summary: "Cache-Control, Set-Cookie and Content-Security-Policy, explained part by part.",
    description:
      "Paste HTTP headers and read what each part does: Cache-Control, Set-Cookie, Content-Security-Policy, HSTS and more, with warnings about the settings that cause trouble.",
    keywords: ["cache-control", "set-cookie", "content-security-policy", "csp", "hsts", "samesite", "max-age", "security headers", "response headers"],
    about: [
      "Response headers tell the browser what to keep, what to send back and what to refuse. Each one packs several instructions into one line, separated by commas or semicolons. This page takes the line apart and says what every instruction does.",
      "Things that contradict each other, or that browsers ignore, are marked: a cookie with SameSite=None but without Secure, a Cache-Control that says no-store and max-age at once, a policy that allows 'unsafe-inline' scripts.",
      "Paste one header or a whole block, for example from the network panel of your browser or from curl -I. A policy is read for what it says. Whether your pages still work under it can only be seen on the pages themselves.",
    ],
  },
  {
    slug: "subnet",
    name: "Subnet calculator",
    punch: "Subnet",
    family: "web",
    title: "IPv4 and IPv6 subnet calculator",
    seoTitle: "Subnet Calculator for IPv4 and IPv6: CIDR, Range, Mask and Hosts",
    summary: "Network, range, mask and number of addresses for any CIDR block.",
    description:
      "Work out the network, broadcast address, usable range, netmask and size of an IPv4 or IPv6 block, split it into smaller ones, and check whether an address belongs to it.",
    keywords: ["cidr", "netmask", "subnet mask", "ip range", "ipv4", "ipv6", "broadcast address", "wildcard mask", "ip calculator", "/24"],
    about: [
      "The number after the slash says how many leading bits belong to the network. The rest are free for hosts: a /24 leaves 8 bits, which is 256 addresses.",
      "In an ordinary IPv4 block the first address names the network and the last one is the broadcast address, so two fewer can be given to machines. A /31 is the exception, made for links between two routers, and a /32 is one single address.",
      "IPv6 has no broadcast address. Networks are usually a /64. One of them holds 2⁶⁴ addresses, as many as all of IPv4 multiplied by itself.",
    ],
  },
  {
    slug: "http-status",
    name: "HTTP status codes",
    punch: "HTTP status",
    family: "web",
    title: "HTTP status code reference",
    seoTitle: "HTTP Status Codes: Complete Searchable Reference",
    summary: "Look up what any HTTP status code means and when to use it.",
    description:
      "Searchable reference of HTTP status codes from 100 to 511, plus common unofficial ones. Each code has a plain description, a practical tip and the specification that defines it.",
    keywords: ["http codes", "404", "500", "301 vs 302", "401 vs 403", "status code list", "rest api", "502 bad gateway"],
    about: [
      "The first digit of a status code gives its class: 1xx informational, 2xx success, 3xx redirection, 4xx a problem with the request, 5xx a problem on the server. A client that does not recognise a specific code can still act on the class.",
      "Some pairs are easy to mix up. 401 means the caller is not authenticated and 403 means they are, but may not do this. 301 and 308 are permanent redirects and 302 and 307 temporary ones; the 30[78] versions guarantee that the method is not changed to GET.",
    ],
  },
  {
    slug: "mime-types",
    name: "MIME types",
    punch: "MIME types",
    family: "web",
    title: "MIME type lookup",
    seoTitle: "MIME Type Lookup: File Extension to Content-Type",
    summary: "Find the media type for a file extension, or the reverse.",
    description:
      "Look up the MIME type (Content-Type) for a file extension, or find the extensions for a media type. Covers common web, document, image, audio, video, font and archive formats.",
    keywords: ["content type", "media type", "file extension", "mime lookup", "application/json", "image/svg+xml", "content-type header"],
    about: [
      "A MIME type, also called a media type, tells software what kind of data it is receiving. A web server sends it in the Content-Type header, and browsers rely on it rather than on the file extension to decide whether to render, play or download a response.",
      "Getting it wrong has visible effects: a stylesheet served as text/plain is ignored, a WebAssembly module needs application/wasm to compile while streaming, and JSON sent as text/html may be handled as a page.",
      "Text formats should also state their character encoding, for example text/html; charset=utf-8. The copy button gives you the full header value.",
    ],
  },
  {
    slug: "hash",
    name: "Hash generator",
    punch: "Hash",
    family: "hash",
    title: "MD5, SHA-1 and SHA-2 hash generator",
    seoTitle: "Hash Generator: MD5, SHA-1, SHA-256, SHA-384, SHA-512 and HMAC",
    summary: "MD5 and SHA hashes of text or files, HMAC, and checksum compare.",
    description:
      "Compute MD5, SHA-1, SHA-256, SHA-384 and SHA-512 hashes of text or files of any size, HMAC with a secret key, hex or Base64 output, and compare against an expected checksum. Files never leave your device.",
    keywords: ["sha256", "sha512", "md5", "sha1", "checksum", "hmac", "file hash", "verify checksum", "digest"],
    about: [
      "A hash function turns any amount of data into a short fixed-size fingerprint. The same input always gives the same hash, and a single changed bit gives a completely different one, which makes hashes ideal for checking that a download arrived intact.",
      "MD5 and SHA-1 are broken for security purposes: it is practical to create two different files with the same hash. They are still fine for spotting accidental corruption, but use SHA-256 or longer wherever someone might tamper with the data. None of these is suitable for storing passwords; that needs a deliberately slow function such as Argon2 or bcrypt.",
      "HMAC mixes a secret key into the hash so that only someone who knows the key can produce or check it. It is how webhooks and API requests are commonly signed.",
      "Text and smaller files are hashed with the browser's built-in Web Crypto. Large files are read in chunks and hashed as they stream, so memory use stays flat and nothing is uploaded.",
    ],
  },
  {
    slug: "uuid",
    name: "UUID generator",
    punch: "UUID",
    family: "hash",
    title: "UUID, ULID and NanoID generator",
    seoTitle: "UUID Generator: v4, v7, ULID and NanoID in Bulk, plus Inspector",
    summary: "Generate UUID v4/v7, ULID and NanoID in bulk, and inspect a UUID.",
    description:
      "Generate UUID v4, time-ordered UUID v7, ULID and NanoID identifiers in bulk using your browser's cryptographic random source. Inspect any UUID to see its version, variant and embedded timestamp.",
    keywords: ["guid", "uuid v4", "uuid v7", "ulid", "nanoid", "random id", "unique id", "bulk uuid", "uuid decoder"],
    about: [
      "A version 4 UUID is 122 random bits. It is the default choice when all you need is uniqueness. A version 7 UUID starts with a millisecond timestamp, so IDs sort in the order they were made, which keeps database indexes compact.",
      "ULID carries the same idea in a different spelling: 26 characters of Crockford Base32 that sort as text. NanoID is a shorter random ID with a URL-friendly alphabet; you choose the length and the characters.",
      "Every ID is made from crypto.getRandomValues, the browser's cryptographically secure generator, not Math.random.",
      "The inspector reads an existing UUID or ULID and tells you its version and variant, and for versions 1, 6 and 7 the moment it was created.",
    ],
  },
  {
    slug: "certificate",
    name: "Certificate reader",
    punch: "Certificate",
    family: "hash",
    title: "Certificate and key reader",
    seoTitle: "Certificate Decoder: Read PEM and DER Certificates, CSRs and Keys",
    summary: "Names, dates, key and fingerprints of a certificate, a request or a key.",
    description:
      "Read X.509 certificates, certificate requests, public and private keys and SSH keys in your browser: names, validity, key size, usage and SHA-256 fingerprints. Nothing is uploaded.",
    keywords: ["x509", "pem", "der", "crt", "ssl certificate", "tls", "csr", "fingerprint", "public key", "ssh key", "openssl x509"],
    about: [
      "A certificate ties a public key to one or more names and carries the signature of whoever vouches for it. PEM is the text form between the BEGIN and END lines, DER the same data as bare bytes.",
      "Browsers only look at the list of alternative names. The common name in the subject is kept for people. This page shows both and says when they differ.",
      "The certificate is read, not trusted: the signature is not checked against a list of authorities, and nobody is asked whether the certificate was withdrawn. Private keys are described by kind and size only. Their secret numbers are never shown or stored.",
    ],
  },
  {
    slug: "timestamp",
    name: "Timestamps",
    punch: "Timestamp",
    family: "convert",
    title: "Unix timestamp converter",
    seoTitle: "Unix Timestamp Converter: Epoch to Date, ISO 8601 and Time Zones",
    summary: "Unix seconds and milliseconds to dates, ISO 8601 and time zones.",
    description:
      "Convert Unix timestamps in seconds, milliseconds, microseconds or nanoseconds to dates and back. ISO 8601, any time zone, relative time and a live clock. Free and private.",
    keywords: ["epoch", "unix time", "epoch converter", "iso 8601", "time zone converter", "date to timestamp", "milliseconds", "utc"],
    about: [
      "Unix time counts seconds since midnight UTC on 1 January 1970. It has no time zone, which is why it is the usual way to store a moment in logs, databases and APIs. JavaScript and Java count milliseconds instead; some systems use micro- or nanoseconds.",
      "The converter works out the unit from the size of the number (you can override it) and also reads ISO 8601 and most other date formats. Results are shown in UTC and in the time zone you pick, with the correct offset for that date including daylight saving time.",
      "To go the other way, pick a date and time in any zone and get its timestamp.",
    ],
  },
  {
    slug: "number-base",
    name: "Number bases",
    punch: "Number base",
    family: "convert",
    title: "Number base converter",
    seoTitle: "Number Base Converter: Binary, Octal, Decimal and Hex (Any Size)",
    summary: "Binary, octal, decimal and hex for integers of any size, with a bit view.",
    description:
      "Convert between binary, octal, decimal, hexadecimal and any base up to 36. Works with integers of any size, and shows a clickable bit view with signed and unsigned readings.",
    keywords: ["hex to decimal", "binary to decimal", "decimal to hex", "binary converter", "radix", "two's complement", "bitwise", "bigint"],
    about: [
      "The same number can be written in any base. Decimal uses ten digits, binary two, octal eight and hexadecimal sixteen (0–9 and a–f). Hex is popular because each digit is exactly four bits, so a byte is always two hex digits.",
      "Type in any field and the others update. Numbers are held as arbitrary-size integers, so a 256-bit hash or a 20-digit ID converts exactly, with none of the rounding you get from ordinary floating-point numbers above 2⁵³.",
      "The bit view lays the value out in a fixed width. Click a bit to flip it, and read the same bits as an unsigned number or as a two's complement signed one.",
    ],
  },
  {
    slug: "color",
    name: "Colour converter",
    punch: "Colour",
    family: "convert",
    title: "Colour converter",
    seoTitle: "Colour Converter: HEX, RGB, HSL and OKLCH",
    summary: "Convert a colour between HEX, RGB, HSL and OKLCH.",
    description:
      "Convert colours between HEX, RGB, HSL and OKLCH with alpha, see a live preview and WCAG contrast against black and white. Free colour converter that runs in your browser.",
    keywords: ["color converter", "hex to rgb", "rgb to hex", "hsl", "oklch", "css color", "contrast ratio", "color picker"],
    about: [
      "HEX and RGB describe a colour by how much red, green and blue light to mix. HSL describes the same colours by hue, saturation and lightness, which is easier to adjust by hand.",
      "OKLCH is a newer CSS notation built on a model of human vision. Its lightness matches what the eye perceives, so two colours with the same L look equally bright, which makes it a good basis for palettes and themes. It can also describe colours outside the sRGB range; those are flagged here and brought into range by reducing chroma.",
      "Type in any field, or use the picker. The contrast ratios show how readable the colour is as text on white and on black, by the WCAG 2 formula.",
    ],
  },
  {
    slug: "data-size",
    name: "Data size",
    punch: "Data size",
    family: "convert",
    title: "Data size converter",
    seoTitle: "Data Size Converter: Bytes, KB, MB, GB, KiB, MiB, GiB and Bits",
    summary: "Bytes, KB, MB, GB and their binary and bit cousins.",
    description:
      "Convert data sizes between bits, bytes, kilobytes, megabytes, gigabytes and the binary units KiB, MiB and GiB. Includes a download time estimate. Free, in your browser.",
    keywords: ["bytes to mb", "mb to gb", "gib", "mib", "kib", "megabit", "file size converter", "bandwidth", "download time"],
    about: [
      "There are two families of units. The SI ones step by 1,000: a megabyte (MB) is a million bytes. The binary ones step by 1,024: a mebibyte (MiB) is 1,048,576 bytes. Disk makers and network speeds use SI, while memory sizes and some operating systems use binary, sometimes under the SI names, which is why a “500 GB” disk shows up as about 465 “GB”.",
      "Network speeds are measured in bits, not bytes: a 100 Mbit/s line moves 12.5 megabytes per second at best. By convention a lowercase b means bits and an uppercase B means bytes.",
    ],
  },
  {
    slug: "duration",
    name: "Duration",
    punch: "Duration",
    family: "convert",
    title: "Duration converter",
    seoTitle: "Duration Converter: Seconds, Minutes, Hours, Days and ISO 8601",
    summary: "Convert a length of time between units, ISO 8601 and clock format.",
    description:
      "Convert durations between nanoseconds, milliseconds, seconds, minutes, hours, days and weeks. Reads “1h 30m”, clock format and ISO 8601 durations such as PT1H30M.",
    keywords: ["seconds to hours", "milliseconds to seconds", "iso 8601 duration", "time converter", "pt1h30m", "ttl", "timeout"],
    about: [
      "Timeouts, cache lifetimes and intervals turn up in whatever unit an API happens to want: 86400 seconds, 300000 milliseconds, PT15M. This converter reads any of those and shows the rest.",
      "Input can be a number with a unit, several units together (1d 2h 30m), a clock time (1:30:00) or an ISO 8601 duration. Months and years are approximate, because their real length varies; they use the average Gregorian values.",
    ],
  },
  {
    slug: "json",
    name: "JSON formatter",
    punch: "JSON",
    family: "format",
    title: "JSON formatter and checker",
    seoTitle: "JSON Formatter: Indent, Minify and Check JSON Without Losing Digits",
    summary: "Indent, sort or shrink JSON, and see where it is broken.",
    description:
      "Format, minify and validate JSON in your browser. Long numbers keep all their digits, duplicate keys are reported, and errors point to the line and column.",
    keywords: ["json format", "json beautify", "pretty print json", "minify json", "json validator", "json lint", "sort keys"],
    about: [
      "The formatter only moves the space between the values. Numbers and texts are copied character by character, so a 20-digit ID or a price such as 1.10 comes out exactly as it went in. A tool that reads JSON into numbers first would round the one and shorten the other.",
      "When something is wrong, you get the line, the column and what was expected there. The usual suspects are a comma after the last item, single quotes, and comments, none of which JSON allows.",
      "The same key twice in one object is not an error, but most programs silently keep only the last one. That is reported as well.",
    ],
  },
  {
    slug: "query-to-json",
    name: "Query to JSON",
    punch: "Query to JSON",
    family: "format",
    title: "Query string to JSON converter",
    seoTitle: "Query String and Form Data to JSON Converter",
    summary: "Turn a query string or form data into JSON, and back.",
    description:
      "Convert a URL query string or URL-encoded form data to JSON, with nested objects and arrays from bracket notation, and convert JSON back to a query string. Free, in your browser.",
    keywords: ["querystring", "form data to json", "url params to json", "json to query string", "x-www-form-urlencoded", "qs", "bracket notation"],
    about: [
      "Query strings and form posts are flat lists of key=value pairs. Frameworks add conventions on top to carry structure: user[name]=Ada for nested objects, tags[]=a&tags[]=b for arrays. This converter understands those and builds the JSON a server-side parser would give you.",
      "You can paste a whole URL, just the part after the ?, a request body, or the “key: value” lines that browser developer tools show for form data.",
      "Values in a query string are always text. Turn on type detection to convert true, false, null and plain numbers into JSON values; anything ambiguous, such as 007 or a 20-digit ID, stays a string.",
    ],
  },
  {
    slug: "string-escape",
    name: "String escaper",
    punch: "String escape",
    family: "format",
    title: "String escaper and unescaper",
    seoTitle: "String Escape Tool for JSON, JavaScript, SQL and Shell",
    summary: "Escape text for JSON, JavaScript, SQL or a shell command.",
    description:
      "Escape and unescape strings for JSON, JavaScript (single, double and template literals), SQL (standard and MySQL) and shells (POSIX, bash, PowerShell, cmd). Free and in your browser.",
    keywords: ["escape string", "json escape", "javascript escape", "sql escape", "shell escape", "bash quote", "unescape", "backslash"],
    about: [
      "Putting text inside quotes in another language means some characters have to be written differently, or the text will end early or be misread. The rules differ from language to language, which is why this is so easy to get wrong by hand.",
      "For SQL, escaping a value is a fallback, not a defence: use parameterised queries wherever you can. The same goes for shells, where passing arguments as a list beats building a command line from strings.",
      "Each format can also be reversed, so you can paste an escaped string from a log or a config file and read what it really says.",
    ],
  },
  {
    slug: "text-inspector",
    name: "Line endings",
    punch: "Line endings",
    family: "format",
    title: "Line-ending and encoding inspector",
    seoTitle: "Line Ending and Encoding Inspector: CRLF, LF, BOM and Hidden Characters",
    summary: "Reveal CRLF vs LF, a BOM, and invisible characters in text.",
    description:
      "Inspect text or a file for line endings (CRLF, LF, CR), a byte order mark, its encoding and hidden characters such as zero-width spaces and non-breaking spaces. Convert and clean it in your browser.",
    keywords: ["crlf to lf", "line endings", "bom", "byte order mark", "zero width space", "invisible characters", "non-breaking space", "dos2unix", "encoding detector"],
    about: [
      "Windows ends each line with two characters, carriage return and line feed (CRLF). Unix, Linux and macOS use a line feed alone (LF). Mixing them causes noisy diffs, shell scripts that fail with “bad interpreter”, and CSV files with stray characters.",
      "A byte order mark is an invisible character some editors put at the start of a file. In UTF-8 it is never needed and often trips up parsers, which then report an unexpected character at line 1, column 1.",
      "Other invisible characters arrive by copy and paste: zero-width spaces, non-breaking spaces, directional marks. They make strings that look identical compare as different. This tool shows every one of them, where it is, and can strip them out.",
      "Open a file rather than pasting when line endings matter: browsers convert CRLF to LF in text boxes, and the tool can only see the file's real bytes when it reads the file itself.",
    ],
  },
  {
    slug: "chmod",
    name: "chmod",
    punch: "chmod",
    family: "system",
    title: "chmod calculator",
    seoTitle: "Chmod Calculator: Unix Permissions in Octal and Symbolic Form",
    summary: "Work out Unix file permissions in octal and rwx notation.",
    description:
      "Chmod calculator for Unix and Linux file permissions. Tick the boxes or type 755 or rwxr-xr-x to convert between octal and symbolic notation, with setuid, setgid and sticky bits and a plain explanation.",
    keywords: ["file permissions", "chmod 755", "chmod 644", "rwx", "octal permissions", "linux permissions", "umask", "setuid", "sticky bit"],
    about: [
      "Every file on a Unix system has three sets of permissions: for its owner, for its group and for everyone else. Each set is three switches: read (4), write (2) and execute (1). Add the numbers up and you get one octal digit per set, so 755 means the owner can do everything and the rest can read and execute.",
      "For a directory, “execute” means being allowed to enter it, and “write” means being allowed to create and delete files inside.",
      "A fourth, leading digit holds three special bits. setuid and setgid make a program run with its owner's or group's rights, and the sticky bit on a directory stops users deleting each other's files.",
    ],
  },
  {
    slug: "cron",
    name: "Cron explainer",
    punch: "cron",
    family: "system",
    title: "Cron expression explainer",
    seoTitle: "Cron Expression Explainer: Plain English and Next Run Times",
    summary: "Read a cron schedule in plain language and see its next runs.",
    description:
      "Paste a cron expression to get a plain-language description, a field-by-field breakdown and the next run times in your time zone or UTC. Supports ranges, steps, names and @daily shortcuts.",
    keywords: ["crontab", "cron schedule", "cron syntax", "cron parser", "cron next run", "schedule expression", "github actions schedule"],
    about: [
      "A cron expression has five fields: minute, hour, day of the month, month and day of the week. Each can be a value, a list (1,15), a range (1-5), a step (*/10) or * for “every”. Some schedulers add a seconds field at the front, which is supported here too.",
      "One rule surprises nearly everyone. If both the day of the month and the day of the week are restricted, the job runs when either matches, not when both do. “0 0 13 * 5” fires on the 13th and on every Friday.",
      "The run times are calculated in your local time zone by default, the way a cron daemon on your own machine would. Hosted schedulers such as GitHub Actions run in UTC, so switch the clock to compare.",
    ],
  },
];

const bySlug = new Map<string, Tool>(TOOLS.map((tool) => [tool.slug, tool]));

export const findTool = (slug: string): Tool | undefined => bySlug.get(slug);

/** The list and the type of the slugs come from the same place, so there always is one. */
export const getTool = (slug: Slug): Tool => bySlug.get(slug) as Tool;

export const isSlug = (slug: unknown): slug is Slug => typeof slug === "string" && bySlug.has(slug);

export const toolHref = (slug: Slug): string => `/tools/${slug}/`;

export const toolsOf = (family: Family): Tool[] => TOOLS.filter((tool) => tool.family === family);

/** The other cards of the family first, then what comes next in the deck. */
export function relatedTools(slug: Slug, count = 4): Tool[] {
  const { family } = getTool(slug);
  const after = TOOLS.slice(TOOLS.findIndex((tool) => tool.slug === slug) + 1);
  const near = [...toolsOf(family), ...after, ...TOOLS].filter((tool) => tool.slug !== slug);
  return [...new Set(near)].slice(0, count);
}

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
