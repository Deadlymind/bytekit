import type { Metadata } from "next";
import s from "@/components/pages/pages.module.css";
import { LastChanged, StoredWork } from "@/components/pages/stored-work";
import { Frame } from "@/components/shell/frame";
import { DesignNote } from "@/design/DesignSwitch";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "ByteKit runs every tool entirely in your browser. No uploads, no accounts, no database, no analytics and no tracking.",
  alternates: { canonical: "/privacy/" },
};

const sections: { title: string; body: string[]; cookie?: boolean }[] = [
  {
    title: "What happens to your input",
    body: [
      "Text you type or paste stays in the memory of the tab while the page is open, so going from tool to tool does not lose it. Files you open are read from your device and worked on right there; large files are read piece by piece.",
      "Results are made on your device and leave it only when you copy or save them yourself. Closing the tab forgets everything, unless you have switched on “Keep my work”.",
    ],
  },
  {
    title: "Tokens, keys and secrets",
    body: [
      "JSON Web Tokens and private keys are read on your device and never sent. HMAC keys and signing secrets are used for the calculation and stay in the memory of the tab. None of them is written to storage, even when “Keep my work” is on: a text that looks like a token or a key is left out, and the card says so.",
      "Identifiers and random strings are generated with your browser's cryptographic random number generator. ByteKit does not see or keep them.",
    ],
  },
  {
    title: "What your browser keeps",
    body: [
      "ByteKit remembers the tools you used last, your favourites, and the language and colours you chose. If you keep a chain, its name and its steps are stored, but not the text.",
      "“Keep my work” is off until you switch it on. Then the last text and the settings of each tool are kept in this browser. Switching it off deletes them.",
      "The classic design has a switch of its own, “Remember input”, and saves its texts separately. If it is on, this design opens those texts too and starts with “Keep my work” switched on. It never changes them. If you switch “Remember input” off there, this design forgets its texts as well.",
      "“Clear saved work” on this page deletes the texts of both designs. Deleting the site data of this page in the settings of your browser removes everything.",
    ],
    cookie: true,
  },
  {
    title: "Data we collect",
    body: [
      "None. ByteKit does not collect, store or transmit your input, your files, their names or any personal information, and it contains no analytics.",
      "The site is delivered as static files. Like any website, the hosting provider that serves those files may keep standard technical access logs (such as IP address, browser type and time of request) for security and reliability. These logs never contain anything you entered into a tool.",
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
    <Frame className="wrap">
      <div className={s.head}>
        <h1>Nothing you paste leaves your device</h1>
        <p>There is no server that could receive it. Every tool is code that runs inside this browser tab, with no account, no database and no tracking.</p>
      </div>
      <div className={s.policy}>
        <StoredWork />
        <div className={s.sections}>
          {sections.map(({ title, body, cookie }) => (
            <section key={title}>
              <h2>{title}</h2>
              {body.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              {cookie ? <DesignNote /> : null}
            </section>
          ))}
          <LastChanged date="2026-12-23" />
        </div>
      </div>
    </Frame>
  );
}
