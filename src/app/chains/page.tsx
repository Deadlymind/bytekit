import type { Metadata } from "next";
import { ChainBench } from "@/components/chains/chain-bench";
import { Frame } from "@/components/shell/frame";

export const metadata: Metadata = {
  title: "Chains: run several tools in a row",
  description: "Send a text through several tools one after another: decode a URL value, read the Base64 and format the JSON in one go. Name a chain, keep it in your browser and run it again on another text.",
  alternates: { canonical: "/chains/" },
};

export default function ChainsPage() {
  return (
    <Frame>
      <ChainBench />
    </Frame>
  );
}
