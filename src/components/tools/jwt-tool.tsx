"use client";

import { unit } from "@/lib/bytekit/display";
import { t } from "@/i18n";
import { validityText, claimText, algorithmText } from "@/lib/bytekit/jwt-display";
import { useLocale } from "@/use-locale";
import { useId, useMemo } from "react";
import { ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionButton, Badge, Choice, CodeArea, CopyButton, Notice, Panel, type Tone, ValidationMessage } from "@/components/kit/ui";
import { useAsync, useNow, useToolState } from "@/components/kit/store";
import { base64Decode, fromHex, utf8Encode } from "@/lib/bytekit/bytes";
import { HMAC_ALGORITHMS, JwtError, decodeJwt, explainClaims, signHmacJwt, tokenValidity, verifyHmacSignature, type ClaimStatus } from "@/lib/bytekit/jwt";

type SecretEncoding = "text" | "base64" | "hex";

const SAMPLE_SECRET = "bytekit-demo-secret-do-not-reuse";

const STATUS_TONE: Record<ClaimStatus, Tone> = { ok: "ok", warn: "warn", bad: "error", info: "info" };

function secretBytes(text: string, encoding: SecretEncoding): { bytes: Uint8Array | null; error: string | null } {
  if (encoding === "text") return { bytes: utf8Encode(text), error: null };
  if (text.trim() === "") return { bytes: new Uint8Array(0), error: null };
  if (encoding === "hex") {
    const bytes = fromHex(text);
    return bytes ? { bytes, error: null } : { bytes: null, error: "The secret is not valid hex." };
  }
  try {
    return { bytes: base64Decode(text), error: null };
  } catch {
    return { bytes: null, error: "The secret is not valid Base64 or Base64URL." };
  }
}

