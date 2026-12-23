/** Questions and answers. The page shows them, and search engines read them from there. */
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
    q: "How does ByteKit know what I pasted?",
    a: "It checks the text against the shape of each kind of data: the three parts of a token, the length of a hash, the fields of a cron line, the first bytes of a decoded value. The cards come up in the order of how sure it is, and each one says why it fits. Some texts can be two things. The digits of a timestamp are also a plain number, so you get both cards and choose.",
  },
  {
    q: "Is it safe to paste a real JWT or secret?",
    a: "The token is decoded in your browser and is not sent, logged or stored, and the same is true of an HMAC key, a signing secret and a private key. They stay in the memory of the tab and are left out even when “Keep my work” is on. That said, a production token is a credential: be careful with every tool you paste it into, and use a test token when one will do.",
  },
  {
    q: "What does “Keep my work” do?",
    a: "It is off until you switch it on, and as long as it is off nothing you type outlives the page. Switched on, each tool keeps its last text and settings in this browser, so they are still there tomorrow. Tokens, keys and files are never kept. Switching it off deletes what was kept. If you had “Remember input” switched on in the classic design, it starts switched on here as well.",
  },
  {
    q: "What is a chain?",
    a: "Several tools in a row. A value in a web address is often percent-encoded, below that Base64, and below that JSON. Pass the result on from tool to tool, then press “Keep this chain” and give it a name. On the page “Chains” you run it again on another text, change the steps or put them in another order. Only the steps are kept, never the text.",
  },
  {
    q: "Should I use MD5 or SHA-1?",
    a: "Not for security. Both are broken: it is practical to craft two different inputs with the same MD5 or SHA-1 hash. They are still fine for spotting accidental corruption or matching a checksum that a download page publishes in that form. For anything security-related use SHA-256 or stronger, and for passwords use a dedicated password-hashing function such as Argon2 or bcrypt rather than a plain hash.",
  },
  {
    q: "How large a file can I hash?",
    a: "There is no fixed limit. Files up to 32 MB are read in one go and hashed by the browser itself. Larger files are read from disk piece by piece, so memory use stays flat and a file of several gigabytes works; it just takes longer. The card shows how far it is, and closing the file stops it.",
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
    a: "Yes. When you open a tool for the first time, your browser keeps a copy of the whole app. From then on every page opens without a connection, also the ones you have not visited yet.",
  },
  {
    q: "Does it work on a phone?",
    a: "Yes. Every tool works in current versions of Chrome, Edge, Firefox and Safari, on a phone as well as on a desktop. With a keyboard, Ctrl+K (⌘K on a Mac) opens a search for every tool and every command, and the question mark shows all shortcuts.",
  },
  {
    q: "What do the holes in the cards say?",
    a: "The name of the tool. They follow the code of the 80-column punched card, in the version of the 1960s that also knew small letters: one letter in each column, and the rows that are punched say which one. Turn a card over to read it letter by letter, or punch a card of your own on the front page and save it as a drawing.",
  },
  {
    q: "Is ByteKit open source?",
    a: "Yes. The source code is public, and the logic behind every tool is covered by unit tests against published vectors, such as the RFC test vectors for the hash functions, HMAC, Base64 and UUIDs.",
  },
];
