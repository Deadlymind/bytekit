import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ToolBench } from "@/components/bench/frame";
import s from "@/components/pages/pages.module.css";
import { ToolCard } from "@/components/pages/tool-card";
import { Frame } from "@/components/shell/frame";
import { siteConfig, socialImage } from "@/lib/site";
import { TOOL_PAGES } from "@/lib/tool-pages";
import { findTool, relatedTools, toolHref, TOOLS } from "@/lib/tools";

export const dynamicParams = false;

export function generateStaticParams() {
  return TOOLS.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/tools/[slug]">): Promise<Metadata> {
  const tool = findTool((await params).slug);
  if (!tool) return {};
  const { seoTitle, description } = TOOL_PAGES[tool.slug];
  const url = toolHref(tool.slug);
  const title = `${seoTitle} · ${siteConfig.name}`;
  return {
    title: seoTitle,
    description,
    keywords: [tool.name, ...tool.keywords],
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: siteConfig.name, title, description, url, images: [socialImage] },
    twitter: { card: "summary_large_image", title, description, images: [socialImage.url] },
  };
}

export default async function ToolPage({ params }: PageProps<"/tools/[slug]">) {
  const tool = findTool((await params).slug);
  if (!tool) notFound();
  const { description, about } = TOOL_PAGES[tool.slug];
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: `${tool.title} · ${siteConfig.name}`,
      description,
      url: `${siteConfig.url}${toolHref(tool.slug)}`,
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Any",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${siteConfig.url}/` },
        { "@type": "ListItem", position: 2, name: "Tools", item: `${siteConfig.url}/tools/` },
        { "@type": "ListItem", position: 3, name: tool.name, item: `${siteConfig.url}${toolHref(tool.slug)}` },
      ],
    },
  ];
  return (
    <Frame>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <ToolBench slug={tool.slug} />
      <div className={`${s.about} wrap`}>
        <section aria-labelledby="about-title">
          <h2 id="about-title">About this tool</h2>
          <div className={s.prose}>
            {about.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </section>
        <section aria-labelledby="related-title">
          <h2 id="related-title">Related tools</h2>
          <ul className={s.cards}>
            {relatedTools(tool.slug).map((one) => (
              <ToolCard key={one.slug} tool={one} />
            ))}
          </ul>
        </section>
      </div>
    </Frame>
  );
}
