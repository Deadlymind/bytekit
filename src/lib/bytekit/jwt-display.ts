import { t } from "@/i18n";
import { relativeTime } from "./time";
import { describeAlgorithm, HMAC_ALGORITHMS, type ClaimExplanation, type TokenValidity } from "./jwt";

// Relative dates are display text. Do not modify the raw claim, signing input or ISO timestamp.
export function validityText(validity: TokenValidity, claims: ClaimExplanation[], now: number, lang: string) {
  if (lang === "en" || validity.state === "no-expiry") return t(validity.message);
  const start = validity.state === "not-yet-valid";
  const time = claims.find((c) => c.claim === (start ? "nbf" : "exp"))?.time;
  if (time === undefined) return t("Out of range for a date.");
  const key = start ? "Not valid yet" : validity.state === "expired" ? "Expired" : "Expires";
  return t(key) + " · " + relativeTime(time, now, lang);
}

export function claimText(claim: ClaimExplanation, raw: unknown, now: number, lang: string) {
  if (lang === "en") return claim.detail;
  if (claim.time === undefined) {
    if (claim.claim === "aud" && Array.isArray(raw)) return t("Audiences: {count}", { count: raw.length });
    if (claim.claim === "scope" && typeof raw === "string") return t("Scopes: {count}", { count: raw.split(/\s+/).filter(Boolean).length });
    return t(claim.detail);
  }
  const details = [new Date(claim.time).toISOString(), relativeTime(claim.time, now, lang)];
  if (claim.claim === "exp") details.push(t(claim.time <= now ? "Expired" : "Expires"));
  if (claim.claim === "nbf" && claim.time > now) details.push(t("Not valid yet"));
  if (claim.claim === "iat" && claim.time > now + 60_000) details.push(t("Issued in the future. Check the clocks."));
  if (typeof raw === "number" && Math.abs(raw) > 1e11) details.push(t("Looks like milliseconds. The standard uses seconds."));
  return details.join(" · ");
}

export function algorithmText(alg: string | null, lang: string) {
  if (lang === "en" || !alg) return t(describeAlgorithm(alg));
  if (Object.hasOwn(HMAC_ALGORITHMS, alg)) return t("HMAC with {hash} uses the same secret for signing and verification.", { hash: HMAC_ALGORITHMS[alg] });
  const match = /^(RS|PS|ES)(256|384|512)$/.exec(alg);
  if (match || alg === "EdDSA") {
    const scheme = match ? ({ RS: "RSA PKCS#1 v1.5", PS: "RSA-PSS", ES: "ECDSA" } as Record<string, string>)[match[1]] + " · SHA-" + match[2] : "EdDSA (Ed25519 / Ed448)";
    return t("{scheme} signs with a private key and verifies with the public key.", { scheme });
  }
  return t(describeAlgorithm(alg));
}
