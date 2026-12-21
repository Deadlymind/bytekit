"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { ToolSlugContext } from "@/components/kit/store";

function Loading() {
  return (
    <div className="flex min-h-64 items-center justify-center rounded-xl border bg-card text-sm text-muted-foreground" role="status">
      Loading the tool…
    </div>
  );
}

// Keep the article and tool description in the static page. Mount the interactive
// tool on the client so its late-loading controls start in the current language,
// without hydrating English markup that the language picker has already updated.
const TOOL_COMPONENTS: Record<string, ComponentType> = {
  base64: dynamic(() => import("./base64-tool"), { ssr: false, loading: Loading }),
  "url-encode": dynamic(() => import("./url-encode-tool"), { ssr: false, loading: Loading }),
  "url-parser": dynamic(() => import("./url-parser-tool"), { ssr: false, loading: Loading }),
  "html-entities": dynamic(() => import("./html-entities-tool"), { ssr: false, loading: Loading }),
  "unicode-escape": dynamic(() => import("./unicode-escape-tool"), { ssr: false, loading: Loading }),
  hash: dynamic(() => import("./hash-tool"), { ssr: false, loading: Loading }),
  jwt: dynamic(() => import("./jwt-tool"), { ssr: false, loading: Loading }),
  uuid: dynamic(() => import("./uuid-tool"), { ssr: false, loading: Loading }),
  timestamp: dynamic(() => import("./timestamp-tool"), { ssr: false, loading: Loading }),
  "number-base": dynamic(() => import("./number-base-tool"), { ssr: false, loading: Loading }),
  color: dynamic(() => import("./color-tool"), { ssr: false, loading: Loading }),
  "data-size": dynamic(() => import("./data-size-tool"), { ssr: false, loading: Loading }),
  duration: dynamic(() => import("./duration-tool"), { ssr: false, loading: Loading }),
  chmod: dynamic(() => import("./chmod-tool"), { ssr: false, loading: Loading }),
  "http-status": dynamic(() => import("./http-status-tool"), { ssr: false, loading: Loading }),
  "mime-types": dynamic(() => import("./mime-types-tool"), { ssr: false, loading: Loading }),
  cron: dynamic(() => import("./cron-tool"), { ssr: false, loading: Loading }),
  "string-escape": dynamic(() => import("./string-escape-tool"), { ssr: false, loading: Loading }),
  "text-inspector": dynamic(() => import("./text-inspector-tool"), { ssr: false, loading: Loading }),
  "query-to-json": dynamic(() => import("./query-to-json-tool"), { ssr: false, loading: Loading }),
};

export const TOOL_COMPONENT_SLUGS = Object.keys(TOOL_COMPONENTS);

export function ToolHost({ slug }: { slug: string }) {
  const Component = TOOL_COMPONENTS[slug];
  if (!Component) return null;
  return (
    <ToolSlugContext.Provider value={slug}>
      <Component />
    </ToolSlugContext.Provider>
  );
}
