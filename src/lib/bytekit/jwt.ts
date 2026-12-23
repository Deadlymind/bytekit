import { InputError } from "./input-error";
import { type Say, say } from "./say";
/** JSON Web Token decoding and HMAC signature verification (RFC 7519, RFC 7515). */

import { Base64Error, base64Decode, base64Encode, bytesEqual, utf8Decode, utf8Encode } from "./bytes";
import { digest } from "./hash";
import { type JsonDocument, type JsonNode, readJson, textOf, writeJson } from "./json";

export class JwtError extends InputError {}

export interface DecodedJwt {
  /** The three (or more) raw segments as they appear in the token. */
  segments: string[];
  header: Record<string, unknown>;
  /** Parsed payload, or null when the payload is not a JSON object (for example an encrypted or nested token). */
  payload: Record<string, unknown> | null;
  /** The same as it was written. JSON.parse rounds long IDs, turns 1.10 into 1.1 and hides a name that is there twice. */
  written: JsonNode | null;
  /** Names that are there twice in the header or the payload. Programs only see the last one. */
  repeated: string[];
  headerJson: string;
  payloadJson: string;
  /** Payload as text when it is not JSON. */
  payloadText: string | null;
  signature: Uint8Array;
  signatureB64: string;
  algorithm: string | null;
  /** The exact bytes the signature covers: `header.payload`. */
  signingInput: string;
}

function decodeSegment(segment: string, name: string): Uint8Array {
  if (/[^A-Za-z0-9_\-=]/.test(segment)) {
    throw new JwtError("The {part} contains characters that are not Base64URL. Check that the whole token was pasted.", { part: name });
  }
  try {
    return base64Decode(segment);
  } catch (error) {
    const detail = error instanceof Base64Error ? error : undefined;
    throw new JwtError("The {part} is not valid Base64URL{detail}", { part: name, detail: detail ? `: ${detail.message}` : "." }, detail);
  }
}

type Part = JsonDocument & { value: Record<string, unknown> };

function parseObject(bytes: Uint8Array, name: string): Part {
  let read: JsonDocument;
  try {
    read = readJson(utf8Decode(bytes, true));
  } catch {
    throw new JwtError("The {part} is not valid JSON.", { part: name });
  }
  if (read.root.type !== "object") throw new JwtError("The {part} is not a JSON object.", { part: name });
  return { ...read, value: JSON.parse(writeJson(read.root, { indent: "none", sort: false })) as Record<string, unknown> };
}

const sheet = (root: JsonNode): string => writeJson(root, { indent: "2", sort: false, plain: true });

