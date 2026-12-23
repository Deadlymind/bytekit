import { base64Decode, base64Encode, bytesEqual, toHex, utf8Decode } from "./bytes";
import { bitCount, children, DerError, type DerNode, expectTag, isContext, numberBytes, oidText, readNode, TAG, textOf, timeOf } from "./der";
import { hashBytes } from "./hash";
import { InputError } from "./input-error";
import { writeAddress } from "./subnet";
// Certificates, certificate requests and keys, read without trusting them.

export class CertificateError extends InputError {}

const oids: Record<string, string> = {
  "2.5.4.3": "Common name",
  "2.5.4.4": "Surname",
  "2.5.4.5": "Serial number",
  "2.5.4.6": "Country",
  "2.5.4.7": "Town",
  "2.5.4.8": "State or province",
  "2.5.4.9": "Street",
  "2.5.4.10": "Organisation",
  "2.5.4.11": "Department",
  "2.5.4.12": "Title",
  "2.5.4.15": "Kind of business",
  "2.5.4.17": "Postcode",
  "2.5.4.42": "First name",
  "2.5.4.97": "Organisation number",
  "1.2.840.113549.1.9.1": "Email",
  "0.9.2342.19200300.100.1.25": "Domain part",
  "0.9.2342.19200300.100.1.1": "User ID",
  "1.3.6.1.4.1.311.60.2.1.3": "Country of registration",
};
const COMMON_NAME = "2.5.4.3";

type Signature = [name: string, weak: boolean];
const signatures: Record<string, Signature> = {
  "1.2.840.113549.1.1.4": ["RSA with MD5", true],
  "1.2.840.113549.1.1.5": ["RSA with SHA-1", true],
  "1.2.840.113549.1.1.10": ["RSA-PSS", false],
  "1.2.840.113549.1.1.11": ["RSA with SHA-256", false],
  "1.2.840.113549.1.1.12": ["RSA with SHA-384", false],
  "1.2.840.113549.1.1.13": ["RSA with SHA-512", false],
  "1.2.840.10040.4.3": ["DSA with SHA-1", true],
  "2.16.840.1.101.3.4.3.2": ["DSA with SHA-256", false],
  "1.2.840.10045.4.1": ["ECDSA with SHA-1", true],
  "1.2.840.10045.4.3.2": ["ECDSA with SHA-256", false],
  "1.2.840.10045.4.3.3": ["ECDSA with SHA-384", false],
  "1.2.840.10045.4.3.4": ["ECDSA with SHA-512", false],
  "1.3.101.112": ["Ed25519", false],
  "1.3.101.113": ["Ed448", false],
  "2.16.840.1.101.3.4.3.17": ["ML-DSA-44", false],
  "2.16.840.1.101.3.4.3.18": ["ML-DSA-65", false],
  "2.16.840.1.101.3.4.3.19": ["ML-DSA-87", false],
};
const curves: Record<string, [name: string, bits: number]> = {
  "1.2.840.10045.3.1.7": ["P-256", 256],
  "1.3.132.0.34": ["P-384", 384],
  "1.3.132.0.35": ["P-521", 521],
  "1.3.132.0.10": ["secp256k1", 256],
  "1.3.132.0.33": ["P-224", 224],
  "1.2.840.10045.3.1.1": ["P-192", 192],
  "1.3.36.3.3.2.8.1.1.7": ["brainpoolP256r1", 256],
  "1.3.36.3.3.2.8.1.1.11": ["brainpoolP384r1", 384],
};
const plainKeys: Record<string, [name: string, bits: number]> = {
  "1.3.101.110": ["X25519", 256],
  "1.3.101.111": ["X448", 448],
  "1.3.101.112": ["Ed25519", 256],
  "1.3.101.113": ["Ed448", 456],
  "2.16.840.1.101.3.4.3.17": ["ML-DSA-44", 10496],
  "2.16.840.1.101.3.4.3.18": ["ML-DSA-65", 15616],
  "2.16.840.1.101.3.4.3.19": ["ML-DSA-87", 20736],
};
const purposes: Record<string, string> = {
  "1.3.6.1.5.5.7.3.1": "Websites and other TLS servers",
  "1.3.6.1.5.5.7.3.2": "Signing in to servers (TLS clients)",
  "1.3.6.1.5.5.7.3.3": "Signing programs",
  "1.3.6.1.5.5.7.3.4": "Email",
  "1.3.6.1.5.5.7.3.8": "Timestamps",
  "1.3.6.1.5.5.7.3.9": "Answers about withdrawn certificates (OCSP)",
  "1.3.6.1.4.1.311.20.2.2": "Signing in with a smart card",
  "2.5.29.37.0": "Anything",
};
const extensionNames: Record<string, string> = {
  "2.5.29.14": "Key identifier",
  "2.5.29.15": "Key usage",
  "2.5.29.17": "Alternative names",
  "2.5.29.18": "Alternative names of the issuer",
  "2.5.29.19": "Basic constraints",
  "2.5.29.30": "Name constraints",
  "2.5.29.31": "List of withdrawn certificates",
  "2.5.29.32": "Certificate policies",
  "2.5.29.35": "Key identifier of the issuer",
  "2.5.29.37": "Purposes",
  "1.3.6.1.5.5.7.1.1": "Where to ask the issuer",
  "1.3.6.1.5.5.7.1.24": "Required TLS features",
  "1.3.6.1.4.1.11129.2.4.2": "Entries in public certificate logs",
  "1.3.6.1.4.1.11129.2.4.3": "Draft for a public certificate log",
};
// The first bit of the byte is the first of these.
const usages = ["Digital signatures", "Non-repudiation", "Encrypting keys", "Encrypting data", "Key agreement", "Signing certificates", "Signing lists of withdrawn certificates", "Encrypting only", "Decrypting only"];

