import type { Metadata } from "next";
import s from "@/components/pages/pages.module.css";
import { Register } from "@/components/pages/register";
import { Frame } from "@/components/shell/frame";
import { TOOLS } from "@/lib/tools";

export const metadata: Metadata = {
  title: "All tools",
  description: `All ${TOOLS.length} ByteKit developer tools in one searchable list: encoders and decoders, hashes, a JWT decoder, ID generators, converters and references. Free and private.`,
  alternates: { canonical: "/tools/" },
};

export default function ToolsPage() {
  return (
    <Frame className="wrap">
      <div className={s.head}>
        <h1>All tools</h1>
        <p>Every one works in your browser, on what you type or on a file from your device.</p>
      </div>
      <Register />
    </Frame>
  );
}
