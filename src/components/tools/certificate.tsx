"use client";

import { Download } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import { useBench, useTool } from "@/components/bench/bench";
import { type Fact, Facts, FileCard, More, Pane, Panes, Remark, ResultActions, Writing } from "@/components/bench/parts";
import { attempt, useOutcome } from "@/components/bench/use-outcome";
import { dateInWords, errorText } from "@/components/say/said";
import { useNow } from "@/components/say/use-now";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/fields";
import { plural, t } from "@/i18n";
import { fileName, save } from "@/kit";
import { base64Encode } from "@/lib/bytekit/bytes";
import { relativeTime } from "@/lib/bytekit/time";
import { type AltName, type CertificateFacts, coversHost, isSignedBy, type KeyDocument, type KeyFacts, type NameRow, readKeyDocuments, validState } from "@/lib/bytekit/x509";
import { useLocale } from "@/use-locale";
import own from "./tools.module.css";

const keySize = ({ kind, curve, bits }: KeyFacts): string => [kind, curve ?? (/^(?:RSA|DSA)/.test(kind) && bits ? t("{count} bits", { count: String(bits) }) : "")].filter(Boolean).join(", ");
const rows = (names: NameRow[]): string => names.map(({ label, value }) => `${t(label)}: ${value}`).join("\n");
const listed = (names: AltName[]): string => names.map(({ kind, value }) => (kind === "DNS" ? value : `${kind}: ${value}`)).join("\n");

const keyFact = (key: KeyFacts): Fact => ({ label: "Key", value: keySize(key), level: key.weak ? "bad" : undefined, hint: key.weak ? t("Too weak by today’s standards.") : key.exponent && key.exponent !== "65537" ? t("The exponent is {value}, which is unusual.", { value: key.exponent }) : undefined });
const signatureFact = ({ name, weak }: { name: string; weak: boolean }): Fact => ({ label: "Signature", value: name, level: weak ? "bad" : undefined, hint: weak ? t("Browsers no longer accept this kind of signature.") : undefined });
const pinFact = (pin: string): Fact[] => (pin ? [{ label: "SHA-256 of the key", value: pin, hint: t("For pins and TLSA records. It stays the same when a certificate is renewed with the same key.") }] : []);

function factsOf(one: Exclude<KeyDocument, { type: "unreadable" }>, lang: string): Fact[] {
  switch (one.type) {
    case "certificate":
      return [
        { label: "Issued to", value: rows(one.subject) || t("no name") },
        { label: "Issued by", value: one.selfIssued ? t("itself") : rows(one.issuer), words: one.selfIssued },
        ...(one.names.length ? [{ label: "Valid for these names", value: listed(one.names) }] : []),
        { label: "Valid from", value: dateInWords(one.notBefore, lang), words: true, copies: new Date(one.notBefore).toISOString() },
        { label: "Valid until", value: dateInWords(one.notAfter, lang), words: true, copies: new Date(one.notAfter).toISOString() },
        keyFact(one.key),
        signatureFact(one.signature),
        { label: "May sign other certificates", value: one.authority.may ? (one.authority.levels === null ? t("Yes") : one.authority.levels ? plural(one.authority.levels, "Yes, with {count} level of signers below it", "Yes, with {count} levels of signers below it") : t("Yes, but none that sign others themselves")) : t("No"), words: true, copies: false },
        ...(one.usage.length ? [{ label: "What the key may do", value: one.usage.map((usage) => t(usage)).join(", "), words: true, copies: false as const }] : []),
        ...(one.purposes.length ? [{ label: "Made for", value: one.purposes.map((purpose) => t(purpose)).join(", "), words: true, copies: false as const }] : []),
        { label: "Serial number", value: one.serial },
        { label: "SHA-256 fingerprint", value: one.sha256 },
        { label: "SHA-1 fingerprint", value: one.sha1 },
        ...pinFact(one.pin),
      ];
    case "request":
      return [{ label: "Asked for by", value: rows(one.subject) || t("no name") }, ...(one.names.length ? [{ label: "For these names", value: listed(one.names) }] : []), keyFact(one.key), signatureFact(one.signature), ...pinFact(one.pin)];
    case "public-key":
      return [keyFact(one.key), { label: "Format", value: one.format }, ...pinFact(one.pin)];
    case "private-key":
      return [...(one.key ? [keyFact(one.key)] : []), { label: "Format", value: one.format }, { label: "Password", value: one.locked ? t("Yes, it is locked with one") : t("None. Whoever has this text has the key."), words: true, copies: false, level: one.locked ? "good" : "warn" }];
    case "ssh-key":
      return [keyFact(one.key), ...(one.comment ? [{ label: "Comment", value: one.comment }] : []), { label: "Fingerprint", value: one.sha256 }, { label: "Old fingerprint (MD5)", value: one.md5 }];
  }
}