const named = <T>(table: Record<string, T>, key: string): T | undefined => (Object.hasOwn(table, key) ? table[key] : undefined);

export type NameRow = { label: string; value: string; oid: string };
export type KeyFacts = { kind: string; bits: number | null; curve: string | null; exponent: string | null; weak: boolean };
export type AltName = { kind: "DNS" | "IP" | "Email" | "URI" | "Other"; value: string };
export type Extension = { oid: string; name: string | null; critical: boolean; value: string };

export type CertificateFacts = {
  type: "certificate";
  subject: NameRow[];
  issuer: NameRow[];
  commonName: string | null;
  issuerName: string | null;
  notBefore: number;
  notAfter: number;
  serial: string;
  version: number;
  key: KeyFacts;
  signature: { name: string; weak: boolean };
  names: AltName[];
  usage: string[];
  purposes: string[];
  /** Whether it may sign other certificates, and how many more levels below. */
  authority: { may: boolean; levels: number | null };
  selfIssued: boolean;
  extensions: Extension[];
  sha256: string;
  sha1: string;
  /** SHA-256 of the public key alone, as pins and DANE records use it. */
  pin: string;
  raw: Uint8Array;
};
export type RequestFacts = { type: "request"; subject: NameRow[]; commonName: string | null; names: AltName[]; key: KeyFacts; signature: { name: string; weak: boolean }; pin: string };
export type PublicKeyFacts = { type: "public-key"; key: KeyFacts; format: string; pin: string };
export type PrivateKeyFacts = { type: "private-key"; key: KeyFacts | null; format: string; locked: boolean };
export type SshKeyFacts = { type: "ssh-key"; key: KeyFacts; comment: string; sha256: string; md5: string };
export type Unreadable = { type: "unreadable"; label: string; error: InputError };
export type KeyDocument = CertificateFacts | RequestFacts | PublicKeyFacts | PrivateKeyFacts | SshKeyFacts | Unreadable;

const colons = (bytes: Uint8Array): string => (toHex(bytes, true).match(/../g) ?? []).join(":");

function readName(node: DerNode): NameRow[] {
  return children(expectTag(node, TAG.sequence)).flatMap((set) =>
    children(set).map((pair) => {
      const [type, value] = children(pair);
      const oid = oidText(expectTag(type, TAG.oid));
      return { oid, label: named(oids, oid) ?? oid, value: (value && textOf(value)) ?? (value ? colons(value.content) : "") };
    }),
  );
}
const lastOf = (rows: NameRow[], oid: string): string | null => rows.findLast((row) => row.oid === oid)?.value ?? null;