export default function JwtTool() {
  const lang = useLocale();
  // Tokens and secrets are credentials: neither is ever written to storage.
  const [token, setToken] = useToolState("token", "", { secret: true });
  const [secret, setSecret] = useToolState("secret", "", { secret: true });
  const [encoding, setEncoding] = useToolState<SecretEncoding>("secretEncoding", "text");
  const now = useNow(1000);
  const id = useId();

  const decoded = useMemo(() => {
    if (token.trim() === "") return { jwt: null, error: null as string | null };
    try {
      return { jwt: decodeJwt(token), error: null };
    } catch (error) {
      return { jwt: null, error: error instanceof JwtError ? error : "This token could not be decoded." };
    }
  }, [token]);

  const jwt = decoded.jwt;
  const isHmac = !!jwt?.algorithm && Object.hasOwn(HMAC_ALGORITHMS, jwt.algorithm);
  const parsedSecret = secretBytes(secret, encoding);
  const verification = useAsync(`${jwt?.signingInput ?? ""}|${jwt?.signatureB64 ?? ""}|${encoding}|${secret}`, async () => {
    if (!jwt || !isHmac || !parsedSecret.bytes || parsedSecret.bytes.length === 0) return null;
    return verifyHmacSignature(jwt, parsedSecret.bytes);
  });

  const claims = useMemo(() => (jwt?.payload && now ? explainClaims(jwt.payload, now) : []), [jwt, now]);
  const validity = jwt?.payload && now ? tokenValidity(jwt.payload, now) : null;

  const loadSample = async () => {
    const seconds = Math.floor(Date.now() / 1000);
    const sample = await signHmacJwt(
      { alg: "HS256", typ: "JWT" },
      { iss: "https://auth.example.com", sub: "user_8431", aud: "api.example.com", name: "Ada Lovelace", roles: ["admin", "editor"], iat: seconds - 600, nbf: seconds - 600, exp: seconds + 3000, jti: "f3b0c1d2" },
      utf8Encode(SAMPLE_SECRET),
    );
    setToken(sample);
    setSecret(SAMPLE_SECRET);
    setEncoding("text");
  };

  return (
    <div className="space-y-4">
      <Notice tone="ok">
        <span className="font-medium">Your token never leaves this browser tab.</span> Decoding and signature checks run locally in JavaScript. Nothing is sent over the network, and the token and secret are never saved, even with “Remember input” on.
      </Notice>

      <Panel
        title="Token"
        htmlFor={`${id}-token`}
        actions={
          <>
            <ActionButton icon="sample" onClick={() => void loadSample()}>
              Sample
            </ActionButton>
            <ActionButton
              icon="clear"
              disabled={token === "" && secret === ""}
              onClick={() => {
                setToken("");
                setSecret("");
              }}
            >
              Clear
            </ActionButton>
          </>
        }
      >
        <CodeArea id={`${id}-token`} value={token} onChange={(e) => setToken(e.target.value)} invalid={!!decoded.error} placeholder="Paste a JWT (eyJ…). A “Bearer ” prefix is fine." className="min-h-28" />
        {decoded.error ? <Notice tone="error" className="mt-3"><ValidationMessage error={decoded.error} /></Notice> : null}
        {jwt ? (
          <p className="mt-3 font-mono text-xs leading-relaxed break-all" aria-label="Token with its three parts coloured">
            <span translate="no" className="text-rose-600 dark:text-rose-400">{jwt.segments[0]}</span>
            <span className="text-muted-foreground">.</span>
            <span translate="no" className="text-violet-600 dark:text-violet-400">{jwt.segments[1]}</span>
            <span className="text-muted-foreground">.</span>
            <span translate="no" className="text-brand">{jwt.segments[2]}</span>
          </p>
        ) : null}
      </Panel>

      {jwt ? (
        <>
          {validity ? (
            <Notice tone={validity.state === "valid" ? "ok" : validity.state === "no-expiry" ? "info" : "error"}>
              <span className="font-medium">{validityText(validity, claims, now, lang)}</span> This is about the dates only; it says nothing about whether the signature is genuine.
            </Notice>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title={<span className="text-rose-600 dark:text-rose-400">Header</span>} actions={<CopyButton value={jwt.headerJson} withText />}>
              <pre dir="ltr" className="overflow-x-auto rounded-lg border bg-muted/40 p-3 font-mono text-[13px] leading-relaxed">{jwt.headerJson}</pre>
              <p className="mt-2 text-sm text-muted-foreground">
                <span translate="no" className="font-mono font-medium text-foreground">{jwt.algorithm ?? t("no alg")}</span>: {algorithmText(jwt.algorithm, lang)}
              </p>
            </Panel>
            <Panel title={<span className="text-violet-600 dark:text-violet-400">Payload</span>} actions={<CopyButton value={jwt.payload ? jwt.payloadJson : (jwt.payloadText ?? "")} withText />}>
              <pre dir="ltr" className="max-h-96 overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-[13px] leading-relaxed">{jwt.payload ? jwt.payloadJson : jwt.payloadText}</pre>
              {!jwt.payload ? <p className="mt-2 text-sm text-muted-foreground">The payload is not a JSON object, so there are no claims to explain.</p> : null}
            </Panel>
          </div>

          {claims.length > 0 ? (
            <Panel title="Claims" meta={t("{count} in the payload", { count: claims.length })}>
              <div className="-m-3 overflow-x-auto">
                <table className="w-full min-w-[34rem] text-left text-sm">
                  <thead className="border-b text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">Claim</th>
                      <th scope="col" className="px-3 py-2 font-medium">Meaning</th>
                      <th scope="col" className="px-3 py-2 font-medium">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {claims.map((claim) => (
                      <tr key={claim.claim} className="border-b align-top last:border-b-0">
                        <th scope="row" className="px-3 py-2 font-mono text-[13px] font-semibold" translate="no" dir="ltr">{claim.claim}</th>
                        <td className="px-3 py-2 text-muted-foreground">{claim.name}</td>
                        <td className="px-3 py-2">
                          <div className="font-mono text-[13px] break-all" translate="no" dir="ltr">{claim.value}</div>
                          {claim.detail ? (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                              {claim.status !== "info" ? <Badge tone={STATUS_TONE[claim.status]}>{claim.status === "ok" ? "ok" : claim.status === "bad" ? "problem" : "check"}</Badge> : null}
                              <span>{claimText(claim, jwt.payload?.[claim.claim], now, lang)}</span>
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          ) : null}

          <Panel title={<span className="text-brand">Signature</span>} meta={unit(jwt.signature.length, "byte", lang)}>
            {isHmac ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-56 flex-1">
                    <Label htmlFor={`${id}-secret`} className="mb-1.5 text-xs font-medium text-muted-foreground">
                      Secret, to verify the {jwt.algorithm} signature (optional)
                    </Label>
                    <Input
                      id={`${id}-secret`}
                      value={secret}
                      onChange={(e) => setSecret(e.target.value)}
                      placeholder="Paste the shared secret"
                      spellCheck={false}
                      autoComplete="off"
                      aria-invalid={!!parsedSecret.error || undefined}
                      className="font-mono text-[13px] md:text-[13px]"
                    />
                  </div>
                  <Choice label="Secret is" value={encoding} onChange={setEncoding} options={[{ value: "text", label: "Text (UTF-8)" }, { value: "base64", label: "Base64 / Base64URL" }, { value: "hex", label: "Hex" }]} />
                </div>
                {parsedSecret.error ? (
                  <Notice tone="error">{parsedSecret.error}</Notice>
                ) : secret === "" ? (
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <ShieldCheck className="size-4 text-brand" aria-hidden="true" /> Not verified yet. Enter the secret to check that the token has not been altered.
                  </p>
                ) : verification.pending || !verification.value ? (
                  <p className="text-sm text-muted-foreground">Checking…</p>
                ) : verification.value.valid ? (
                  <Notice tone="ok">
                    <span className="font-medium">Signature verified.</span> The header and payload were signed with this secret and have not been changed.
                  </Notice>
                ) : (
                  <Notice tone="error">
                    <span className="font-medium">Invalid signature.</span> This secret does not produce the signature in the token. Either the secret is wrong (check the encoding setting) or the token was modified.
                  </Notice>
                )}
              </div>
            ) : jwt.algorithm?.toLowerCase() === "none" ? (
              <Notice tone="warn">This token is unsigned (alg “none”). Anyone can forge one like it, so a server must never accept it.</Notice>
            ) : (
              <p className="text-sm text-muted-foreground">
                This token is signed with <span translate="no" className="font-mono text-foreground">{jwt.algorithm ?? t("an unknown algorithm")}</span>, which uses a public and private key pair. ByteKit decodes it but only verifies the shared-secret algorithms HS256, HS384 and HS512.
              </p>
            )}
            <div className="mt-3 flex items-start gap-2">
              <code className="min-w-0 flex-1 rounded-lg border bg-muted/40 p-2.5 font-mono text-xs break-all">{jwt.signatureB64 || t("(empty)")}</code>
              <CopyButton value={jwt.signatureB64} label="Copy signature" />
            </div>
          </Panel>
        </>
      ) : null}
    </div>
  );
}
