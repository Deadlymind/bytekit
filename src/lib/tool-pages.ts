import type { Slug } from "./tools";
// What only the page of a tool says. The lists of tools go to every visitor, these texts do not.

export interface ToolPage {
  /** Browser tab and search result title. */
  seoTitle: string;
  /** Meta description. */
  description: string;
  /** A few short paragraphs explaining the tool, shown under it. */
  about: string[];
}

export const TOOL_PAGES: Record<Slug, ToolPage> = {
  base64: {
    seoTitle: "Base64 Encode and Decode Online (Text and Files)",
    description:
      "Free Base64 encoder and decoder that runs in your browser. UTF-8 safe, standard and URL-safe alphabets, file to Base64 and data URLs, with an image preview. Nothing is uploaded.",
    about: [
      "Base64 writes binary data using 64 printable characters, so that it survives systems that only handle text: email bodies, JSON fields, data URLs, HTTP headers. Every three bytes become four characters, which makes the result about a third larger than the original.",
      "The URL-safe alphabet (RFC 4648, section 5) swaps + and / for - and _ and usually drops the = padding. It is the form used in JWTs and in file names. The decoder here accepts either alphabet, with or without padding, and ignores line breaks.",
      "Text is converted to UTF-8 before encoding, so accents, emoji and non-Latin scripts round-trip correctly. That is the usual stumbling block with the browser's own btoa function, which only accepts Latin-1.",
    ],
  },
  "url-encode": {
    seoTitle: "URL Encode and Decode Online (Percent-Encoding)",
    description:
      "Free URL encoder and decoder. Percent-encode a query value, a whole URL or form data, and decode it back, with clear handling of + signs and broken sequences. Runs in your browser.",
    about: [
      "A URL may only contain a limited set of characters. Anything else, including spaces, accents and characters that have a special role such as & and =, is written as a percent sign followed by the byte value in hex: a space becomes %20.",
      "Which characters get encoded depends on where the text is going. A single query value needs everything special encoded (the “component” mode, the same as JavaScript's encodeURIComponent). A complete URL should keep its structure, so : / ? & = are left alone. HTML forms use a third variant where a space becomes +.",
      "Decoding never fails here: a % that is not followed by two hex digits, or bytes that are not valid UTF-8, are left as they are and counted, so you can see exactly where the input is damaged.",
    ],
  },
  "html-entities": {
    seoTitle: "HTML Entity Encoder and Decoder (Escape and Unescape HTML)",
    description:
      "Escape HTML special characters, convert symbols to named or numeric entities, and decode entities back to text. Handles every named HTML5 entity. Free, in your browser.",
    about: [
      "Five characters have a special meaning in HTML: & < > \" and '. To show them as text, or to put user input safely into a page, they are written as entities such as &lt;. That is the minimal mode, and it is what you want for escaping.",
      "Entities can also stand for any other character, either by name (&copy; for ©) or by number (&#169; or &#xA9;). Encoding everything outside ASCII is useful when a file's character encoding cannot be trusted.",
      "Decoding understands named, decimal and hex references. Names that are not in the built-in table are resolved with the browser's own HTML parser, which knows the full list in the HTML standard.",
    ],
  },
  "unicode-escape": {
    seoTitle: "Unicode Escape Converter: \\uXXXX, Code Points and UTF-8 Bytes",
    description:
      "Convert text to and from Unicode escapes: \\uXXXX for JavaScript and JSON, \\u{…}, Python \\U, CSS escapes, U+ code points, and UTF-8 or UTF-16 bytes in hex. With a per-character breakdown.",
    about: [
      "Source code and config files often have to stay ASCII-only, so other characters are written as escapes. JavaScript, JSON, Java and C# use \\u followed by four hex digits of a UTF-16 code unit; characters beyond U+FFFF, such as most emoji, need two of them (a surrogate pair).",
      "Newer syntaxes name the code point directly: \\u{1F600} in JavaScript, Rust and Swift, \\U0001F600 in Python and C. The byte views show how the same character is stored: one to four bytes in UTF-8, one or two 16-bit units in UTF-16.",
      "The table under the converter lists each character with its code point, bytes and a short classification, which helps when a string contains something that cannot be seen.",
    ],
  },
  compress: {
    seoTitle: "Gzip and Deflate Online: Compress and Decompress Text and Files",
    description:
      "Compress and decompress gzip, zlib and raw deflate in your browser. Text or files in, Base64 or a file out, with the sizes before and after. Nothing is uploaded.",
    about: [
      "Gzip, zlib and raw deflate are three wrappers around the same method. Gzip adds a header and a checksum and is what web servers send; zlib is the shorter wrapper that HTTP calls “deflate”; raw deflate has no wrapper at all and is used in SAML requests and ZIP files.",
      "Compressed data is binary, so text boxes show it as Base64. The size counts the real bytes and not the Base64 characters, which take a third more room.",
      "Short texts often grow, because the wrapper alone takes 18 bytes with gzip. A page of prose ends at about half of its size, and a long JSON file, which repeats its names, at about a quarter.",
    ],
  },
  "url-parser": {
    seoTitle: "URL Parser: Split a URL and Edit Its Query Parameters",
    description:
      "Paste a URL to see its scheme, host, port, path, query parameters and fragment. Edit any part or parameter in a table and the URL is rebuilt as you type. Free and private.",
    about: [
      "A URL packs several things into one line: the scheme (https), optional credentials, the host and port, a path, a query string of key=value pairs and a fragment after the #. Long tracking links and API calls are much easier to read once they are split up.",
      "Every part is editable. Change the host, drop a parameter, fix a typo in a value or add a new pair, and the full URL is rebuilt with the correct escaping. Repeated keys and their order are kept, because some servers depend on them.",
      "Parsing uses the same URL standard your browser follows, so what you see here is how a browser will interpret the address.",
    ],
  },
  jwt: {
    seoTitle: "JWT Decoder: Inspect and Verify JSON Web Tokens Privately",
    description:
      "Decode a JSON Web Token in your browser: header, payload and signature, with exp, iat and nbf shown as dates and an expired check. Verify HS256, HS384 and HS512 signatures with a secret. The token is never sent anywhere.",
    about: [
      "A JSON Web Token is three Base64URL strings joined by dots: a header that names the signing algorithm, a payload of claims, and a signature. The first two are only encoded, not encrypted, so anyone holding the token can read them. That is what this tool does.",
      "Time claims are numbers of seconds since 1970. They are shown here as dates, with a plain statement of whether the token has expired (exp), is not valid yet (nbf) and when it was issued (iat).",
      "For tokens signed with HS256, HS384 or HS512 you can paste the shared secret to check the signature. Tokens signed with RSA or ECDSA keys (RS256, ES256 and so on) can be read but not verified here.",
      "Tokens are credentials. This page has no backend: decoding and verification happen in your browser's memory, the token and the secret are never stored, and you can confirm in your browser's network panel that nothing is sent.",
    ],
  },
  "http-headers": {
    seoTitle: "HTTP Header Reader: Cache-Control, Set-Cookie and CSP Explained",
    description:
      "Paste HTTP headers and read what each part does: Cache-Control, Set-Cookie, Content-Security-Policy, HSTS and more, with warnings about the settings that cause trouble.",
    about: [
      "Response headers tell the browser what to keep, what to send back and what to refuse. Each one packs several instructions into one line, separated by commas or semicolons. This page takes the line apart and says what every instruction does.",
      "Things that contradict each other, or that browsers ignore, are marked: a cookie with SameSite=None but without Secure, a Cache-Control that says no-store and max-age at once, a policy that allows 'unsafe-inline' scripts.",
      "Paste one header or a whole block, for example from the network panel of your browser or from curl -I. A policy is read for what it says. Whether your pages still work under it can only be seen on the pages themselves.",
    ],
  },
  subnet: {
    seoTitle: "Subnet Calculator for IPv4 and IPv6: CIDR, Range, Mask and Hosts",
    description:
      "Work out the network, broadcast address, usable range, netmask and size of an IPv4 or IPv6 block, split it into smaller ones, and check whether an address belongs to it.",
    about: [
      "The number after the slash says how many leading bits belong to the network. The rest are free for hosts: a /24 leaves 8 bits, which is 256 addresses.",
      "In an ordinary IPv4 block the first address names the network and the last one is the broadcast address, so two fewer can be given to machines. A /31 is the exception, made for links between two routers, and a /32 is one single address.",
      "IPv6 has no broadcast address. Networks are usually a /64. One of them holds 2⁶⁴ addresses, as many as all of IPv4 multiplied by itself.",
    ],
  },
  "http-status": {
    seoTitle: "HTTP Status Codes: Complete Searchable Reference",
    description:
      "Searchable reference of HTTP status codes from 100 to 511, plus common unofficial ones. Each code has a plain description, a practical tip and the specification that defines it.",
    about: [
      "The first digit of a status code gives its class: 1xx informational, 2xx success, 3xx redirection, 4xx a problem with the request, 5xx a problem on the server. A client that does not recognise a specific code can still act on the class.",
      "Some pairs are easy to mix up. 401 means the caller is not authenticated and 403 means they are, but may not do this. 301 and 308 are permanent redirects and 302 and 307 temporary ones; 307 and 308 guarantee that the method is not changed to GET.",
    ],
  },
  "mime-types": {
    seoTitle: "MIME Type Lookup: File Extension to Content-Type",
    description:
      "Look up the MIME type (Content-Type) for a file extension, or find the extensions for a media type. Covers common web, document, image, audio, video, font and archive formats.",
    about: [
      "A MIME type, also called a media type, tells software what kind of data it is receiving. A web server sends it in the Content-Type header, and browsers rely on it rather than on the file extension to decide whether to render, play or download a response.",
      "Getting it wrong has visible effects: a stylesheet served as text/plain is ignored, a WebAssembly module needs application/wasm to compile while streaming, and JSON sent as text/html may be handled as a page.",
      "Text formats should also state their character encoding, for example text/html; charset=utf-8. Look up one type, and the whole header line is there to copy.",
    ],
  },
  hash: {
    seoTitle: "Hash Generator: MD5, SHA-1, SHA-256, SHA-384, SHA-512 and HMAC",
    description:
      "Compute MD5, SHA-1, SHA-256, SHA-384 and SHA-512 hashes of text or files of any size, HMAC with a secret key, hex or Base64 output, and compare against an expected checksum. Files never leave your device.",
    about: [
      "A hash function turns any amount of data into a short fixed-size fingerprint. The same input always gives the same hash, and a single changed bit gives a completely different one, which makes hashes ideal for checking that a download arrived intact.",
      "MD5 and SHA-1 are broken for security purposes: it is practical to create two different files with the same hash. They are still fine for spotting accidental corruption, but use SHA-256 or longer wherever someone might tamper with the data. None of these is suitable for storing passwords; that needs a deliberately slow function such as Argon2 or bcrypt.",
      "HMAC mixes a secret key into the hash so that only someone who knows the key can produce or check it. It is how webhooks and API requests are commonly signed.",
      "Files can have any size. Large ones are read and hashed piece by piece, so memory use stays flat, and nothing is uploaded.",
    ],
  },
  uuid: {
    seoTitle: "UUID Generator: v4, v7, ULID and NanoID in Bulk, plus Inspector",
    description:
      "Generate UUID v4, time-ordered UUID v7, ULID and NanoID identifiers in bulk using your browser's cryptographic random source. Inspect any UUID to see its version, variant and embedded timestamp.",
    about: [
      "A version 4 UUID is 122 random bits. It is the default choice when all you need is uniqueness. A version 7 UUID starts with a millisecond timestamp, so IDs sort in the order they were made, which keeps database indexes compact.",
      "ULID carries the same idea in a different spelling: 26 characters of Crockford Base32 that sort as text. NanoID is a shorter random ID with a URL-friendly alphabet; you choose the length and the characters.",
      "Every ID is made from crypto.getRandomValues, the browser's cryptographically secure generator, not Math.random.",
      "The inspector reads an existing UUID or ULID and tells you its version and variant, and for versions 1, 6 and 7 the moment it was created.",
    ],
  },
  certificate: {
    seoTitle: "Certificate Decoder: Read PEM and DER Certificates, CSRs and Keys",
    description:
      "Read X.509 certificates, certificate requests, public and private keys and SSH keys in your browser: names, validity, key size, usage and SHA-256 fingerprints. Nothing is uploaded.",
    about: [
      "A certificate ties a public key to one or more names and carries the signature of whoever vouches for it. PEM is the text form between the BEGIN and END lines, DER the same data as bare bytes.",
      "Browsers only look at the list of alternative names. The common name in the subject is kept for people. This page shows both and says when they differ.",
      "The certificate is read, not trusted: the signature is not checked against a list of authorities, and nobody is asked whether the certificate was withdrawn. Private keys are described by kind and size only. Their secret numbers are never shown or stored.",
    ],
  },
  timestamp: {
    seoTitle: "Unix Timestamp Converter: Epoch to Date, ISO 8601 and Time Zones",
    description:
      "Convert Unix timestamps in seconds, milliseconds, microseconds or nanoseconds to dates and back. ISO 8601, any time zone, relative time and a live clock. Free and private.",
    about: [
      "Unix time counts seconds since midnight UTC on 1 January 1970. It has no time zone, which is why it is the usual way to store a moment in logs, databases and APIs. JavaScript and Java count milliseconds instead; some systems use micro- or nanoseconds.",
      "The converter works out the unit from the size of the number (you can override it) and also reads ISO 8601 and most other date formats. Results are shown in UTC and in the time zone you pick, with the correct offset for that date including daylight saving time.",
      "To go the other way, pick a date and time in any zone and get its timestamp.",
    ],
  },
  "number-base": {
    seoTitle: "Number Base Converter: Binary, Octal, Decimal and Hex (Any Size)",
    description:
      "Convert between binary, octal, decimal, hexadecimal and any base up to 36. Works with integers of any size, and shows a clickable bit view with signed and unsigned readings.",
    about: [
      "The same number can be written in any base. Decimal uses ten digits, binary two, octal eight and hexadecimal sixteen (0–9 and a–f). Hex is popular because each digit is exactly four bits, so a byte is always two hex digits.",
      "Type in any field and the others update. Numbers are held as arbitrary-size integers, so a 256-bit hash or a 20-digit ID converts exactly, with none of the rounding you get from ordinary floating-point numbers above 2⁵³.",
      "The bit view lays the value out in a fixed width. Click a bit to flip it, and read the same bits as an unsigned number or as a two's complement signed one.",
    ],
  },
  color: {
    seoTitle: "Colour Converter: HEX, RGB, HSL and OKLCH",
    description:
      "Convert colours between HEX, RGB, HSL and OKLCH with alpha, see a live preview and WCAG contrast against black and white. Free colour converter that runs in your browser.",
    about: [
      "HEX and RGB describe a colour by how much red, green and blue light to mix. HSL describes the same colours by hue, saturation and lightness, which is easier to adjust by hand.",
      "OKLCH is a newer CSS notation built on a model of human vision. Its lightness matches what the eye perceives, so two colours with the same L look equally bright, which makes it a good basis for palettes and themes. It can also describe colours outside the sRGB range; those are flagged here and brought into range by reducing chroma.",
      "Type in any field, or use the picker. The contrast ratios show how readable the colour is as text on white and on black, by the WCAG 2 formula.",
    ],
  },
  "data-size": {
    seoTitle: "Data Size Converter: Bytes, KB, MB, GB, KiB, MiB, GiB and Bits",
    description:
      "Convert data sizes between bits, bytes, kilobytes, megabytes, gigabytes and the binary units KiB, MiB and GiB. Includes a download time estimate. Free, in your browser.",
    about: [
      "There are two families of units. The SI ones step by 1,000: a megabyte (MB) is a million bytes. The binary ones step by 1,024: a mebibyte (MiB) is 1,048,576 bytes. Disk makers and network speeds use SI, while memory sizes and some operating systems use binary, sometimes under the SI names, which is why a “500 GB” disk shows up as about 465 “GB”.",
      "Network speeds are measured in bits, not bytes: a 100 Mbit/s line moves 12.5 megabytes per second at best. By convention a lowercase b means bits and an uppercase B means bytes.",
    ],
  },
  duration: {
    seoTitle: "Duration Converter: Seconds, Minutes, Hours, Days and ISO 8601",
    description:
      "Convert durations between nanoseconds, milliseconds, seconds, minutes, hours, days and weeks. Reads “1h 30m”, clock format and ISO 8601 durations such as PT1H30M.",
    about: [
      "Timeouts, cache lifetimes and intervals turn up in whatever unit an API happens to want: 86400 seconds, 300000 milliseconds, PT15M. This converter reads any of those and shows the rest.",
      "Input can be a number with a unit, several units together (1d 2h 30m), a clock time (1:30:00) or an ISO 8601 duration. Months and years are approximate, because their real length varies; they use the average Gregorian values.",
    ],
  },
  json: {
    seoTitle: "JSON Formatter: Indent, Minify and Check JSON Without Losing Digits",
    description:
      "Format, minify and validate JSON in your browser. Long numbers keep all their digits, duplicate keys are reported, and errors point to the line and column.",
    about: [
      "The formatter only moves the space between the values. Numbers and texts are copied character by character, so a 20-digit ID or a price such as 1.10 comes out exactly as it went in. A tool that reads JSON into numbers first would round the one and shorten the other.",
      "When something is wrong, you get the line, the column and what was expected there. The usual suspects are a comma after the last item, single quotes, and comments, none of which JSON allows.",
      "The same key twice in one object is not an error, but most programs silently keep only the last one. That is reported as well.",
    ],
  },
  "query-to-json": {
    seoTitle: "Query String and Form Data to JSON Converter",
    description:
      "Convert a URL query string or URL-encoded form data to JSON, with nested objects and arrays from bracket notation, and convert JSON back to a query string. Free, in your browser.",
    about: [
      "Query strings and form posts are flat lists of key=value pairs. Frameworks add conventions on top to carry structure: user[name]=Ada for nested objects, tags[]=a&tags[]=b for arrays. This converter understands those and builds the JSON a server-side parser would give you.",
      "You can paste a whole URL, just the part after the ?, a request body, or the “key: value” lines that browser developer tools show for form data.",
      "Values in a query string are always text. Turn on type detection to convert true, false, null and plain numbers into JSON values; anything ambiguous, such as 007 or a 20-digit ID, stays a string.",
    ],
  },
  "string-escape": {
    seoTitle: "String Escape Tool for JSON, JavaScript, SQL and Shell",
    description:
      "Escape and unescape strings for JSON, JavaScript (single, double and template literals), SQL (standard and MySQL) and shells (POSIX, bash, PowerShell, cmd). Free and in your browser.",
    about: [
      "Putting text inside quotes in another language means some characters have to be written differently, or the text will end early or be misread. The rules differ from language to language, which is why this is so easy to get wrong by hand.",
      "For SQL, escaping a value is a fallback, not a defence: use parameterised queries wherever you can. The same goes for shells, where passing arguments as a list beats building a command line from strings.",
      "Each format can also be reversed, so you can paste an escaped string from a log or a config file and read what it really says.",
    ],
  },
  "text-inspector": {
    seoTitle: "Line Ending and Encoding Inspector: CRLF, LF, BOM and Hidden Characters",
    description:
      "Inspect text or a file for line endings (CRLF, LF, CR), a byte order mark, its encoding and hidden characters such as zero-width spaces and non-breaking spaces. Convert and clean it in your browser.",
    about: [
      "Windows ends each line with two characters, carriage return and line feed (CRLF). Unix, Linux and macOS use a line feed alone (LF). Mixing them causes noisy diffs, shell scripts that fail with “bad interpreter”, and CSV files with stray characters.",
      "A byte order mark is an invisible character some editors put at the start of a file. In UTF-8 it is never needed and often trips up parsers, which then report an unexpected character at line 1, column 1.",
      "Other invisible characters arrive by copy and paste: zero-width spaces, non-breaking spaces, directional marks. They make strings that look identical compare as different. This tool shows every one of them, where it is, and can strip them out.",
      "Open a file rather than pasting when line endings matter: browsers convert CRLF to LF in text boxes, and the tool can only see the file's real bytes when it reads the file itself.",
    ],
  },
  chmod: {
    seoTitle: "Chmod Calculator: Unix Permissions in Octal and Symbolic Form",
    description:
      "Chmod calculator for Unix and Linux file permissions. Tick the boxes or type 755 or rwxr-xr-x to convert between octal and symbolic notation, with setuid, setgid and sticky bits and a plain explanation.",
    about: [
      "Every file on a Unix system has three sets of permissions: for its owner, for its group and for everyone else. Each set is three switches: read (4), write (2) and execute (1). Add the numbers up and you get one octal digit per set, so 755 means the owner can do everything and the rest can read and execute.",
      "For a directory, “execute” means being allowed to enter it, and “write” means being allowed to create and delete files inside.",
      "A fourth, leading digit holds three special bits. setuid and setgid make a program run with its owner's or group's rights, and the sticky bit on a directory stops users deleting each other's files.",
    ],
  },
  cron: {
    seoTitle: "Cron Expression Explainer: Plain English and Next Run Times",
    description:
      "Paste a cron expression to get a plain-language description, a field-by-field breakdown and the next run times in your time zone or UTC. Supports ranges, steps, names and @daily shortcuts.",
    about: [
      "A cron expression has five fields: minute, hour, day of the month, month and day of the week. Each can be a value, a list (1,15), a range (1-5), a step (*/10) or * for “every”. Some schedulers add a seconds field at the front, which is supported here too.",
      "One rule surprises nearly everyone. If both the day of the month and the day of the week are restricted, the job runs when either matches, not when both do. “0 0 13 * 5” fires on the 13th and on every Friday.",
      "The run times are calculated in your local time zone by default, the way a cron daemon on your own machine would. Hosted schedulers such as GitHub Actions run in UTC, so switch to UTC to compare.",
    ],
  },
};
