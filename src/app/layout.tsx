import type { Metadata, Viewport } from "next";
import { Reddit_Sans, Sometype_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/shell/theme";
import { DesignArrives } from "@/design/arrive";
import { Kit } from "@/kit";
import { Arrive } from "@/kit/Arrive";
import { siteConfig, socialImage } from "@/lib/site";
import { LanguageRuntime } from "./language";
import "./globals.css";

// Fetched ahead of time are only the letters of the page as it is delivered. The style sheet knows the others and asks for them when a language needs them.
// The typeface has no Cyrillic. Its stand-in would be Arial, stretched: without it the next typewriter face in the list takes over (globals.css).
const sometype = Sometype_Mono({ variable: "--font-sometype", subsets: ["latin"], display: "swap", adjustFontFallback: false });
// The stand-in for this one is in globals.css: the one Next.js makes would also draw Cyrillic letters.
const reddit = Reddit_Sans({ variable: "--font-reddit", subsets: ["latin"], display: "swap", adjustFontFallback: false });

const title = `${siteConfig.name} — ${siteConfig.tagline}`;

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: title, template: `%s · ${siteConfig.name}` },
  description: siteConfig.description,
  keywords: siteConfig.keywords,
  applicationName: siteConfig.name,
  alternates: { canonical: "/" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }], apple: "/icons/apple.png" },
  openGraph: { type: "website", siteName: siteConfig.name, title, description: siteConfig.description, url: "/", images: [socialImage] },
  twitter: { card: "summary_large_image", title, description: siteConfig.description, images: [socialImage.url] },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e9ebee" },
    { media: "(prefers-color-scheme: dark)", color: "#14181d" },
  ],
};

// The tools are in the command palette as well: see tool-commands.tsx.
const pages = [
  { href: "/", title: "Home" },
  { href: "/tools/", title: "All tools" },
  { href: "/chains/", title: "Chains" },
  { href: "/faq/", title: "FAQ" },
  { href: "/privacy/", title: "Privacy" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${sometype.variable} ${reddit.variable}`}>
      <head>
        <DesignArrives here="new" />
      </head>
      <body>
        <Arrive />
        <ThemeProvider>
          {children}
          <Kit app="bytekit" pages={pages} />
        </ThemeProvider>
        <LanguageRuntime />
      </body>
    </html>
  );
}
