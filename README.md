# ByteKit

**Live site: [bytekit.deadlymind.com](https://bytekit.deadlymind.com)**

A free set of everyday developer utilities (encode, decode, hash, convert) that runs entirely in the browser. There is no backend, database, authentication, analytics or paid API: whatever you type, paste or open is processed on your device and never leaves it.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and the new one. The button in the header changes between them, and a cookie remembers the choice. This branch holds the classic design; the new one is in the branch [`new-design`](https://github.com/Deadlymind/bytekit/tree/new-design). `.github/workflows/publish.yml` builds both and publishes them together, and `src/design/` explains how the change works.

## Features

Twenty tools, each on its own statically exported page with its own URL, title and description, plus a searchable index and a command palette (`Ctrl+K`, `⌘K` or `/`).

**Encode and decode**

- **Base64**: encode and decode text (UTF-8 safe) and files, standard and URL-safe alphabets, optional padding and line wrapping, `data:` URLs, and an image preview when the decoded data is an image.
- **URL encode**: percent-encode or decode a value (`encodeURIComponent`), a whole URL (`encodeURI`), form data (`+` for spaces) or every byte.
- **HTML entities**: escape the special characters, all non-ASCII or everything, with named, decimal or hex entities; decode named and numeric entities.
- **Unicode escapes**: `\uXXXX`, `\u{…}`, Python and CSS escapes, `U+` code points, UTF-8 and UTF-16 bytes, with a character-by-character table.
- **String escaper**: JSON, JavaScript (single, double, template), SQL (standard and MySQL), POSIX shell, ANSI-C `$'…'`, PowerShell and cmd, both ways.

**Web and HTTP**

- **URL parser**: splits a URL into scheme, host, port, path, query and fragment. Every part and every query parameter is editable, and the URL is rebuilt as you type. Sort parameters or strip tracking parameters in one click.
- **JWT decoder**: header, payload and signature split out and coloured; claims explained, with `exp`, `iat` and `nbf` as readable dates and a clear "valid / expired / not yet valid" verdict; optional HS256, HS384 and HS512 signature verification with a pasted secret. Decoding only. The token and secret stay in the tab's memory and are never stored or sent.
- **HTTP status codes**: a searchable reference of 67 codes with what each means and when to use it.
- **MIME types**: look up a media type by extension, file name or type, with the ready-made `Content-Type` header.
- **Query string to JSON**: turns a query string or form data into JSON (nested `a[b]`, arrays, dot paths, optional type detection) and back.

**Hashes and IDs**

- **Hash generator**: MD5, SHA-1, SHA-256, SHA-384 and SHA-512 for text and files, with HMAC, hex or Base64 output and "compare with an expected hash". Small inputs use Web Crypto; large files are streamed in chunks through incremental implementations, so a multi-gigabyte file hashes in constant memory. MD5 and SHA-1 are labelled as unsuitable for security.
- **UUID generator**: UUID v4 and v7, ULID and NanoID in bulk (up to 1000), from `crypto.getRandomValues`, plus an inspector that reads the version, variant and embedded timestamp of any UUID or ULID.

**Convert**

- **Timestamps**: Unix seconds, milliseconds, microseconds and nanoseconds to and from dates, ISO 8601, time zones, relative time, HTTP dates and calendar facts, with a live "now".
- **Number bases**: binary, octal, decimal, hex and any base from 2 to 36 with arbitrary-size integers (BigInt), plus a clickable bit view with signed and unsigned readings.
- **Colour converter**: HEX, RGB, HSL and OKLCH, with gamut mapping, a picker and WCAG contrast against white and black.
- **Data size**: bits and bytes in decimal (kB, MB, GB) and binary (KiB, MiB, GiB) units, with transfer times.
- **Duration**: `1d 2h 30m`, `90 minutes`, `1:30:00` and ISO 8601 durations, converted to every unit.

**System and text**

- **chmod calculator**: a permission grid tied to octal, symbolic (`rwxr-xr-x`) and clause (`u=rwx,go=rx`) forms, with setuid, setgid and sticky bits, presets, ready-to-copy commands and warnings for risky modes.
- **Cron explainer**: a plain-language description of a five-field cron expression (optional seconds, names, steps, `@daily`-style shortcuts), a field-by-field breakdown and the next ten run times in local time or UTC.
- **Line ending and encoding inspector**: finds CRLF, LF and mixed line endings, a byte order mark, the likely encoding of a file, trailing whitespace, mixed indentation and hidden characters (zero-width spaces, no-break spaces, bidi controls), shows everything made visible, and fixes it.

**Every tool**

- Live output as you type, copy buttons, clear, sample input, and "use output as input" where it makes sense.
- Nothing is stored by default. An opt-in **Remember input** switch keeps inputs in `localStorage`; switching it off deletes them. Secrets, tokens and generated IDs are never stored.
- Keyboard accessible, responsive, light and dark themes.

**Site**: landing page, tool index, FAQ (with FAQPage JSON-LD), privacy policy, Open Graph image, `sitemap.xml`, `robots.txt` and a web manifest.

## Tech stack

Next.js 16 (App Router, static export) · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui (Radix) · Lucide icons · next-themes · Sonner · Vitest

The tool logic has no runtime dependencies: the hash functions, encoders, parsers and converters are written in this repository and tested against published vectors.

## Getting started

Requirements: Node.js 20.9 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

### Scripts

| Script              | What it does                                                             |
| ------------------- | ------------------------------------------------------------------------ |
| `npm run dev`       | Starts the development server                                            |
| `npm run build`     | Builds the static site into `out/`, then runs `scripts/fix-export.mjs`   |
| `npm start`         | Serves `out/` locally (runs `npx serve`)                                 |
| `npm run lint`      | Runs ESLint                                                              |
| `npm run typecheck` | Generates route types and runs `tsc --noEmit`                            |
| `npm test`          | Runs the unit tests (Vitest)                                             |
| `npm run check`     | Runs lint, type check, tests and build together                          |

`node scripts/make-assets.mjs` redraws `public/og.png`, `public/favicon.ico` and the sample image used by the Base64 tool. It uses `sharp`, which Next.js installs.

### Tests

`src/lib/bytekit/*.test.ts` checks the library against known vectors: RFC 1321 (MD5), FIPS 180 and RFC 6234 (SHA-1 and SHA-2), RFC 2202 and RFC 4231 (HMAC), RFC 4648 (Base64), RFC 7515 (JWT HS256), RFC 9562 (UUID) and the ULID specification, and cross-checks the hash functions against `node:crypto`.

### A note on the build

Next.js 16.5 writes per-segment prefetch files with Windows path separators in their names when a static export is built on Windows, which breaks client-side navigation on a static host. `scripts/fix-export.mjs` runs after every build and renames them; it does nothing on other platforms.

## Configuration

| Variable               | Purpose                                                                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL` | Your production URL, for example `https://bytekit.example.com`. Used for canonical URLs, Open Graph, the sitemap and robots.txt. Defaults to `http://localhost:3000`. **Set it at build time.** |

```bash
NEXT_PUBLIC_SITE_URL=https://your-domain.com npm run build
```

On Windows PowerShell:

```powershell
$env:NEXT_PUBLIC_SITE_URL="https://your-domain.com"; npm run build
```

## Deployment

`next.config.ts` sets `output: "export"`, so `npm run build` produces a fully static site in `out/` that any static host can serve. The site uses trailing slashes (`/tools/jwt/` maps to `/tools/jwt/index.html`), so no rewrites are needed.

### Vercel

1. Import the repository in Vercel. The Next.js preset is detected automatically.
2. Add the `NEXT_PUBLIC_SITE_URL` environment variable.
3. Deploy. Vercel serves the static export.

### Netlify

- Build command: `npm run build`
- Publish directory: `out`
- Environment variable: `NEXT_PUBLIC_SITE_URL`

### Cloudflare Pages

- Framework preset: None
- Build command: `npm run build`
- Build output directory: `out`
- Environment variables: `NEXT_PUBLIC_SITE_URL`, and `NODE_VERSION=20` if needed

### GitHub Pages

Deploy the `out/` folder, for example with the `actions/upload-pages-artifact` and `actions/deploy-pages` actions after running `npm ci && npm run build`. Add an empty `out/.nojekyll` file so the `_next` folder is served.

The site expects to be served from the root of a domain (a custom domain or a `username.github.io` repository). To serve it from a project subpath such as `/bytekit`, add `basePath: "/bytekit"` to `next.config.ts`, include the subpath in `NEXT_PUBLIC_SITE_URL`, and update the absolute asset paths in `src/app/manifest.ts` and `src/app/layout.tsx`.

### Any other static host (S3, nginx, Apache, …)

Upload the contents of `out/`. Serve `404.html` for unknown paths. For nginx:

```nginx
location / {
  try_files $uri $uri/ $uri.html =404;
}
error_page 404 /404.html;
```

## Project structure

```
src/
  app/
    (site)/
      page.tsx              Landing page with the searchable tool index
      tools/page.tsx        All tools
      tools/[slug]/page.tsx One static page per tool (metadata, JSON-LD, related tools)
      faq/, privacy/
    layout.tsx              Root layout, fonts, metadata, theme and toasts
    sitemap.ts, robots.ts, manifest.ts, icon.svg
  components/
    tools/                  One client component per tool, loaded on demand by tool-host.tsx
    kit/
      store.ts              Tool state, the opt-in "Remember input" store, clock and async hooks
      ui.tsx                Shared panels, copy and download buttons, notices, result rows
    landing/                Tool index
    site/                   Header, footer, logo, command palette, theme toggle
    ui/                     shadcn/ui components
  lib/
    tools.ts                The tool registry: slugs, titles, descriptions, categories, search
    bytekit/                Pure logic, no DOM and no dependencies, with unit tests
      bytes.ts              UTF-8, hex, Base64, file type sniffing
      hash.ts               MD5, SHA-1, SHA-2, HMAC, streamed file hashing
      url.ts, entities.ts, unicode.ts, escape.ts, query-json.ts
      jwt.ts, ids.ts, time.ts, bases.ts, color.ts, units.ts
      chmod.ts, cron.ts, inspect.ts, http-status.ts, mime.ts
scripts/
  fix-export.mjs            Post-build fix for static exports built on Windows
  make-assets.mjs           Draws og.png, favicon.ico and the Base64 sample image
public/og.png               Open Graph image
```

To add a tool: write its logic and tests in `src/lib/bytekit/`, add an entry to `TOOLS` in `src/lib/tools.ts`, create `src/components/tools/<slug>-tool.tsx` and register it in `tool-host.tsx`. The page, sitemap entry, navigation and search pick it up from the registry.

## Privacy

Nothing a user enters is sent anywhere. The app is static HTML, CSS and JavaScript, the fonts are bundled with it, and no third-party script is loaded. You can confirm it in the browser's network panel: pasting a JWT or hashing a file causes no requests.

The only things saved are the light or dark theme preference and, if "Remember input" is switched on, tool inputs, both in `localStorage` on the device. JWTs, signing secrets, HMAC keys and generated IDs are never saved.

## Limitations

- The JWT tool decodes and verifies; it does not create tokens, and it verifies only the shared-secret algorithms (HS256, HS384, HS512). Tokens signed with RSA, ECDSA or EdDSA keys are decoded but not verified.
- MD5 and SHA-1 are included for checksums and legacy systems. They are not suitable for security, and no plain hash here should be used to store passwords.
- Files larger than 32 MB are hashed with the built-in JavaScript implementations rather than Web Crypto, which has no streaming interface. That keeps memory flat but is slower than a native tool for very large files.
- The cron explainer covers standard five-field cron with an optional seconds field. Quartz extensions (`L`, `W`, `#`, the year field) are not supported, and run times are computed for local time or UTC only.
- Time zone conversion relies on the browser's `Intl` time zone database, and the zone list is a selection of common zones plus your own.
- The encoding detection in the text inspector is certain only when a byte order mark is present or the bytes are valid multi-byte UTF-8; single-byte legacy encodings are reported as a guess. The inspector reads files up to 5 MB.
- Data size and duration conversions use double-precision numbers, so values beyond about 15 significant digits are rounded. The number base converter uses BigInt and is exact at any size.
- The HTTP status and MIME type tables are curated references, not complete copies of the IANA registries.
