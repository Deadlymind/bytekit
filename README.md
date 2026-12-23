![The word "Paste anything" above a wide white punched card with a token printed on it. Below, three coloured cards have come up out of a drawer: the green one is called JWT decoder and already shows the name in the token.](.github/screenshot.jpg)

# ByteKit

Paste anything, and ByteKit pulls the card that answers it. Twenty-five tools for developers are kept like a deck of punched cards: a token, a date, a hash, a cron line or a certificate goes into the slot, and the cards that fit come up with the answer already printed on them.

**[bytekit.deadlymind.com](https://bytekit.deadlymind.com)** is free, needs no account and, after the first visit, works without a connection.

## What it does

The front page checks a text against the shape of everything it knows: the three parts of a token, the length of a hash, the fields of a cron line, the first bytes of a decoded value. The best guess comes first, and every card says why it fits. Below the slot lies the whole deck, sorted by families.

| Family | Tools |
| --- | --- |
| Encode & decode | Base64 (text and files, URL-safe, `data:` addresses), URL encoding, HTML entities, Unicode escapes, gzip and deflate |
| Web & network | URL parser with an editable query, JWT decoder with HS256/384/512 verification, HTTP header reader, IPv4 and IPv6 subnets, 67 status codes, 107 media types |
| Hashes, IDs and keys | MD5 and SHA-1 to SHA-512 of texts and of files of any size, HMAC, UUID v4 and v7, ULID, NanoID, X.509 certificates, requests and keys |
| Convert | Unix timestamps in any time zone, number bases with a view of the bits, colours with contrast, data sizes, durations |
| Text & data | JSON formatter that keeps every digit, query strings to JSON and back, string escapes for JSON, JavaScript, SQL and the usual shells, line endings and hidden characters |
| System | chmod in every notation, cron in plain words with the next ten runs |

- **Chains.** A result goes on to the next tool with one click. The steps can be kept under a name, put in another order and run again on another text.
- **One bench.** Every tool works the same way: undo and redo, a sample, files by drag and drop, and Save, Pass on and Copy in the same place.
- **The holes are real.** Each card spells its name in the card code of 1964, the one with small letters. Turn a card over to read it, or punch one of your own and save it as an SVG.
- **Twenty languages**, light and dark, a command palette (Ctrl K) and keyboard shortcuts (press `?` to see them).

## Privacy

The app is a folder of static files. There is no server that could receive a text, no account and no analytics. The only cookie remembers which of the two designs somebody has chosen.

Nothing that is typed outlives the page until "Keep my work" is switched on. Then every tool keeps its last text and settings in the IndexedDB of the browser. Tokens, keys and files are never kept, and switching it off deletes what was. The privacy page lists what is kept at the moment and clears it with one button.

## Two designs

Two designs of this app live at the same address: the classic one, which visitors see first, and this new one. The button in the header changes between them, and a cookie remembers the choice. The branch `new-design` holds the finished state of the new design, [`main`](https://github.com/Deadlymind/bytekit/tree/main) the classic one. `.github/workflows/publish.yml` on `main` builds both and publishes them together, and `src/design/` explains how the change works.

The classic design keeps the last input of a tool when "Remember input" is on. This one reads it without changing it. If that switch is off, nothing is kept here either, until somebody decides otherwise.

## How it is built

Next.js (App Router, static export), React and TypeScript, with plain CSS modules, no component library and no library for any of the tools. The type is Sometype Mono and Reddit Sans.

```
src/app/                  Pages, one folder per address
src/components/home/      The slot, the cards that come up, the deck, the card puncher
src/components/bench/     What all tools share: state, undo, files, keeping, copying, passing on
src/components/tools/     The twenty-five tools, each loaded when it is opened
src/components/chains/    Several tools in a row
src/lib/recognise/        What a text is: one small detector per kind of data
src/lib/bench/            The settings of every tool, the steps of a chain, what the classic design has kept
src/lib/bytekit/          The engines: pure functions with their unit tests
src/lib/punch.ts          The card code
src/kit/                  Shared by all Loadout apps: palette, storage, files, sending work between apps
```

`src/lib/` never touches the page. The engines return sentences as a text with values, and the page puts them into the language of the visitor. They are tested against published vectors (RFC 1321, 2202, 4231, 4648, 5952, 6234, 7515, 9562) and against what Node, OpenSSL and the browser say.

```bash
npm install
npm run dev         # http://localhost:3000
npm run check       # lint, types, unit tests and build
npm run build && npx playwright test   # the built site in a real browser
```

`npm run build` writes the finished site to `out/`, ready for any static host. Set `NEXT_PUBLIC_SITE_URL` to the address it will have; canonical links, the sitemap and the social cards use it. The build expects to be served from the root of a domain.

## Limits

- Signatures of tokens are checked for HS256, HS384 and HS512. Tokens signed with a key pair are read, not verified.
- A certificate is read and its signature compared with an issuer in the same text. It is not checked against the certificate authorities that a browser trusts.
- Cron lines have five fields, or six with seconds first. The extras of Quartz (`L`, `W`, `#`) are not understood.
- Unpacking stops at 64 MB, and a file that is read as text may have 5 MB. Hashing has no limit.
- Two kinds of data can look the same. The digits of a timestamp are also a plain number: both cards come up.

ByteKit is part of [Loadout](https://deadlymind.com/loadout), a set of free apps that work in the browser.