function rsaFacts(sequence: DerNode, kind = "RSA"): KeyFacts {
  const [modulus, exponent] = children(expectTag(sequence, TAG.sequence)).filter(({ tag }) => tag === TAG.integer);
  const bits = bitCount(numberBytes(expectTag(modulus, TAG.integer)));
  return { kind, bits, curve: null, exponent: exponent ? BigInt(`0x${toHex(numberBytes(exponent)) || "0"}`).toString() : null, weak: bits < 2048 };
}
function curveFacts(oid: string): KeyFacts {
  const curve = named(curves, oid);
  return { kind: "EC", bits: curve?.[1] ?? null, curve: curve?.[0] ?? oid, exponent: null, weak: curve !== undefined && curve[1] < 256 };
}

/** The algorithm of a public or a private key, and what its parameters say. */
function readAlgorithm(node: DerNode): { oid: string; parameter: DerNode | undefined } {
  const [oid, parameter] = children(expectTag(node, TAG.sequence));
  return { oid: oidText(expectTag(oid, TAG.oid)), parameter };
}

function readPublicKey(node: DerNode): KeyFacts {
  const [algorithm, bits] = children(expectTag(node, TAG.sequence));
  const { oid, parameter } = readAlgorithm(algorithm);
  const value = expectTag(bits, TAG.bits).content.subarray(1);
  if (oid === "1.2.840.113549.1.1.1" || oid === "1.2.840.113549.1.1.10") return rsaFacts(readNode(value), oid.endsWith(".10") ? "RSA-PSS" : "RSA");
  if (oid === "1.2.840.10045.2.1") return curveFacts(parameter?.tag === TAG.oid ? oidText(parameter) : "");
  const plain = named(plainKeys, oid);
  if (plain) return { kind: plain[0], bits: plain[1], curve: null, exponent: null, weak: false };
  if (oid === "1.2.840.10040.4.1") {
    const prime = parameter?.tag === TAG.sequence ? children(parameter)[0] : undefined;
    const size = prime ? bitCount(numberBytes(prime)) : null;
    return { kind: "DSA", bits: size, curve: null, exponent: null, weak: true };
  }
  return { kind: oid, bits: null, curve: null, exponent: null, weak: false };
}

const readSignature = (node: DerNode): { name: string; weak: boolean } => {
  const { oid } = readAlgorithm(node);
  const found = named(signatures, oid);
  return { name: found?.[0] ?? oid, weak: found?.[1] ?? false };
};

function readAltNames(value: Uint8Array): AltName[] {
  return children(readNode(value)).map((node): AltName => {
    const text = () => utf8Decode(node.content);
    if (isContext(node, 2)) return { kind: "DNS", value: text() };
    if (isContext(node, 1)) return { kind: "Email", value: text() };
    if (isContext(node, 6)) return { kind: "URI", value: text() };
    if (isContext(node, 7) && (node.content.length === 4 || node.content.length === 16)) return { kind: "IP", value: writeAddress(BigInt(`0x${toHex(node.content)}`), node.content.length === 4 ? 4 : 6) };
    return { kind: "Other", value: colons(node.content.subarray(0, 40)) };
  });
}

type Read = Pick<CertificateFacts, "names" | "usage" | "purposes" | "authority" | "extensions">;

/** Every address that stands somewhere inside, for lists of links. */
function addressesIn(node: DerNode, found: string[] = []): string[] {
  if (isContext(node, 6)) found.push(utf8Decode(node.content));
  else if (node.tag & 0x20) for (const child of children(node)) addressesIn(child, found);
  return found;
}

function readExtensions(list: DerNode[]): Read {
  const read: Read = { names: [], usage: [], purposes: [], authority: { may: false, levels: null }, extensions: [] };
  for (const entry of list) {
    const parts = children(expectTag(entry, TAG.sequence));
    const oid = oidText(expectTag(parts[0], TAG.oid));
    const critical = parts[1]?.tag === TAG.boolean && parts[1].content[0] !== 0;
    const { content } = expectTag(parts.at(-1), TAG.bytes);
    let value: string;
    try {
      if (oid === "2.5.29.17") {
        read.names = readAltNames(content);
        value = read.names.map((name) => name.value).join(", ");
      } else if (oid === "2.5.29.15") {
        const bits = readNode(content).content;
        read.usage = usages.filter((_, index) => (bits[1 + (index >> 3)] ?? 0) & (128 >> (index & 7)));
        value = "";
      } else if (oid === "2.5.29.37") {
        read.purposes = children(readNode(content)).map((one) => named(purposes, oidText(one)) ?? oidText(one));
        value = "";
      } else if (oid === "2.5.29.19") {
        const [may, levels] = children(readNode(content));
        const allowed = may?.tag === TAG.boolean && may.content[0] !== 0;
        read.authority = { may: allowed, levels: allowed && levels?.tag === TAG.integer ? levels.content[0] : null };
        value = "";
      } else if (oid === "2.5.29.14") value = colons(readNode(content).content);
      else if (oid === "2.5.29.35") value = colons(children(readNode(content)).find((one) => isContext(one, 0))?.content ?? new Uint8Array(0));
      else if (oid === "2.5.29.31" || oid === "1.3.6.1.5.5.7.1.1") value = addressesIn(readNode(content)).join(", ");
      else if (oid === "2.5.29.32") value = children(readNode(content)).map((one) => oidText(children(one)[0])).join(", ");
      else {
        const plain = readNode(content);
        value = textOf(plain) ?? colons(content.subarray(0, 24)) + (content.length > 24 ? "…" : "");
      }
    } catch {
      value = colons(content.subarray(0, 24)) + (content.length > 24 ? "…" : "");
    }
    read.extensions.push({ oid, name: named(extensionNames, oid) ?? null, critical, value });
  }
  return read;
}

