/** MIME type lookup: extension to media type and back. */

export interface MimeEntry {
  type: string;
  /** Extensions without the dot; the first is the usual one. */
  extensions: string[];
  label: string;
  category: "text" | "image" | "audio" | "video" | "font" | "application" | "archive" | "document" | "code";
  /** True when browsers compress it well (text-based formats). */
  compressible?: boolean;
  note?: string;
}

// type | extensions | label | category | flags (c = compressible) | note
const RAW = `
text/html|html htm|HTML document|text|c
text/css|css|CSS stylesheet|code|c
text/javascript|js mjs cjs|JavaScript|code|c|The standard type since RFC 9239. application/javascript is obsolete.
application/json|json map|JSON|code|c
application/ld+json|jsonld|JSON-LD linked data|code|c
application/manifest+json|webmanifest|Web app manifest|code|c
application/xml|xml xsl xsd|XML|code|c|text/xml is an alias.
application/xhtml+xml|xhtml|XHTML document|text|c
text/plain|txt text log conf ini|Plain text|text|c
text/csv|csv|Comma-separated values|text|c
text/tab-separated-values|tsv|Tab-separated values|text|c
text/markdown|md markdown|Markdown|text|c
application/yaml|yaml yml|YAML|code|c|The standard type since RFC 9512. text/yaml is an older name for it.
application/toml|toml|TOML|code|c
text/calendar|ics|iCalendar event|text|c
text/vcard|vcf|vCard contact|text|c
text/vtt|vtt|WebVTT subtitles|text|c
application/x-subrip|srt|SubRip subtitles|text|c
text/event-stream||Server-sent events stream|text|c
application/rss+xml|rss|RSS feed|code|c
application/atom+xml|atom|Atom feed|code|c
application/graphql|graphql gql|GraphQL query|code|c
application/sql|sql|SQL|code|c
application/x-sh|sh bash|Shell script|code|c
text/x-python|py|Python source|code|c
text/x-typescript|ts tsx|TypeScript source|code|c|Not registered. Servers often send video/mp2t for .ts, which is the MPEG transport stream type.
text/jsx|jsx|JSX source|code|c
text/x-c|c h|C source|code|c
text/x-java-source|java|Java source|code|c
text/x-go|go|Go source|code|c
text/x-rust|rs|Rust source|code|c
application/x-httpd-php|php|PHP script|code|c
application/wasm|wasm|WebAssembly module|application||Must be served with this exact type for streaming compilation.
application/octet-stream|bin dat|Arbitrary binary data|application||The fallback type. Browsers download it rather than display it.
application/x-www-form-urlencoded||URL-encoded form body|application|c|Default encoding for HTML forms.
multipart/form-data||Form body with file uploads|application
application/pdf|pdf|PDF document|document
application/rtf|rtf|Rich Text Format|document|c
application/msword|doc dot|Word document (legacy)|document
application/vnd.openxmlformats-officedocument.wordprocessingml.document|docx|Word document|document
application/vnd.ms-excel|xls xlt|Excel workbook (legacy)|document
application/vnd.openxmlformats-officedocument.spreadsheetml.sheet|xlsx|Excel workbook|document
application/vnd.ms-powerpoint|ppt pps|PowerPoint presentation (legacy)|document
application/vnd.openxmlformats-officedocument.presentationml.presentation|pptx|PowerPoint presentation|document
application/vnd.oasis.opendocument.text|odt|OpenDocument text|document
application/vnd.oasis.opendocument.spreadsheet|ods|OpenDocument spreadsheet|document
application/vnd.oasis.opendocument.presentation|odp|OpenDocument presentation|document
application/epub+zip|epub|EPUB e-book|document
application/zip|zip|ZIP archive|archive
application/gzip|gz tgz|gzip archive|archive
application/x-tar|tar|tar archive|archive
application/x-bzip2|bz2|bzip2 archive|archive
application/x-xz|xz|xz archive|archive
application/zstd|zst|Zstandard archive|archive
application/x-7z-compressed|7z|7-Zip archive|archive
application/vnd.rar|rar|RAR archive|archive
application/java-archive|jar war|Java archive|archive
application/vnd.android.package-archive|apk|Android app package|archive
application/x-apple-diskimage|dmg|macOS disk image|archive
application/x-msdownload|exe dll|Windows executable|application
application/x-iso9660-image|iso|ISO disk image|archive
application/x-sqlite3|sqlite db|SQLite database|application
application/protobuf|proto|Protocol Buffers|application
application/x-ndjson|ndjson jsonl|Newline-delimited JSON|code|c
application/x-pem-file|pem key|PEM certificate or key|application|c
application/pkcs12|p12 pfx|PKCS #12 certificate bundle|application
application/x-x509-ca-cert|crt cer der|Certificate|application||What servers send. The registered name is application/pkix-cert.
image/png|png|PNG image|image
image/jpeg|jpg jpeg jpe jfif|JPEG image|image
image/gif|gif|GIF image|image
image/webp|webp|WebP image|image
image/avif|avif|AVIF image|image
image/svg+xml|svg svgz|SVG vector image|image|c
image/x-icon|ico cur|Icon|image||image/vnd.microsoft.icon is the registered name; image/x-icon is what browsers expect.
image/bmp|bmp|Bitmap image|image|c
image/tiff|tif tiff|TIFF image|image
image/heic|heic|HEIC image|image
image/heif|heif|HEIF image|image
image/jxl|jxl|JPEG XL image|image
image/apng|apng|Animated PNG|image
image/vnd.adobe.photoshop|psd|Photoshop document|image
audio/mpeg|mp3|MP3 audio|audio
audio/mp4|m4a|MPEG-4 audio|audio
audio/aac|aac|AAC audio|audio
audio/ogg|oga ogg opus|Ogg audio|audio
audio/wav|wav|WAV audio|audio
audio/webm|weba|WebM audio|audio
audio/flac|flac|FLAC audio|audio
audio/midi|mid midi|MIDI|audio
video/mp4|mp4 m4v|MPEG-4 video|video
video/webm|webm|WebM video|video
video/ogg|ogv|Ogg video|video
video/quicktime|mov qt|QuickTime video|video
video/x-msvideo|avi|AVI video|video
video/x-matroska|mkv|Matroska video|video||The registered name since RFC 9559 is video/matroska.
video/mpeg|mpeg mpg|MPEG video|video
video/mp2t|m2ts mts|MPEG transport stream|video||Also the registered type for .ts, which collides with TypeScript.
video/3gpp|3gp|3GPP video|video
application/vnd.apple.mpegurl|m3u8|HLS playlist|video|c
application/dash+xml|mpd|MPEG-DASH manifest|video|c
font/woff2|woff2|WOFF2 font|font
font/woff|woff|WOFF font|font
font/ttf|ttf|TrueType font|font|c
font/otf|otf|OpenType font|font|c
application/vnd.ms-fontobject|eot|Embedded OpenType font|font
model/gltf+json|gltf|glTF 3D model|application|c
model/gltf-binary|glb|Binary glTF 3D model|application
`;