const kinds: Record<KeyDocument["type"], string> = {
  certificate: "Certificate",
  request: "Request for a certificate",
  "public-key": "Public key",
  "private-key": "Private key",
  "ssh-key": "SSH key",
  unreadable: "Unreadable block",
};

function Dates({ certificate }: { certificate: CertificateFacts }) {
  const lang = useLocale();
  const now = useNow(60_000);
  if (now === null) return null;
  const state = validState(certificate, now);
  const when = relativeTime(state === "early" ? certificate.notBefore : certificate.notAfter, now, lang);
  const soon = state === "valid" && certificate.notAfter - now < 30 * 86_400_000;
  return (
    <Remark level={state === "valid" ? (soon ? "warn" : "good") : "bad"}>
      {state === "valid" ? t("Valid now. It runs out {when}.", { when }) : state === "expired" ? t("It ran out {when}.", { when }) : t("It is not valid yet. It begins {when}.", { when })}
    </Remark>
  );
}

/** Whether one of the other certificates in the text has signed this one. */
function Signer({ certificate, others }: { certificate: CertificateFacts; others: CertificateFacts[] }) {
  useLocale();
  const { result } = useOutcome(
    useMemo(
      () =>
        attempt(async () => {
          for (const other of others) {
            const signed = await isSignedBy(certificate, other);
            if (signed !== false) return { other, signed };
          }
          return { other: null, signed: false };
        }),
      [certificate, others],
    ),
  );
  if (!result) return null;
  if (result.signed === null) return <Remark>{t("This browser cannot check a signature of this kind.")}</Remark>;
  if (!result.other) {
    return certificate.selfIssued ? null : <Remark>{t("The certificate that signed this one is not in the text. Paste it below to check the signature.")}</Remark>;
  }
  if (result.other === certificate) return <Remark>{t("Signed with its own key. Only machines that were told to trust it will accept it.")}</Remark>;
  return <Remark level="good">{t("The signature is right: it was signed by “{name}”, which is also in this text.", { name: result.other.commonName ?? result.other.serial })}</Remark>;
}

const pem = (label: string, bytes: Uint8Array): string => `-----BEGIN ${label}-----\n${base64Encode(bytes, { wrap: 64 })}\n-----END ${label}-----\n`;

/** Systems carry bundles of 140 certificates. When there are more than this, each one says who it is, until when it counts and who signed it, and the rest is opened. */
const MANY = 6;

