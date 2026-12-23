import type { Metadata } from "next";
import s from "@/components/pages/pages.module.css";
import { Frame } from "@/components/shell/frame";
import { ButtonLink } from "@/components/ui/button";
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
  mainEntity: faqs.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
};

export default function FaqPage() {
  return (
    <Frame className="wrap">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <div className={s.head}>
        <h1>Frequently asked questions</h1>
        <p>How ByteKit handles your data, and what its tools can and cannot do.</p>
      </div>
      <div className={s.questions}>
        {faqs.map(({ q, a }) => (
          <section key={q}>
            <h2>{q}</h2>
            <p>{a}</p>
          </section>
        ))}
      </div>
      <p className={s.next}>
        <span>All of them are on one searchable page.</span>
        <ButtonLink kind="main" href="/tools/">
          Browse the tools
        </ButtonLink>
      </p>
    </Frame>
  );
}
