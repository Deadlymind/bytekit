export const siteConfig = {
  name: "ByteKit",
  tagline: "Free developer utilities that run in your browser",
  description:
    "Twenty everyday developer tools in one place: Base64, URL and HTML encoding, MD5 and SHA hashes, a JWT decoder, UUID and ULID generators, Unix timestamps, number bases, colours, cron, chmod and more. Free, no sign-up, and nothing you type ever leaves your device.",
  /** Set NEXT_PUBLIC_SITE_URL at build time to your production URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  keywords: [
    "developer tools",
    "online developer utilities",
    "base64 encode decode",
    "url encoder decoder",
    "jwt decoder",
    "sha256 hash generator",
    "md5 hash generator",
    "uuid generator",
    "unix timestamp converter",
    "cron expression explainer",
    "chmod calculator",
    "hex to decimal converter",
  ],
};

export const navLinks = [
  { href: "/tools/", label: "All tools" },
  { href: "/faq/", label: "FAQ" },
  { href: "/privacy/", label: "Privacy" },
];