/** Strips whitespace, quotes and a leading `Bearer ` so a token copied from a header or a log still decodes. */
export function cleanToken(input: string): string {
  return input
    .trim()
    .replace(/^authorization\s*:\s*/i, "")
    .replace(/^bearer\s+/i, "")
    .replace(/^["'`]|["'`,;]+$/g, "")
    .replace(/\s+/g, "");
}

export function decodeJwt(input: string): DecodedJwt {
  const token = cleanToken(input);
  if (token === "") throw new JwtError("Paste a token to decode it.");
  const segments = token.split(".");
  if (segments.length === 5) {
    throw new JwtError("This token has five parts, so it is an encrypted JWT (JWE). Its payload cannot be read without the decryption key.");
  }
  if (segments.length !== 3) {
    throw new JwtError("A signed JWT has three parts separated by dots (header.payload.signature). This has {count}.", { count: segments.length });
  }
  if (segments[0] === "" || segments[1] === "") throw new JwtError("The header or the payload is empty.");
  const header = parseObject(decodeSegment(segments[0], "header"), "header");
  const payloadBytes = decodeSegment(segments[1], "payload");
  let payload: Part | null = null;
  let payloadText: string | null = null;
  try {
    payload = parseObject(payloadBytes, "payload");
  } catch {
    payloadText = utf8Decode(payloadBytes);
  }
  const signature = decodeSegment(segments[2], "signature");
  return {
    segments,
    header: header.value,
    payload: payload?.value ?? null,
    written: payload?.root ?? null,
    repeated: [...new Set([...header.facts.repeated, ...(payload?.facts.repeated ?? [])])],
    headerJson: sheet(header.root),
    payloadJson: payload ? sheet(payload.root) : "",
    payloadText,
    signature,
    signatureB64: segments[2],
    algorithm: typeof header.value.alg === "string" ? header.value.alg : null,
    signingInput: `${segments[0]}.${segments[1]}`,
  };
}

export type ClaimStatus = "ok" | "warn" | "bad" | "info";

export interface ClaimExplanation {
  claim: string;
  name: string;
  /** The value as it should be shown. */
  value: string;
  /** The value itself. */
  raw: unknown;
  detail: string;
  status: ClaimStatus;
  /** Milliseconds since the epoch, for time claims. */
  time?: number;
}

const REGISTERED: Record<string, string> = {
  iss: "Issuer",
  sub: "Subject",
  aud: "Audience",
  exp: "Expires",
  nbf: "Not valid before",
  iat: "Issued at",
  jti: "Token ID",
  // Common OpenID Connect and OAuth claims.
  azp: "Authorised party",
  scope: "Scope",
  nonce: "Nonce",
  auth_time: "Authenticated at",
  email: "Email",
  email_verified: "Email verified",
  name: "Name",
  preferred_username: "Preferred username",
  roles: "Roles",
  sid: "Session ID",
  at_hash: "Access token hash",
  client_id: "Client ID",
  typ: "Type",
  kid: "Key ID",
  alg: "Algorithm",
  cty: "Content type",
};

const TIME_CLAIMS = new Set(["exp", "nbf", "iat", "auth_time", "updated_at"]);

export function formatDuration(ms: number): string {
  const abs = Math.abs(ms);
  const units: [number, string][] = [
    [365.25 * 86_400_000, "year"],
    [30.44 * 86_400_000, "month"],
    [86_400_000, "day"],
    [3_600_000, "hour"],
    [60_000, "minute"],
    [1000, "second"],
  ];
  for (const [size, label] of units) {
    if (abs >= size) {
      const n = Math.floor(abs / size);
      return `${n} ${label}${n === 1 ? "" : "s"}`;
    }
  }
  return "less than a second";
}

function relative(ms: number, now: number): string {
  const diff = ms - now;
  if (Math.abs(diff) < 1000) return "right now";
  return diff > 0 ? `in ${formatDuration(diff)}` : `${formatDuration(diff)} ago`;
}

const showValue = (node: JsonNode): string => (node.type === "text" ? textOf(node.raw) : writeJson(node, { indent: "none", sort: false, plain: true }));

/** Explains each payload claim. Time claims are read as seconds since the Unix epoch (NumericDate). */
export function explainClaims(payload: JsonNode, now: number = Date.now()): ClaimExplanation[] {
  if (payload.type !== "object") return [];
  return payload.entries.map(({ key: claim, value: node }) => {
    const raw: unknown = JSON.parse(writeJson(node, { indent: "none", sort: false }));
    const value = showValue(node);
    const name = Object.hasOwn(REGISTERED, claim) ? REGISTERED[claim] : "Custom claim";
    if (TIME_CLAIMS.has(claim)) {
      if (typeof raw !== "number" || !Number.isFinite(raw)) {
        return { claim, name, value, raw, detail: "Should be a number of seconds since 1970-01-01 UTC.", status: "warn" as const };
      }
      // A value this large is almost certainly milliseconds, which the standard does not allow.
      const looksLikeMs = Math.abs(raw) > 1e11;
      const time = looksLikeMs ? raw : raw * 1000;
      const date = new Date(time);
      if (Number.isNaN(date.getTime())) {
        return { claim, name, value, raw, detail: "Out of range for a date.", status: "warn" as const };
      }
      const when = relative(time, now);
      let detail = `${date.toISOString()} (${when})`;
      let status: ClaimStatus = "info";
      if (claim === "exp") {
        if (time <= now) {
          detail = `${date.toISOString()}: expired ${formatDuration(now - time)} ago`;
          status = "bad";
        } else {
          detail = `${date.toISOString()}: valid for another ${formatDuration(time - now)}`;
          status = "ok";
        }
      } else if (claim === "nbf") {
        if (time > now) {
          detail = `${date.toISOString()}: not valid yet, starts ${when}`;
          status = "bad";
        } else {
          status = "ok";
        }
      } else if (claim === "iat" && time > now + 60_000) {
        detail = `${date.toISOString()}: issued in the future (${when}), check the clocks`;
        status = "warn";
      }
      if (looksLikeMs) {
        detail += ". This looks like milliseconds; the standard uses seconds.";
        status = status === "bad" ? "bad" : "warn";
      }
      return { claim, name, value, raw, detail, status, time };
    }
    let detail = "";
    if (claim === "aud" && Array.isArray(raw)) detail = `${raw.length} audiences`;
    if (claim === "scope" && typeof raw === "string") detail = `${raw.split(/\s+/).filter(Boolean).length} scopes`;
    return { claim, name, value, raw, detail, status: "info" as const };
  });
}

export interface TokenValidity {
  state: "valid" | "expired" | "not-yet-valid" | "no-expiry";
  message: string;
}

export function tokenValidity(payload: Record<string, unknown>, now: number = Date.now()): TokenValidity {
  // Same reading as explainClaims: a value this large is milliseconds, not seconds.
  const toMs = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? (Math.abs(v) > 1e11 ? v : v * 1000) : null);
  const exp = toMs(payload.exp);
  const nbf = toMs(payload.nbf);
  if (nbf !== null && nbf > now) return { state: "not-yet-valid", message: `Not valid yet: starts in ${formatDuration(nbf - now)}.` };
  if (exp !== null && exp <= now) return { state: "expired", message: `Expired ${formatDuration(now - exp)} ago.` };
  if (exp === null) {
    return {
      state: "no-expiry",
      message: payload.exp === undefined ? "No exp claim: this token never expires on its own." : "The exp claim is not a number, so the expiry cannot be checked.",
    };
  }
  return { state: "valid", message: `Not expired: ${formatDuration(exp - now)} left.` };
}

export const HMAC_ALGORITHMS: Record<string, "SHA-256" | "SHA-384" | "SHA-512"> = {
  HS256: "SHA-256",
  HS384: "SHA-384",
  HS512: "SHA-512",
};

export function describeAlgorithm(alg: string | null): Say {
  if (!alg) return say("The header has no alg value.");
  if (Object.hasOwn(HMAC_ALGORITHMS, alg)) return say("HMAC with {hash} uses the same secret for signing and verification.", { hash: HMAC_ALGORITHMS[alg] });
  const family = { RS: "RSA PKCS#1 v1.5", PS: "RSA-PSS", ES: "ECDSA" };
  const match = /^(RS|PS|ES)(256|384|512)$/.exec(alg);
  const scheme = match ? `${family[match[1] as keyof typeof family]} (SHA-${match[2]})` : alg === "EdDSA" ? "EdDSA (Ed25519 / Ed448)" : null;
  if (scheme) return say("{scheme} signs with a private key and verifies with the public key.", { scheme });
  if (alg.toLowerCase() === "none") return say("Unsigned token. Anyone can change it; a server must never accept it.");
  return say("Not a standard JWS algorithm.");
}

export interface VerifyResult {
  valid: boolean;
  algorithm: string;
  /** The signature the secret produces, in Base64URL. */
  expected: string;
}

/**
 * Checks an HS256, HS384 or HS512 signature (with Web Crypto where the browser offers it). Returns null
 * when the token's algorithm is not an HMAC one. `secret` is the raw key bytes.
 */
export async function verifyHmacSignature(
  jwt: Pick<DecodedJwt, "algorithm" | "signingInput" | "signature">,
  secret: Uint8Array,
): Promise<VerifyResult | null> {
  const algorithm = jwt.algorithm;
  if (!algorithm || !Object.hasOwn(HMAC_ALGORITHMS, algorithm)) return null;
  if (secret.length === 0) return { valid: false, algorithm, expected: "" };
  const mac = await digest(HMAC_ALGORITHMS[algorithm], utf8Encode(jwt.signingInput), secret);
  return { valid: bytesEqual(mac, jwt.signature), algorithm, expected: base64Encode(mac, { urlSafe: true }) };
}

/** Builds an HS256/384/512 token. Only used for the sample token, so that its dates are always current. */
export async function signHmacJwt(header: Record<string, unknown>, payload: Record<string, unknown>, secret: Uint8Array): Promise<string> {
  const alg = String(header.alg);
  if (!Object.hasOwn(HMAC_ALGORITHMS, alg)) throw new JwtError("Only HS256, HS384 and HS512 can be signed here.");
  const encode = (value: unknown) => base64Encode(utf8Encode(JSON.stringify(value)), { urlSafe: true });
  const signingInput = `${encode(header)}.${encode(payload)}`;
  const mac = await digest(HMAC_ALGORITHMS[alg], utf8Encode(signingInput), secret);
  return `${signingInput}.${base64Encode(mac, { urlSafe: true })}`;
}
