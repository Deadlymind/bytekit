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

// Each tool is its own chunk, so a page only downloads the code for the tool it shows.
const TOOL_COMPONENTS: Record<string, ComponentType> = {
  base64: dynamic(() => import("./base64-tool"), { loading: Loading }),
  "url-encode": dynamic(() => import("./url-encode-tool"), { loading: Loading }),
  "url-parser": dynamic(() => import("./url-parser-tool"), { loading: Loading }),
  "html-entities": dynamic(() => import("./html-entities-tool"), { loading: Loading }),
  "unicode-escape": dynamic(() => import("./unicode-escape-tool"), { loading: Loading }),
  hash: dynamic(() => import("./hash-tool"), { loading: Loading }),
  jwt: dynamic(() => import("./jwt-tool"), { loading: Loading }),
  uuid: dynamic(() => import("./uuid-tool"), { loading: Loading }),
  timestamp: dynamic(() => import("./timestamp-tool"), { loading: Loading }),
  "number-base": dynamic(() => import("./number-base-tool"), { loading: Loading }),
  color: dynamic(() => import("./color-tool"), { loading: Loading }),
  "data-size": dynamic(() => import("./data-size-tool"), { loading: Loading }),
  duration: dynamic(() => import("./duration-tool"), { loading: Loading }),
  chmod: dynamic(() => import("./chmod-tool"), { loading: Loading }),
  "http-status": dynamic(() => import("./http-status-tool"), { loading: Loading }),
  "mime-types": dynamic(() => import("./mime-types-tool"), { loading: Loading }),
  cron: dynamic(() => import("./cron-tool"), { loading: Loading }),
  "string-escape": dynamic(() => import("./string-escape-tool"), { loading: Loading }),
  "text-inspector": dynamic(() => import("./text-inspector-tool"), { loading: Loading }),
  "query-to-json": dynamic(() => import("./query-to-json-tool"), { loading: Loading }),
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
