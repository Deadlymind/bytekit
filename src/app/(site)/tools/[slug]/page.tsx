import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, ShieldCheck } from "lucide-react";
import { ToolIcon } from "@/components/site/tool-icon";
import { RememberToggle } from "@/components/tools/remember-toggle";
import { ToolHost } from "@/components/tools/tool-host";
import { siteConfig } from "@/lib/site";
import { CATEGORIES, TOOLS, getTool, relatedTools, toolHref, toolsInCategory } from "@/lib/tools";
import { cn } from "@/lib/utils";

export const dynamicParams = false;

export function generateStaticParams() {
  return TOOLS.map((tool) => ({ slug: tool.slug }));
}

export async function generateMetadata({ params }: PageProps<"/tools/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) return {};
  const url = toolHref(tool.slug);
  return {
    title: tool.seoTitle,
    description: tool.description,
    keywords: [tool.name, ...tool.keywords],
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: siteConfig.name, title: `${tool.seoTitle} · ${siteConfig.name}`, description: tool.description, url, images: [{ url: "/og.png", width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title: `${tool.seoTitle} · ${siteConfig.name}`, description: tool.description, images: ["/og.png"] },
  };
}

export default async function ToolPage({ params }: PageProps<"/tools/[slug]">) {
  const { slug } = await params;
  const tool = getTool(slug);
  if (!tool) notFound();
  const category = CATEGORIES.find((c) => c.id === tool.category)!;
  const related = relatedTools(tool.slug, 4);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: `${tool.title} · ${siteConfig.name}`,
      description: tool.description,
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
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10 lg:py-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <aside className="hidden lg:block">
        <nav className="sticky top-20 max-h-[calc(100vh-6rem)] space-y-5 overflow-y-auto pr-2 pb-6" aria-label="Tools">
          {CATEGORIES.map((c) => (
            <div key={c.id}>
              <div className="px-2 pb-1 font-mono text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">{c.label}</div>
              <ul>
                {toolsInCategory(c.id).map((t) => (
                  <li key={t.slug}>
                    <Link
                      href={toolHref(t.slug)}
                      aria-current={t.slug === tool.slug ? "page" : undefined}
                      className={cn(
                        "block rounded-md px-2 py-1.5 text-sm transition-colors",
                        t.slug === tool.slug ? "bg-brand-soft font-medium text-brand" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {t.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </aside>

      <div className="min-w-0">
        <nav className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground" aria-label="Breadcrumb">
          <Link href="/tools/" className="hover:text-foreground">
            Tools
          </Link>
          <ChevronRight className="size-3.5" aria-hidden="true" />
          <span>{category.label}</span>
          <ChevronRight className="size-3.5" aria-hidden="true" />
          <span className="text-foreground" aria-current="page">
            {tool.name}
          </span>
        </nav>

        <div className="mt-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-1 flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
              <ToolIcon name={tool.icon} className="size-5" />
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold sm:text-3xl">{tool.title}</h1>
              <p className="mt-1 max-w-2xl text-muted-foreground">{tool.summary}</p>
            </div>
          </div>
          <RememberToggle />
        </div>

        <div className="mt-6">
          <ToolHost slug={tool.slug} />
        </div>

        <p className="mt-6 flex items-start gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
          <span>
            This tool runs entirely in your browser. What you enter is never sent to a server or stored, unless you turn on “Remember input”, which saves it in this browser only.{" "}
            <Link href="/privacy/" className="underline underline-offset-4 hover:text-foreground">
              How privacy works
            </Link>
          </span>
        </p>

        <section className="mt-12 max-w-3xl" aria-labelledby="about-heading">
          <h2 id="about-heading" className="text-xl font-semibold">
            About this tool
          </h2>
          <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-muted-foreground">
            {tool.about.map((paragraph, i) => (
              <p key={i}>{paragraph}</p>
            ))}
          </div>
        </section>

        <section className="mt-12" aria-labelledby="related-heading">
          <h2 id="related-heading" className="text-xl font-semibold">
            Related tools
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {related.map((t) => (
              <li key={t.slug}>
                <Link href={toolHref(t.slug)} className="group flex h-full items-start gap-3 rounded-xl border bg-card p-4 transition-colors hover:border-brand/60">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <ToolIcon name={t.icon} className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-heading text-sm font-semibold">{t.name}</span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">{t.summary}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
