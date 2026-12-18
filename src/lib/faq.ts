export const faqs: { q: string; a: string }[] = [
  {
    q: "Is ByteKit really free?",
    a: "Yes. Every tool is free with no account, no usage limit, no ads and no paid tier.",
  },
  {
    q: "Is anything I paste sent to a server?",
    a: "No. ByteKit is a static site with no backend. Text, files, tokens and keys are processed by JavaScript inside your browser tab and never leave your device. You can confirm it by opening your browser's network panel while you use a tool, or by going offline after the page has loaded: everything keeps working.",
  },
  {
    q: "Is it safe to paste a real JWT or secret?",
    a: "The token is decoded in your browser and is not transmitted, logged or stored, and the same is true of an HMAC key or signing secret. They are held in the tab's memory only and are excluded from “Remember input” even when it is on. That said, a production token is a credential: treat any tool you paste it into with care, and prefer a test token when one will do.",
  },
  {
    q: "What does “Remember input” do?",
    a: "By default nothing you type is saved: closing or reloading the tab clears it. If you switch on “Remember input”, the inputs and options of each tool are kept in your browser's local storage so they are still there next time. Secrets, tokens and generated IDs are never saved. Switching it off again deletes everything that was stored.",
  },
  {
    q: "Should I use MD5 or SHA-1?",
    a: "Not for security. Both are broken: it is practical to craft two different inputs with the same MD5 or SHA-1 hash. They are still fine for spotting accidental corruption or matching a checksum that a download page publishes in that form. For anything security-related use SHA-256 or stronger, and for passwords use a dedicated password-hashing function such as Argon2 or bcrypt rather than a plain hash.",
  },
  {
    q: "How large a file can I hash?",
    a: "There is no fixed limit. Small files are hashed in one go with the browser's Web Crypto implementation. Larger files are read from disk in chunks and fed through incremental hash functions, so memory use stays flat and a multi-gigabyte file works; it just takes longer, and you can cancel it.",
  },
  {
    q: "Does the JWT tool verify signatures?",
    a: "It verifies tokens signed with a shared secret: HS256, HS384 and HS512. Paste the secret and the tool recomputes the signature locally and tells you whether it matches. Tokens signed with a key pair (RS256, ES256, EdDSA and similar) are decoded and explained but not verified. ByteKit never creates or modifies tokens.",
  },
  {
    q: "What is the difference between UUID v4, UUID v7, ULID and NanoID?",
    a: "UUID v4 is 122 random bits: unique, but in no particular order. UUID v7 starts with a millisecond timestamp, so IDs sort by creation time, which keeps database indexes compact. ULID carries the same idea in a 26-character, case-insensitive form. NanoID is a short random string whose length and alphabet you choose, handy for URLs. All of them are generated with your browser's cryptographic random number generator.",
  },
  {
    q: "Why do kB and KiB give different numbers?",
    a: "A kilobyte (kB) is 1000 bytes and a kibibyte (KiB) is 1024 bytes. Drive makers and macOS use the decimal units; memory sizes and Windows use the binary ones, although Windows labels them KB, MB and GB. That is why a “500 GB” drive shows up as about 465 GB. The data size converter shows both side by side.",
  },
  {
    q: "Which cron syntax does the explainer understand?",
    a: "Standard five-field cron as used by crontab on Linux and macOS: minute, hour, day of month, month and day of week, with lists, ranges, steps, month and day names, and shortcuts such as @daily. An optional seconds field at the start is accepted too. Quartz-only extras such as L, W, # and the year field are not supported.",
  },
  {
    q: "Does it work offline?",
    a: "Once a tool's page has loaded, yes. Nothing is fetched while you work, so you can disconnect and carry on. Opening a tool you have not visited yet needs a connection to download its page.",
  },
  {
    q: "Does it work on a phone?",
    a: "Yes. Every tool is responsive and works in current versions of Chrome, Edge, Firefox and Safari on desktop and mobile. On a desktop, press Ctrl+K (⌘K on a Mac) or / to jump to any tool by name.",
  },
  {
    q: "Is ByteKit open source?",
    a: "Yes. The source code is public, and the logic behind every tool is covered by unit tests against published vectors, such as the RFC test vectors for the hash functions, HMAC, Base64 and UUIDs.",
  },
];
