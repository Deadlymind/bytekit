"use client";

import { useMemo } from "react";
import { useTool } from "@/components/bench/bench";
import s from "@/components/bench/bench.module.css";
import { Facts, Output, Pane, Panes, Remark, Writing } from "@/components/bench/parts";
import { attempt, useOutcome } from "@/components/bench/use-outcome";
import { dateInWords, errorText, inWords } from "@/components/say/said";
import { useNow } from "@/components/say/use-now";
import { Choice, Field } from "@/components/ui/fields";
import { plural, t } from "@/i18n";
import type { States } from "@/lib/bench/states";
import { base64Decode, fromHex, utf8Encode } from "@/lib/bytekit/bytes";
import { unit } from "@/lib/bytekit/display";
import { InputError } from "@/lib/bytekit/input-error";
import { type ClaimExplanation, type DecodedJwt, decodeJwt, describeAlgorithm, explainClaims, HMAC_ALGORITHMS, tokenValidity, verifyHmacSignature } from "@/lib/bytekit/jwt";
import { relativeTime } from "@/lib/bytekit/time";
import { useLocale } from "@/use-locale";
import own from "./tools.module.css";

function secretBytes(secret: string, encoding: States["jwt"]["secretEncoding"]): Uint8Array {
  if (encoding === "text") return utf8Encode(secret);
  if (encoding === "hex") {
    const bytes = fromHex(secret);
    if (!bytes) throw new InputError("The secret is not valid hex.");
    return bytes;
  }
  try {
    return base64Decode(secret);
  } catch {
    throw new InputError("The secret is not valid Base64 or Base64URL.");
  }
}

/** What is known about a claim beside its value. The time of now is missing until the page has started. */
function claimSays({ claim, raw, problem, time }: ClaimExplanation, now: number | null, lang: string): string {
  if (time === undefined) {
    if (claim === "aud" && Array.isArray(raw)) return plural(raw.length, "{count} audience", "{count} audiences");
    if (claim === "scope" && typeof raw === "string") {
      const count = raw.split(/\s+/).filter(Boolean).length;
      return plural(count, "{count} scope", "{count} scopes");
    }
    return problem ? t(problem) : "";
  }
  const said = [now === null ? dateInWords(time, lang) : `${dateInWords(time, lang)} (${relativeTime(time, now, lang)})`];
  if (now !== null) {
    if (claim === "exp" && time <= now) said.push(t("Expired."));
    if (claim === "nbf" && time > now) said.push(t("Not valid yet."));
    if (claim === "iat" && time > now + 60_000) said.push(t("Issued in the future. Check the clocks."));
  }
  if (typeof raw === "number" && Math.abs(raw) > 1e11) said.push(t("Looks like milliseconds. The standard uses seconds."));
  return said.join(" ");
}

/** The dates of a token in one sentence, with the mark that goes with it. */
function Dates({ jwt, claims, now }: { jwt: DecodedJwt; claims: ClaimExplanation[]; now: number }) {
  const lang = useLocale();
  if (!jwt.payload) return null;
  const { state, why } = tokenValidity(jwt.payload, now);
  const time = claims.find(({ claim }) => claim === (state === "not-yet-valid" ? "nbf" : "exp"))?.time;
  const when = time === undefined ? "" : relativeTime(time, now, lang);
  return (
    <Remark level={state === "valid" ? "good" : state === "no-expiry" ? "info" : "bad"}>
      {why ? t(why) : state === "valid" ? t("It expires {when}.", { when }) : state === "expired" ? t("It expired {when}.", { when }) : t("It is not valid yet. It starts {when}.", { when })}
    </Remark>
  );
}

function Verdict({ jwt, secret, encoding }: { jwt: DecodedJwt; secret: string; encoding: States["jwt"]["secretEncoding"] }) {
  useLocale();
  const { result, error, pending } = useOutcome(
    useMemo(
      () =>
        attempt(() => {
          const key = secretBytes(secret, encoding);
          return key.length ? verifyHmacSignature(jwt, key) : null;
        }),
      [jwt, secret, encoding],
    ),
  );
  const { algorithm } = jwt;
  if (algorithm?.toLowerCase() === "none") return <Remark level="bad">{t("This token is unsigned (alg “none”). Anyone can forge one like it, so a server must never accept it.")}</Remark>;
  if (!algorithm || !Object.hasOwn(HMAC_ALGORITHMS, algorithm)) return <Remark>{t("ByteKit can decode this token. Signature verification is available only for HS256, HS384 and HS512 with a shared secret.")}</Remark>;
  if (error) return <Remark level="bad">{errorText(error)}</Remark>;
  if (!secret) return <Remark>{t("Not verified yet. Enter the secret to check that the token has not been altered.")}</Remark>;
  if (pending || !result) return <Remark>{t("Checking the signature…")}</Remark>;
  return result.valid ? (
    <Remark level="good">{t("The signature fits the secret, so nobody has changed the header or the payload.")}</Remark>
  ) : (
    <Remark level="bad">{t("This secret does not produce the signature in the token. Either the secret is wrong (check the encoding setting) or the token was modified.")}</Remark>
  );
}

