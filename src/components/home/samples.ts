import { sampleToken } from "@/lib/bench/states";
import { sampleCertificate } from "@/lib/samples/certificates";

/** The guide cards beside the slot. Each has a text of its own, so trying one never costs what was typed elsewhere. */
export const samples = [
  { id: "own", label: "Your own", text: "" },
  { id: "token", label: "Token", text: sampleToken },
  { id: "time", label: "Timestamp", text: "1767225600" },
  { id: "base64", label: "Base64", text: "RG8gbm90IGZvbGQsIHNwaW5kbGUgb3IgbXV0aWxhdGUu" },
  { id: "color", label: "Colour", text: "#F6C9BD" },
  { id: "cron", label: "Cron line", text: "*/15 9-17 * * 1-5" },
  { id: "network", label: "Network", text: "10.29.80.12/22" },
  { id: "headers", label: "Headers", text: "Cache-Control: public, max-age=600\nSet-Cookie: drawer=nine; Path=/; Secure; HttpOnly" },
  { id: "certificate", label: "Certificate", text: sampleCertificate },
] as const;
export type SampleId = (typeof samples)[number]["id"];
