import type { MetadataRoute } from "next";
import { appManifest } from "@/kit/manifest";
import { siteConfig } from "@/lib/site";

export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return appManifest("bytekit", {
    description: siteConfig.description,
    themeColor: "#e9ebee",
    backgroundColor: "#e9ebee",
    shortcuts: [
      { name: "All tools", url: "/tools/" },
      { name: "Chains", url: "/chains/" },
      { name: "JWT", url: "/tools/jwt/" },
      { name: "Hash", url: "/tools/hash/" },
    ],
  });
}
