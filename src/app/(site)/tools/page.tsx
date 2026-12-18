import type { Metadata } from "next";
import { ToolIndex } from "@/components/landing/tool-index";
import { TOOLS } from "@/lib/tools";

export const metadata: Metadata = {
  title: "All tools",
  description: `All ${TOOLS.length} ByteKit developer tools in one searchable list: encoders and decoders, hashes, a JWT decoder, ID generators, converters and references. Free and private.`,
  alternates: { canonical: "/tools/" },
};

export default function ToolsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
      <p className="font-mono text-sm font-medium text-brand">Tools</p>
      <h1 className="mt-2 text-4xl font-semibold">All tools</h1>
      <p className="mt-3 mb-8 max-w-2xl text-lg text-muted-foreground">Everything runs in your browser. Pick a tool, or start typing to filter the list.</p>
      <ToolIndex />
    </div>
  );
}
