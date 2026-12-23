"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { Slug } from "@/lib/tools";
// Every tool is its own piece of the app and is only loaded with its page.

export const tools: Record<Slug, ComponentType> = {
  base64: dynamic(() => import("./base64")),
  "url-encode": dynamic(() => import("./url-encode")),
  "html-entities": dynamic(() => import("./html-entities")),
  "unicode-escape": dynamic(() => import("./unicode-escape")),
  compress: dynamic(() => import("./compress")),
  "url-parser": dynamic(() => import("./url-parser")),
  jwt: dynamic(() => import("./jwt")),
  "http-headers": dynamic(() => import("./http-headers")),
  subnet: dynamic(() => import("./subnet")),
  "http-status": dynamic(() => import("./http-status")),
  "mime-types": dynamic(() => import("./mime-types")),
  hash: dynamic(() => import("./hash")),
  uuid: dynamic(() => import("./uuid")),
  certificate: dynamic(() => import("./certificate")),
  timestamp: dynamic(() => import("./timestamp")),
  "number-base": dynamic(() => import("./number-base")),
  color: dynamic(() => import("./color")),
  "data-size": dynamic(() => import("./data-size")),
  duration: dynamic(() => import("./duration")),
  json: dynamic(() => import("./json")),
  "query-to-json": dynamic(() => import("./query-to-json")),
  "string-escape": dynamic(() => import("./string-escape")),
  "text-inspector": dynamic(() => import("./text-inspector")),
  chmod: dynamic(() => import("./chmod")),
  cron: dynamic(() => import("./cron")),
};
