import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site";
import { TOOLS, toolHref } from "@/lib/tools";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages: { path: string; priority: number; changeFrequency: "weekly" | "monthly" | "yearly" }[] = [
    { path: "/", priority: 1, changeFrequency: "weekly" },
    { path: "/tools/", priority: 0.9, changeFrequency: "weekly" },
    ...TOOLS.map((tool) => ({ path: toolHref(tool.slug), priority: 0.8, changeFrequency: "monthly" as const })),
    { path: "/chains/", priority: 0.8, changeFrequency: "monthly" },
    { path: "/faq/", priority: 0.6, changeFrequency: "monthly" },
    { path: "/privacy/", priority: 0.3, changeFrequency: "yearly" },
  ];
  const lastModified = new Date();
  return pages.map((p) => ({
    url: `${siteConfig.url}${p.path}`,
    lastModified,
    changeFrequency: p.changeFrequency,
    priority: p.priority,
  }));
}