export default function Jwt() {
  const lang = useLocale();
  const { state, set } = useTool("jwt");
  const { token, secret, secretEncoding } = state;
  const { result: jwt, error } = useMemo(() => attempt(() => (token.trim() ? decodeJwt(token) : null)), [token]);
  const now = useNow();
  const claims = useMemo(() => (jwt?.written ? explainClaims(jwt.written, now ?? 0) : []), [jwt, now]);
  const shared = jwt?.algorithm != null && Object.hasOwn(HMAC_ALGORITHMS, jwt.algorithm);
  return (
    <Panes>
      <Writing label="Token" value={token} placeholder="Paste a token that begins with eyJ. A “Bearer” in front of it does no harm." error={error ? errorText(error) : null} onChange={(next) => set({ token: next })}>
        {jwt ? <Verdict jwt={jwt} secret={secret} encoding={secretEncoding} /> : null}
        {jwt && now !== null ? <Dates jwt={jwt} claims={claims} now={now} /> : null}
      </Writing>
      <Output label="Payload" text={jwt ? (jwt.payload ? jwt.payloadJson : (jwt.payloadText ?? "")) : ""} file={{ name: "payload", ending: jwt && !jwt.payload ? "txt" : "json" }} waiting="The payload appears here as soon as the token can be read.">
        {jwt && !jwt.payload ? <Remark level="warn">{t("The payload is not a JSON object, so there are no claims to explain.")}</Remark> : null}
        {jwt?.repeated.length ? <Remark level="warn">{t("These keys appear twice in the same object, and most programs only see the last one: {keys}", { keys: jwt.repeated.slice(0, 8).join(", ") })}</Remark> : null}
      </Output>
      {jwt ? (
        <>
          <Pane label="Signature" low meta={unit(jwt.signature.length, "byte", lang)}>
            <div className={own.sheet}>
              {shared ? (
                <>
                  <Field print label="The shared secret" value={secret} placeholder={t("Paste the shared secret")} onChange={(event) => set({ secret: event.target.value })} />
                  <Choice
                    label="Secret is"
                    value={secretEncoding}
                    options={[
                      { value: "text", label: "Text (UTF-8)" },
                      { value: "base64", label: "Base64" },
                      { value: "hex", label: "Hex" },
                    ]}
                    onChange={(next) => set({ secretEncoding: next })}
                  />
                </>
              ) : null}
              <p>{t("The secret is used in this tab only. It is never kept and never sent.")}</p>
            </div>
          </Pane>
          <Output label="Header" text={jwt.headerJson} file={{ name: "header", ending: "json" }}>
            <Remark level={jwt.algorithm?.toLowerCase() === "none" ? "bad" : "info"}>{inWords(describeAlgorithm(jwt.algorithm), lang)}</Remark>
          </Output>
          {claims.length ? (
            <Pane wide label="Claims" meta={t("{count} in the payload", { count: claims.length })}>
              <div className={s.scroll} tabIndex={0} role="group" aria-label={t("Claims")}>
                <table className={`${s.table} ${own.claims}`}>
                  <thead>
                    <tr>
                      <th scope="col">{t("Claim")}</th>
                      <th scope="col">{t("Meaning")}</th>
                      <th scope="col">{t("Value")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {claims.map((claim, index) => (
                      // A name can be there twice.
                      <tr key={`${index}${claim.claim}`} data-level={now === null || claim.status === "info" ? undefined : claim.status === "ok" ? "good" : claim.status}>
                        <th scope="row" className="print" translate="no" dir="ltr">
                          {claim.claim}
                        </th>
                        <td>{t(claim.name)}</td>
                        <td>
                          <span className="print" data-user-content="" dir="auto">
                            {claim.value}
                          </span>
                          <small>{claimSays(claim, now, lang)}</small>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Pane>
          ) : null}
          <Pane wide label="The three parts of the token">
            <Facts
              facts={[
                { label: "Header", value: jwt.segments[0] },
                { label: "Payload", value: jwt.segments[1] },
                { label: "Signature", value: jwt.signatureB64 || t("(empty)"), copies: jwt.signatureB64 || false },
              ]}
            />
          </Pane>
        </>
      ) : null}
    </Panes>
  );
}