const pinOf = (key: DerNode): string => base64Encode(hashBytes("SHA-256", key.raw));

export function readCertificate(bytes: Uint8Array): CertificateFacts {
  const outer = expectTag(readNode(bytes), TAG.sequence);
  const [body, algorithm] = children(outer);
  const fields = children(expectTag(body, TAG.sequence));
  const versioned = isContext(fields[0], 0);
  const version = versioned ? children(fields[0])[0].content[0] + 1 : 1;
  const [serial, , issuer, validity, subject, key, ...rest] = versioned ? fields.slice(1) : fields;
  const [notBefore, notAfter] = children(expectTag(validity, TAG.sequence)).map(timeOf);
  const holder = rest.find((node) => isContext(node, 3));
  const extensions = readExtensions(holder ? children(children(holder)[0]) : []);
  const [subjectRows, issuerRows] = [readName(subject), readName(issuer)];
  return {
    type: "certificate",
    subject: subjectRows,
    issuer: issuerRows,
    commonName: lastOf(subjectRows, COMMON_NAME),
    issuerName: lastOf(issuerRows, COMMON_NAME) ?? issuerRows[0]?.value ?? null,
    notBefore,
    notAfter,
    serial: colons(numberBytes(expectTag(serial, TAG.integer))),
    version,
    key: readPublicKey(key),
    signature: readSignature(algorithm),
    ...extensions,
    selfIssued: bytesEqual(subject.raw, issuer.raw),
    sha256: colons(hashBytes("SHA-256", outer.raw)),
    sha1: colons(hashBytes("SHA-1", outer.raw)),
    pin: pinOf(key),
    raw: outer.raw,
  };
}

function readRequest(bytes: Uint8Array): RequestFacts {
  const [body, algorithm] = children(expectTag(readNode(bytes), TAG.sequence));
  const [, subject, key, attributes] = children(expectTag(body, TAG.sequence));
  const wanted = attributes ? children(attributes).find((one) => oidText(children(one)[0]) === "1.2.840.113549.1.9.14") : undefined;
  const extensions = readExtensions(wanted ? children(children(children(wanted)[1])[0]) : []);
  const rows = readName(subject);
  return { type: "request", subject: rows, commonName: lastOf(rows, COMMON_NAME), names: extensions.names, key: readPublicKey(key), signature: readSignature(algorithm), pin: pinOf(key) };
}

/** Kind and size of a private key. Its secret numbers are not even looked at. */
function readPrivateKey(bytes: Uint8Array, label: string): PrivateKeyFacts {
  const parts = children(expectTag(readNode(bytes), TAG.sequence));
  if (label === "RSA PRIVATE KEY") return { type: "private-key", key: rsaFacts({ ...readNode(bytes), content: readNode(bytes).content.subarray(parts[0].raw.length) }), format: "PKCS #1", locked: false };
  if (label === "EC PRIVATE KEY") {
    const curve = parts.find((node) => isContext(node, 0));
    return { type: "private-key", key: curve ? curveFacts(oidText(children(curve)[0])) : null, format: "SEC 1", locked: false };
  }
  // PKCS #8: a version, the algorithm, and the key in a box of its own.
  const { oid, parameter } = readAlgorithm(parts[1]);
  const inner = expectTag(parts[2], TAG.bytes).content;
  const plain = named(plainKeys, oid);
  let key: KeyFacts | null = null;
  if (oid === "1.2.840.113549.1.1.1" || oid === "1.2.840.113549.1.1.10") {
    const box = readNode(inner);
    key = rsaFacts({ ...box, content: box.content.subarray(children(box)[0].raw.length) });
  } else if (oid === "1.2.840.10045.2.1") key = curveFacts(parameter?.tag === TAG.oid ? oidText(parameter) : "");
  else if (plain) key = { kind: plain[0], bits: plain[1], curve: null, exponent: null, weak: false };
  return { type: "private-key", key, format: "PKCS #8", locked: false };
}

