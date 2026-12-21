import Link from "next/link";
import { ArrowRight, Cpu, EyeOff, Keyboard, Link2, ShieldCheck, WifiOff } from "lucide-react";
import { ToolIndex } from "@/components/landing/tool-index";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/lib/site";
import { TOOLS } from "@/lib/tools";

const NAME_BYTES = Array.from("ByteKit", (char) => ({ char, hex: char.charCodeAt(0).toString(16).toUpperCase() }));

const features = [
  { icon: EyeOff, title: "Nothing leaves your device", body: "There is no server behind the tools. Tokens, secrets, files and text are processed by code running in this tab and are gone when you close it." },
  { icon: Cpu, title: "Built on the platform", body: "Hashes and signatures use the browser's Web Crypto, IDs come from its cryptographic random source, and dates follow its time zone database." },
  { icon: Keyboard, title: "Fast to reach", body: "Press / or Ctrl K on any page to jump to a tool. Results update as you type, and every value has its own copy button." },
  { icon: Link2, title: "A page per tool", body: "Each tool has its own address, so you can bookmark the three you use daily and share a link with a colleague." },
  { icon: WifiOff, title: "Works offline", body: "Once a tool has loaded it keeps working without a connection, which is also a simple way to check that nothing is being sent." },
  { icon: ShieldCheck, title: "Free, no account", body: "No sign-up, no ads, no usage limits and no analytics. Inputs are only remembered if you switch that on." },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: siteConfig.name,
  description: siteConfig.description,
  url: siteConfig.url,
  applicationCategory: "DeveloperApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires a modern web browser with JavaScript enabled",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: TOOLS.map((tool) => tool.title),
};

export default function HomePage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <section className="relative overflow-hidden border-b">
        <div className="bg-dots absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" aria-hidden="true" />
        <div className="relative mx-auto max-w-7xl px-4 pt-14 pb-12 sm:px-6 sm:pt-20 sm:pb-16">
          <p className="inline-flex items-center gap-2 rounded-full border bg-background px-3 py-1 font-mono text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-brand" aria-hidden="true" />
            {TOOLS.length} tools · 0 uploads · 0 accounts
          </p>
          <h1 className="mt-5 max-w-3xl text-4xl leading-[1.08] font-semibold sm:text-5xl lg:text-6xl">
            Everyday developer tools that <span className="text-brand">stay in your browser</span>
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
            Encode, decode, hash and convert without pasting your tokens into someone else&apos;s server. Base64, URLs, JWTs, SHA hashes, UUIDs, timestamps, cron and more, all computed on your own device.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="bg-brand text-brand-foreground hover:bg-brand/90">
              <a href="#tools">
                Browse the tools <ArrowRight />
              </a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/tools/jwt/">Decode a JWT</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/tools/hash/">Hash a file</Link>
            </Button>
          </div>
          <div className="mt-10 flex flex-wrap gap-1.5 font-mono" aria-hidden="true">
            {NAME_BYTES.map((byte, i) => (
              <div key={i} className="flex w-11 flex-col items-center rounded-md border bg-background/80 py-1.5">
                <span className="text-sm font-semibold">{byte.hex}</span>
                <span className="text-[11px] text-brand">{byte.char}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="tools" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-12 sm:px-6 sm:py-16" aria-label="Tools">
        <ToolIndex />
      </section>

      <section id="features" className="border-t bg-muted/30">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20">
          <p className="font-mono text-sm font-medium text-brand">Why ByteKit</p>
          <h2 className="mt-2 max-w-2xl text-3xl font-semibold">Small tools you can trust with real data</h2>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            The things you paste into a developer tool are often the things you should not share: access tokens, signing secrets, production URLs, customer records. ByteKit is built so that sharing them is impossible.
          </p>
          <div className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title}>
                <f.icon className="size-5 text-brand" aria-hidden="true" />
                <h3 className="mt-3 text-base font-semibold">{f.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </div>
            ))}
          </div>
          <div className="mt-12 flex flex-col items-start gap-3 rounded-2xl border bg-background p-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <div className="font-medium">Want to check for yourself?</div>
              <div className="text-sm text-muted-foreground">Open your browser&apos;s network panel, paste a token, and watch nothing happen. The privacy page explains what to look for.</div>
            </div>
            <div className="flex max-w-full shrink-0 flex-wrap gap-2 lg:max-w-[50%] lg:justify-end">
              <Button asChild variant="outline" className="h-auto min-h-10 max-w-full whitespace-normal text-center [overflow-wrap:anywhere]">
                <Link href="/faq/">Read the FAQ</Link>
              </Button>
              <Button asChild className="h-auto min-h-10 max-w-full whitespace-normal text-center [overflow-wrap:anywhere]">
                <Link href="/privacy/">How privacy works</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
