import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { DesignNote } from "@/design/DesignSwitch";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "ByteKit runs every tool entirely in your browser. No uploads, no accounts, no database, no analytics and no tracking.",
  alternates: { canonical: "/privacy/" },
};

const sections: { title: string; body: string[] }[] = [
  {
    title: "The short version",
    body: [
      "ByteKit never receives what you type, paste or open. Every tool is JavaScript that runs inside your own browser tab. There is no backend, no database and no user account, so there is nowhere for your data to go.",
    ],
  },
  {
    title: "What happens to your input",
    body: [
      "Text you type or paste is kept in the tab's memory while the page is open, so that moving between tools does not lose it. Files you open are read from your device with the browser's standard File API and processed locally; large files are read in pieces rather than loaded whole.",
      "Results are produced on your device and leave it only when you copy or download them yourself. Closing or reloading the tab discards everything, unless you have switched on “Remember input”.",
    ],
  },
  {
    title: "Tokens, keys and secrets",
    body: [
      "JSON Web Tokens are decoded locally and never transmitted. HMAC keys and JWT signing secrets are used for the calculation in your browser and are held in memory only. They are never written to storage, even when “Remember input” is on.",
      "Identifiers and random strings are generated with your browser's cryptographic random number generator. ByteKit does not see or keep them.",
    ],
  },
  {
    title: "Data we collect",
    body: [
      "None. ByteKit does not collect, store or transmit your input, your files, their names or any personal information, and it contains no analytics.",
      "The site is delivered as static files. Like any website, the hosting provider that serves those files may keep standard technical access logs (such as IP address, browser type and time of request) for security and reliability. These logs never contain anything you entered into a tool.",
    ],
  },
  {
    title: "Cookies and local storage",
    body: [
      "Your light or dark theme preference is saved in your browser's local storage.",
      "Tool inputs are not saved by default. If you switch on “Remember input”, the inputs and options of the tools you use are stored in local storage on your device so they survive a reload. Switching it off deletes them, and you can also clear them at any time from your browser settings.",
    ],
  },
  {
    title: "Clipboard access",
    body: ["Copy buttons write to your clipboard only when you press them. ByteKit never reads the clipboard on its own: pasting hands it only what you paste."],
  },
  {
    title: "Third parties",
    body: [
      "No third-party analytics, advertising or tracking scripts are loaded. The fonts are bundled with the site rather than fetched from a font service, and the hash functions, encoders and converters are ByteKit's own code or your browser's built-in Web Crypto.",
    ],
  },
  {
    title: "Checking for yourself",
    body: [
      "Open your browser's developer tools, switch to the network panel and use any tool: pasting a token or hashing a file produces no requests. You can also disconnect from the internet once a page has loaded and keep working.",
    ],
  },
  {
    title: "Changes to this policy",
    body: ["If this policy changes, the updated version will be published on this page with a new revision date."],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <p className="font-mono text-sm font-medium text-brand">Privacy</p>
      <h1 className="mt-2 text-4xl font-semibold">Privacy policy</h1>
      <p className="mt-3 text-sm text-muted-foreground">Last updated: December 18, 2026</p>
      <div className="mt-8 flex items-start gap-3 rounded-xl border border-brand/30 bg-brand-soft p-5">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden="true" />
        <p className="text-[15px]">
          <strong>Your data stays on your device.</strong> ByteKit has no backend: it cannot see, store or share anything you enter.
        </p>
      </div>
      <div className="mt-10 space-y-9">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="text-xl font-semibold">{s.title}</h2>
            <div className="mt-3 space-y-3 leading-relaxed text-muted-foreground">
              {s.body.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              {s.title === "Cookies and local storage" ? <DesignNote /> : null}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