/** The fields of an SSH key, each with its length in front. */
function sshFields(bytes: Uint8Array): Uint8Array[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const fields: Uint8Array[] = [];
  for (let at = 0; at + 4 <= bytes.length; ) {
    const length = view.getUint32(at);
    if (at + 4 + length > bytes.length) throw new CertificateError("This SSH key is not complete.");
    fields.push(bytes.subarray(at + 4, at + 4 + length));
    at += 4 + length;
  }
  return fields;
}

function sshFacts(fields: Uint8Array[]): KeyFacts {
  const kind = utf8Decode(fields[0] ?? new Uint8Array(0));
  const base = { curve: null, exponent: null, weak: false };
  if (kind === "ssh-rsa") {
    const bits = bitCount(fields[2] ?? new Uint8Array(0));
    return { kind: "RSA", bits, curve: null, exponent: BigInt(`0x${toHex(fields[1] ?? new Uint8Array(1)) || "0"}`).toString(), weak: bits < 2048 };
  }
  if (/^(sk-)?ssh-ed25519/.test(kind)) return { ...base, kind: "Ed25519", bits: 256 };
  if (/ecdsa-sha2-nistp/.test(kind)) {
    const bits = Number(/nistp(\d+)/.exec(kind)?.[1]);
    return { ...base, kind: "EC", bits, curve: `P-${bits}` };
  }
  if (kind === "ssh-dss") return { ...base, kind: "DSA", bits: bitCount(fields[1] ?? new Uint8Array(0)), weak: true };
  return { ...base, kind, bits: null };
}

const sshLine = /(?:^|\s)((?:sk-)?(?:ssh-(?:rsa|dss|ed25519)|ecdsa-sha2-nistp\d+)(?:@openssh\.com)?)\s+(AAAA[A-Za-z0-9+/]+={0,2})(?:[ \t]+(.*))?$/;

export function readSshKey(line: string): SshKeyFacts | null {
  const found = sshLine.exec(line.trim());
  if (!found) return null;
  let bytes: Uint8Array;
  try {
    bytes = base64Decode(found[2]);
  } catch {
    throw new CertificateError("This SSH key is not complete.");
  }
  return {
    type: "ssh-key",
    key: sshFacts(sshFields(bytes)),
    comment: found[3]?.trim() ?? "",
    sha256: `SHA256:${base64Encode(hashBytes("SHA-256", bytes), { padding: false })}`,
    md5: toHex(hashBytes("MD5", bytes)).match(/../g)?.join(":") ?? "",
  };
}

/** An OpenSSH private key: its public half stands in front in the clear. */
function readOpenSsh(bytes: Uint8Array): PrivateKeyFacts {
  const magic = "openssh-key-v1\0";
  if (utf8Decode(bytes.subarray(0, magic.length)) !== magic) throw new CertificateError("This does not have the structure of a certificate or a key.");
  const rest = bytes.subarray(magic.length);
  const view = new DataView(rest.buffer, rest.byteOffset, rest.length);
  const fields: Uint8Array[] = [];
  let at = 0;
  for (let index = 0; index < 4 && at + 4 <= rest.length; index += 1) {
    if (index === 3) at += 4; // How many keys follow.
    const length = view.getUint32(at);
    fields.push(rest.subarray(at + 4, at + 4 + length));
    at += 4 + length;
  }
  return { type: "private-key", key: fields[3] ? sshFacts(sshFields(fields[3])) : null, format: "OpenSSH", locked: utf8Decode(fields[0] ?? new Uint8Array(0)) !== "none" };
}

