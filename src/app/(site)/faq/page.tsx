import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { faqs } from "@/lib/faq";

export const metadata: Metadata = {
  title: "FAQ",
  description:
    "Answers about ByteKit, the free in-browser developer toolkit: privacy, pasting JWTs and secrets, MD5 and SHA-1, hashing large files, UUID versions, units and cron syntax.",
  alternates: { canonical: "/faq/" },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

export default function FaqPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <p className="font-mono text-sm font-medium text-brand">FAQ</p>
      <h1 className="mt-2 text-4xl font-semibold">Frequently asked questions</h1>
      <p className="mt-3 text-lg text-muted-foreground">How ByteKit handles your data, and what its tools can and cannot do.</p>
      <Accordion type="single" collapsible defaultValue="item-0" className="mt-8 rounded-xl border bg-card px-5">
        {faqs.map((f, i) => (
          <AccordionItem key={f.q} value={`item-${i}`}>
            <AccordionTrigger className="text-base">{f.q}</AccordionTrigger>
            <AccordionContent className="text-[15px] leading-relaxed text-muted-foreground">{f.a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      <div className="mt-10 flex flex-col items-start gap-3 rounded-xl border bg-muted/30 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="font-medium">Looking for a tool?</div>
          <div className="text-sm text-muted-foreground">All of them are on one searchable page.</div>
        </div>
        <Button asChild>
          <Link href="/tools/">
            Browse the tools <ArrowRight />
          </Link>
        </Button>
      </div>
    </div>
  );
}
