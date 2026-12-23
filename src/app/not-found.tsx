import type { Metadata } from "next";
import { Lost } from "@/components/pages/lost";
import { Frame } from "@/components/shell/frame";

export const metadata: Metadata = {
  title: { absolute: "Page not found · ByteKit" },
  robots: { index: false },
};

export default function NotFound() {
  return (
    <Frame>
      <Lost />
    </Frame>
  );
}