function readLabelled(label: string, bytes: Uint8Array, body: string): KeyDocument {
  if (/^(TRUSTED |X509 )?CERTIFICATE$/.test(label)) return readCertificate(bytes);
  if (/^(NEW )?CERTIFICATE REQUEST$/.test(label)) return readRequest(bytes);
  if (label === "PUBLIC KEY") {
    const node = readNode(bytes);
    return { type: "public-key", key: readPublicKey(node), format: "SPKI", pin: pinOf(node) };
  }
  if (label === "RSA PUBLIC KEY") return { type: "public-key", key: rsaFacts(readNode(bytes)), format: "PKCS #1", pin: "" };
  if (label === "ENCRYPTED PRIVATE KEY") return { type: "private-key", key: null, format: "PKCS #8", locked: true };
  if (label === "OPENSSH PRIVATE KEY") return readOpenSsh(bytes);
  if (/PRIVATE KEY$/.test(label)) return /^Proc-Type:.*ENCRYPTED/m.test(body) ? { type: "private-key", key: null, format: "PEM", locked: true } : readPrivateKey(bytes, label);
  throw new CertificateError("This page does not read “{label}” blocks.", { label });
}

/** Works out what bare bytes are. Certificates, requests and keys all begin alike. */
function readBare(bytes: Uint8Array): KeyDocument {
  const node = readNode(bytes);
  const parts = children(expectTag(node, TAG.sequence));
  if (parts.length === 3 && parts[0].tag === TAG.sequence && parts[2].tag === TAG.bits) {
    const inner = children(parts[0]);
    return isContext(inner[0], 0) || (inner[0]?.tag === TAG.integer && inner.length >= 6) ? readCertificate(bytes) : readRequest(bytes);
  }
  if (parts.length === 2 && parts[0].tag === TAG.sequence && parts[1].tag === TAG.bits) return readLabelled("PUBLIC KEY", bytes, "");
  if (parts.length === 2 && parts[0].tag === TAG.sequence && parts[1].tag === TAG.bytes) return readLabelled("ENCRYPTED PRIVATE KEY", bytes, "");
  if (parts.length === 2 && parts.every(({ tag }) => tag === TAG.integer)) return readLabelled("RSA PUBLIC KEY", bytes, "");
  if (parts[0]?.tag === TAG.integer && parts[1]?.tag === TAG.sequence && parts[2]?.tag === TAG.bytes) return readPrivateKey(bytes, "PRIVATE KEY");
  if (parts[0]?.tag === TAG.integer && parts[1]?.tag === TAG.bytes) return readPrivateKey(bytes, "EC PRIVATE KEY");
  if (parts.length >= 9 && parts.every(({ tag }) => tag === TAG.integer)) return readPrivateKey(bytes, "RSA PRIVATE KEY");
  if (parts[0]?.tag === TAG.integer && parts[1]?.tag === TAG.sequence) throw new CertificateError("This looks like a .p12 or .pfx file. It is locked with a password, and this page cannot open it.");
  if (parts[0]?.tag === TAG.oid) throw new CertificateError("This is a bundle in the .p7b format. Save its certificates as PEM and paste those.");
  throw new CertificateError("This does not have the structure of a certificate or a key.");
}

