import { TOOLS } from "./tools";

export const siteConfig = {
  name: "ByteKit",
  tagline: "Paste anything, get the right tool",
  description: `Paste a token, a timestamp, a hash or a header and ByteKit says what it is and opens the right tool. ${TOOLS.length} developer tools in one place: Base64, JWT, JSON, URL encoding, hashes, UUIDs, certificates, subnets, colours, cron and more. Free, no sign-up, and nothing you type leaves your device.`,
  /** Set NEXT_PUBLIC_SITE_URL at build time to your production URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  source: "https://github.com/Deadlymind/bytekit",
  loadout: "https://deadlymind.com/loadout",
  keywords: [
    "developer tools",
    "online developer utilities",
    "what is this string",
    "base64 encode decode",
    "url encoder decoder",
    "jwt decoder",
    "json formatter",
    "sha256 hash generator",
    "md5 hash generator",
    "uuid generator",
    "unix timestamp converter",
    "certificate decoder",
    "subnet calculator",
    "http header explainer",
    "cron expression explainer",
    "chmod calculator",
  ],
};

export const socialImage = { url: "/social/en.png", width: 1200, height: 630, alt: "ByteKit: paste anything, get the right tool" };

export const navLinks = [
  { href: "/tools/", label: "All tools" },
  { href: "/chains/", label: "Chains" },
  { href: "/faq/", label: "FAQ" },
  { href: "/privacy/", label: "Privacy" },
];