function Whole({ one, name }: { one: Exclude<KeyDocument, { type: "unreadable" }>; name: string | null }) {
  const lang = useLocale();
  return (
    <>
      <Facts long facts={factsOf(one, lang)} />
      {one.type === "certificate" ? (
        <>
          {one.extensions.length ? (
            <More title="Extensions">
              <dl className={own.extensions}>
                {one.extensions.map(({ oid, name: called, critical, value }) => (
                  <div key={oid}>
                    <dt>
                      {called ? t(called) : <span translate="no">{oid}</span>}
                      {critical ? <small>{t("critical")}</small> : null}
                    </dt>
                    <dd className="print" data-user-content="" translate="no" dir="ltr">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </More>
          ) : null}
          <p className={own.saves}>
            <Button kind="plain" icon={Download} onClick={() => save(new Blob([pem("CERTIFICATE", one.raw)], { type: "application/x-pem-file" }), fileName(name ?? "certificate", "pem"))}>
              {t("Save as PEM")}
            </Button>
            <Button kind="plain" icon={Download} onClick={() => save(new Blob([one.raw as Uint8Array<ArrayBuffer>], { type: "application/pkix-cert" }), fileName(name ?? "certificate", "der"))}>
              {t("Save as DER")}
            </Button>
          </p>
        </>
      ) : null}
    </>
  );
}

function Document({ one, index, total, others, host }: { one: KeyDocument; index: number; total: number; others: CertificateFacts[]; host: string }) {
  useLocale();
  const name = one.type === "unreadable" ? null : "commonName" in one ? (one.commonName ?? one.names[0]?.value ?? null) : one.type === "ssh-key" ? one.comment || null : null;
  const title = total > 1 ? t("{index} of {total}: {kind}", { index: index + 1, total, kind: t(kinds[one.type]) }) : t(kinds[one.type]);
  const names = one.type === "certificate" || one.type === "request" ? one.names : null;
  let covered: ReactNode = null;
  if (names && host.trim() && one.type !== "unreadable" && !(one.type === "certificate" && one.authority.may)) {
    const fits = coversHost(names, host);
    covered = <Remark level={fits ? "good" : "bad"}>{fits ? t("It covers {host}.", { host: host.trim() }) : t("It does not cover {host}. Browsers would show a warning.", { host: host.trim() })}</Remark>;
  }
  return (
    <li>
      <h3>
        <span>{title}</span>
        {name ? (
          <b data-user-content="">
            <bdi>{name}</bdi>
          </b>
        ) : null}
      </h3>
      {one.type === "unreadable" ? (
        <Remark level="bad">{errorText(one.error)}</Remark>
      ) : (
        <>
          {one.type === "certificate" ? (
            <>
              <Dates certificate={one} />
              <Signer certificate={one} others={others} />
            </>
          ) : null}
          {covered}
          {one.type === "private-key" ? <Remark level="warn">{t("This is a private key. Never send it to anyone. It stays in this tab, and it is not kept here.")}</Remark> : null}
          {total > MANY ? (
            <More late title="Names, dates, key and fingerprints">
              <Whole one={one} name={name} />
            </More>
          ) : (
            <Whole one={one} name={name} />
          )}
        </>
      )}
    </li>
  );
}

export default function Certificate() {
  const lang = useLocale();
  const { state, set } = useTool("certificate");
  const { opened } = useBench();
  const { result, error } = useMemo(() => attempt(() => (opened ? readKeyDocuments(opened.bytes) : state.input.trim() ? readKeyDocuments(state.input) : null)), [opened, state.input]);
  const found = useMemo(() => result ?? [], [result]);
  const certificates = useMemo(() => found.filter((one): one is CertificateFacts => one.type === "certificate"), [found]);
  const report = found
    .map((one) => [t(kinds[one.type]), ...(one.type === "unreadable" ? [errorText(one.error)] : factsOf(one, lang).map(({ label, value }) => `${t(label)}: ${value.replaceAll("\n", "; ")}`))].join("\n"))
    .join("\n\n");
  const hosts = found.some((one) => (one.type === "certificate" || one.type === "request") && one.names.length > 0);
  return (
    <Panes lean>
      <Writing
        stay
        lines
        label={opened ? "File" : "Certificate or key"}
        value={state.input}
        placeholder="Paste what begins with -----BEGIN, an SSH key, or open a .pem, .crt, .cer or .der file"
        error={error ? errorText(error) : null}
        onChange={(input) => set({ input })}
        file={<FileCard>{error ? <p>{errorText(error)}</p> : null}</FileCard>}
      >
        {hosts ? (
          <div className={own.sheet}>
            <Field print label="Does it cover this host?" value={state.host} placeholder="www.cardroom.example" onChange={(event) => set({ host: event.target.value })} />
          </div>
        ) : null}
      </Writing>
      <Pane label="What is inside" actions={<ResultActions text={report} file={{ name: "certificate", ending: "txt" }} />}>
        {found.length ? (
          <ol className={own.documents}>
            {found.map((one, index) => (
              <Document key={index} one={one} index={index} total={found.length} others={certificates} host={state.host} />
            ))}
          </ol>
        ) : (
          <p className={own.empty}>{error ? t("The answer appears here as soon as the text can be read.") : t("The answer appears here.")}</p>
        )}
      </Pane>
    </Panes>
  );
}