const pemBlock = /-----BEGIN ([A-Z0-9 #]+)-----([\s\S]*?)(?:-----END \1-----|$)/g;

/** Reads everything that is there: PEM blocks one after the other, SSH keys line by line, or bare DER. */
export function readKeyDocuments(input: string | Uint8Array): KeyDocument[] {
  if (typeof input !== "string") {
    const start = utf8Decode(input.subarray(0, 4000));
    if (/-----BEGIN |^\s*(ssh-|ecdsa-|sk-)/.test(start)) return readKeyDocuments(utf8Decode(input));
    if (!input.length) throw new CertificateError("This file is empty.");
    return [readBare(input)];
  }
  const text = input.trim();
  if (!text) throw new CertificateError("Paste a certificate, a request or a key.");
  const blocks = [...text.matchAll(pemBlock)];
  const attempt = (label: string, read: () => KeyDocument): KeyDocument => {
    try {
      return read();
    } catch (error) {
      if (error instanceof InputError) return { type: "unreadable", label, error };
      return { type: "unreadable", label, error: new CertificateError("This does not have the structure of a certificate or a key.") };
    }
  };
  if (blocks.length) {
    return blocks.map(([whole, label, body]) =>
      attempt(label, () => {
        if (!whole.endsWith("-----")) throw new CertificateError("The line -----END {label}----- is missing, so the block is not complete.", { label });
        const base64 = body.replace(/^[A-Za-z-]+:.*$/gm, "");
        let bytes: Uint8Array;
        try {
          bytes = base64Decode(base64);
        } catch (error) {
          throw error instanceof InputError ? error : new CertificateError("The text between the lines is not Base64.");
        }
        return readLabelled(label, bytes, body);
      }),
    );
  }
  const lines = text.split(/\r?\n/).filter((line) => line.trim() && !line.trim().startsWith("#"));
  if (lines.some((line) => sshLine.test(line.trim()))) return lines.map((line) => attempt("SSH", () => readSshKey(line) ?? { type: "unreadable", label: "SSH", error: new CertificateError("This line is not an SSH key.") }));
  // The Base64 of a certificate without its first and last line.
  if (/^[A-Za-z0-9+/=\s]+$/.test(text) && text.length > 40) {
    let bytes: Uint8Array | null = null;
    try {
      bytes = base64Decode(text);
    } catch {
      // Not even Base64: the message below fits.
    }
    if (bytes && bytes[0] === TAG.sequence) return [readBare(bytes)];
  }
  throw new CertificateError("No certificate or key found. A PEM block starts with -----BEGIN and ends with -----END.");
}

const webAlgorithms: Record<string, { name: string; hash?: string }> = {
  "RSA with SHA-1": { name: "RSASSA-PKCS1-v1_5", hash: "SHA-1" },
  "RSA with SHA-256": { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
  "RSA with SHA-384": { name: "RSASSA-PKCS1-v1_5", hash: "SHA-384" },
  "RSA with SHA-512": { name: "RSASSA-PKCS1-v1_5", hash: "SHA-512" },
  "ECDSA with SHA-256": { name: "ECDSA", hash: "SHA-256" },
  "ECDSA with SHA-384": { name: "ECDSA", hash: "SHA-384" },
  "ECDSA with SHA-512": { name: "ECDSA", hash: "SHA-512" },
  Ed25519: { name: "Ed25519" },
};

/** Checks the signature of a certificate with the key of another one. Null when this browser cannot check that kind. */
export async function isSignedBy(certificate: CertificateFacts, issuer: CertificateFacts): Promise<boolean | null> {
  const algorithm = named(webAlgorithms, certificate.signature.name);
  const subtle = globalThis.crypto?.subtle;
  if (!algorithm || !subtle) return null;
  try {
    const [body, , bits] = children(readNode(certificate.raw));
    const fields = children(children(readNode(issuer.raw))[0]);
    const key = isContext(fields[0], 0) ? fields[6] : fields[5];
    const wanted = algorithm.name === "ECDSA" ? { name: "ECDSA", namedCurve: issuer.key.curve ?? "" } : algorithm;
    const imported = await subtle.importKey("spki", new Uint8Array(key.raw), wanted, false, ["verify"]);
    let signature = new Uint8Array(bits.content.subarray(1));
    if (algorithm.name === "ECDSA") {
      // Certificates keep two numbers with their lengths, the browser wants both at full length in a row.
      const size = Math.ceil((issuer.key.bits ?? 0) / 8);
      const flat = new Uint8Array(size * 2);
      children(readNode(signature)).forEach((number, index) => {
        const value = numberBytes(number);
        flat.set(value, size * (index + 1) - value.length);
      });
      signature = flat;
    }
    return await subtle.verify(algorithm, imported, signature, new Uint8Array(body.raw));
  } catch (error) {
    if (error instanceof DerError) return false;
    return null;
  }
}

/** Whether a host name is covered by one of the names. A star stands for exactly one part. */
export function coversHost(names: AltName[], host: string): boolean {
  const wanted = host.trim().toLowerCase().replace(/\.$/, "");
  return names.some(({ kind, value }) => {
    const name = value.toLowerCase();
    if (kind === "IP") return name === wanted;
    if (kind !== "DNS") return false;
    return name === wanted || (name.startsWith("*.") && wanted.includes(".") && wanted.slice(wanted.indexOf(".")) === name.slice(1) && !wanted.startsWith("."));
  });
}

export type ValidState = "early" | "valid" | "expired";
export const validState = ({ notBefore, notAfter }: Pick<CertificateFacts, "notBefore" | "notAfter">, now: number): ValidState => (now < notBefore ? "early" : now > notAfter ? "expired" : "valid");