export const MIME_TYPES: MimeEntry[] = RAW.trim()
  .split("\n")
  .map((line) => {
    const [type, extensions, label, category, flags, note] = line.split("|");
    return {
      type,
      extensions: extensions ? extensions.split(" ") : [],
      label,
      category: category as MimeEntry["category"],
      compressible: flags === "c",
      note: note || undefined,
    };
  });

const ALIASES: Record<string, string> = {
  "application/javascript": "text/javascript",
  "application/x-javascript": "text/javascript",
  "text/xml": "application/xml",
  "image/jpg": "image/jpeg",
  "image/vnd.microsoft.icon": "image/x-icon",
  "audio/mp3": "audio/mpeg",
  "audio/x-wav": "audio/wav",
  "application/x-gzip": "application/gzip",
  "application/x-zip-compressed": "application/zip",
  "text/yaml": "application/yaml",
  "text/x-yaml": "application/yaml",
  "application/x-yaml": "application/yaml",
  "application/pkix-cert": "application/x-x509-ca-cert",
  "application/vnd.sqlite3": "application/x-sqlite3",
  "video/matroska": "video/x-matroska",
  "text/x-markdown": "text/markdown",
  "application/x-font-woff": "font/woff",
  "application/font-woff2": "font/woff2",
};

/** Looks up a file name or extension (`photo.JPG`, `.jpg`, `jpg`). */
export function mimeForExtension(nameOrExtension: string): MimeEntry | undefined {
  const text = nameOrExtension.trim().toLowerCase();
  const ext = text.includes(".") ? text.slice(text.lastIndexOf(".") + 1) : text;
  if (ext === "") return undefined;
  if (ext === "ts" || ext === "tsx") return MIME_TYPES.find((m) => m.type === "text/x-typescript");
  return MIME_TYPES.find((m) => m.extensions.includes(ext));
}

/** Looks up a media type, ignoring parameters such as `; charset=utf-8` and following common aliases. */
export function mimeForType(type: string): MimeEntry | undefined {
  const clean = type.trim().toLowerCase().split(";")[0].trim();
  const canonical = ALIASES[clean] ?? clean;
  return MIME_TYPES.find((m) => m.type === canonical);
}

export function searchMime(query: string, translate: (text: string) => string = () => ""): MimeEntry[] {
  const q = query.trim().toLowerCase().replace(/^\./, "");
  if (q === "") return MIME_TYPES;
  const byType = mimeForType(q);
  const words = q.split(/\s+/);
  const scored = MIME_TYPES.map((entry) => {
    let score = 0;
    if (entry === byType) score = 100;
    else if (entry.extensions.includes(q)) score = 90;
    else if (entry.extensions.some((e) => e.startsWith(q))) score = 60;
    else if (entry.type.includes(q)) score = 50;
    else {
      const haystack = `${entry.type} ${entry.extensions.join(" ")} ${entry.label} ${entry.category} ${translate(entry.label)} ${translate(entry.category)} ${translate(entry.note ?? "")}`.toLowerCase();
      if (words.every((w) => haystack.includes(w))) score = 30;
    }
    return { entry, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((s) => s.entry);
}

/** A ready-to-use Content-Type header value. Text formats get a UTF-8 charset. */
export function contentTypeHeader(entry: MimeEntry): string {
  const textual = entry.type.startsWith("text/") || /(json|xml|javascript)$/.test(entry.type);
  return textual ? `${entry.type}; charset=utf-8` : entry.type;
}
