import { generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { practiceAuthority, sampleCertificate } from "../samples/certificates";
import { base64Decode, utf8Encode } from "./bytes";
import { type CertificateFacts, coversHost, isSignedBy, readKeyDocuments, validState } from "./x509";
import { edCertificate, oldCertificate, request, sshKeys } from "./x509.fixtures";

const certificate = (pem: string): CertificateFacts => {
  const [found] = readKeyDocuments(pem);
  if (found.type !== "certificate") throw new Error(found.type);
  return found;
};
const der = (pem: string) => base64Decode(pem.replace(/-----[^-]+-----/g, ""));

describe("reading a certificate", () => {
  // Every expected value is what `openssl x509 -text -fingerprint` prints for the same file.
  it("reads names, dates, key and fingerprints", () => {
    const found = certificate(sampleCertificate);
    expect(found).toMatchObject({
      commonName: "cardroom.example",
      issuerName: "Drawer Nine Practice Authority",
      serial: "02:99:00:80",
      version: 3,
      key: { kind: "EC", bits: 256, curve: "P-256", weak: false },
      signature: { name: "ECDSA with SHA-256", weak: false },
      usage: ["Digital signatures"],
      purposes: ["Websites and other TLS servers"],
      authority: { may: false, levels: null },
      selfIssued: false,
      sha256: "C9:1D:29:16:5D:26:A2:03:2C:05:BC:5E:D9:37:7D:C6:73:03:DC:FC:F7:AD:86:F1:D4:0A:81:03:7C:80:81:06",
      sha1: "90:EE:F3:30:29:5F:CE:00:6C:B4:56:25:0E:B0:6F:5E:1D:6F:51:85",
      pin: "BnXQaC5uGM/QDDyc7kNp0Nkz23eVjuq59I+rl+mtR84=",
    });
    expect(new Date(found.notBefore).toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(new Date(found.notAfter).toISOString()).toBe("2035-12-31T23:59:59.000Z");
    expect(found.names.map(({ value }) => value)).toEqual(["cardroom.example", "www.cardroom.example", "*.reader.cardroom.example"]);
    expect(found.extensions.map(({ name, critical }) => [name, critical])).toEqual([
      ["Basic constraints", true],
      ["Key usage", true],
      ["Purposes", false],
      ["Alternative names", false],
      ["Key identifier", false],
      ["Key identifier of the issuer", false],
    ]);
    expect(found.extensions[5].value).toBe("60:40:73:82:E9:1F:20:A0:FC:62:F7:8C:CA:B6:56:95:30:B5:F7:D7");
  });

  it("reads old and unusual ones", () => {
    const found = certificate(oldCertificate);
    expect(found.subject.map(({ label, value }) => `${label}: ${value}`)).toEqual([
      "Country: DE",
      "State or province: Rheinland",
      "Town: Köln",
      "Organisation: Kartenraum GmbH",
      "Department: Lochung",
      "Common name: alt.kartenraum.example",
      "Email: nachtschicht@kartenraum.example",
    ]);
    expect(found).toMatchObject({ selfIssued: true, key: { kind: "RSA", bits: 1024, exponent: "65537", weak: true }, signature: { name: "RSA with SHA-1", weak: true }, serial: "A1:B2:C3:D4:E5:F6:07:18:29:3A:4B:5C:6D:7E:8F:90" });
    // Written with two digits before 2050 and with four after that.
    expect(new Date(found.notBefore).toISOString()).toBe("2049-01-01T00:00:00.000Z");
    expect(new Date(found.notAfter).toISOString()).toBe("2051-06-01T12:00:00.000Z");
    expect(found.names).toEqual([
      { kind: "DNS", value: "neu.kartenraum.example" },
      { kind: "IP", value: "192.0.2.10" },
      { kind: "IP", value: "2001:db8::1" },
      { kind: "Email", value: "lochung@kartenraum.example" },
      { kind: "URI", value: "https://kartenraum.example/a" },
    ]);
    expect(found.sha256.startsWith("5D:9B:43:E4")).toBe(true);
    const byName = Object.fromEntries(found.extensions.map(({ oid, name, value }) => [name ?? oid, value]));
    expect(byName["List of withdrawn certificates"]).toBe("http://crl.kartenraum.example/k.crl");
    expect(byName["Where to ask the issuer"]).toBe("http://ocsp.kartenraum.example");
    expect(byName["1.2.3.4.5"]).toBe("eigen");
  });

  it("knows an authority, and Ed25519", () => {
    expect(certificate(practiceAuthority)).toMatchObject({ authority: { may: true, levels: 0 }, selfIssued: true, usage: ["Signing certificates", "Signing lists of withdrawn certificates"] });
    expect(certificate(edCertificate)).toMatchObject({ key: { kind: "Ed25519", bits: 256 }, signature: { name: "Ed25519" } });
  });

  it("reads the bare bytes and the Base64 without its lines as well", () => {
    const bytes = der(sampleCertificate);
    expect(readKeyDocuments(bytes)[0]).toMatchObject({ type: "certificate", commonName: "cardroom.example" });
    expect(readKeyDocuments(utf8Encode(sampleCertificate))[0]).toMatchObject({ type: "certificate" });
    expect(readKeyDocuments(sampleCertificate.split("\n").slice(1, -1).join("\n"))[0]).toMatchObject({ type: "certificate" });
  });

  it("knows when it is valid", () => {
    const found = certificate(sampleCertificate);
    expect(validState(found, Date.UTC(2025, 11, 31, 23, 59, 59))).toBe("early");
    expect(validState(found, Date.UTC(2026, 0, 1))).toBe("valid");
    expect(validState(found, Date.UTC(2035, 11, 31, 23, 59, 59))).toBe("valid");
    expect(validState(found, Date.UTC(2036, 0, 1))).toBe("expired");
  });

  it("checks a signature with the key of the issuer", async () => {
    const [leaf, authority] = [certificate(sampleCertificate), certificate(practiceAuthority)];
    expect(await isSignedBy(leaf, authority)).toBe(true);
    expect(await isSignedBy(authority, authority)).toBe(true);
    expect(await isSignedBy(authority, leaf)).toBe(false);
    const changed = new Uint8Array(leaf.raw);
    changed[200] ^= 1;
    expect(await isSignedBy({ ...leaf, raw: changed }, authority)).toBe(false);
  });
});

describe("other documents", () => {
  it("reads a request", () => {
    expect(readKeyDocuments(request)[0]).toMatchObject({ type: "request", commonName: "cardroom.example", names: [{ value: "cardroom.example" }, { value: "www.cardroom.example" }], key: { curve: "P-256" } });
    expect(readKeyDocuments(der(request))[0]).toMatchObject({ type: "request" });
  });

  it("describes private keys without their secret", () => {
    const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const ec = generateKeyPairSync("ec", { namedCurve: "secp384r1" });
    const ed = generateKeyPairSync("ed25519");
    const facts = (pem: string | Buffer) => readKeyDocuments(String(pem))[0];
    expect(facts(rsa.privateKey.export({ type: "pkcs8", format: "pem" }))).toEqual({ type: "private-key", key: { kind: "RSA", bits: 2048, curve: null, exponent: "65537", weak: false }, format: "PKCS #8", locked: false });
    expect(facts(rsa.privateKey.export({ type: "pkcs1", format: "pem" }))).toMatchObject({ key: { kind: "RSA", bits: 2048, exponent: "65537" }, format: "PKCS #1" });
    expect(facts(ec.privateKey.export({ type: "sec1", format: "pem" }))).toMatchObject({ key: { kind: "EC", curve: "P-384" }, format: "SEC 1" });
    expect(facts(ec.privateKey.export({ type: "pkcs8", format: "pem" }))).toMatchObject({ key: { kind: "EC", curve: "P-384" } });
    expect(facts(ed.privateKey.export({ type: "pkcs8", format: "pem" }))).toMatchObject({ key: { kind: "Ed25519" } });
    expect(facts(rsa.privateKey.export({ type: "pkcs8", format: "pem", cipher: "aes-256-cbc", passphrase: "x" }))).toMatchObject({ key: null, locked: true });
    expect(facts(rsa.publicKey.export({ type: "spki", format: "pem" }))).toMatchObject({ type: "public-key", key: { bits: 2048 }, format: "SPKI" });
    expect(facts(rsa.publicKey.export({ type: "pkcs1", format: "pem" }))).toMatchObject({ type: "public-key", key: { bits: 2048 }, format: "PKCS #1" });
    for (const [type, format] of [["pkcs8", "private-key"], ["pkcs1", "private-key"]] as const) expect(readKeyDocuments(new Uint8Array(rsa.privateKey.export({ type, format: "der" })))[0].type).toBe(format);
  });

  it("reads SSH keys line by line, with the fingerprints of ssh-keygen", () => {
    const found = readKeyDocuments(sshKeys);
    expect(found).toHaveLength(3);
    expect(found[0]).toMatchObject({ type: "ssh-key", key: { kind: "Ed25519", bits: 256 }, comment: "nora@cardroom", sha256: "SHA256:y0Nxd+MjbWG6+HncvBG2UNRsRYIZi4xMdMfUbinbu/Q", md5: "f5:47:d4:d3:50:11:4d:75:b5:32:7a:e3:b8:15:e8:3c" });
    expect(found[1]).toMatchObject({ key: { kind: "EC", bits: 384 }, comment: "", sha256: "SHA256:pU1wT17UrQXJiQhqtFhorJabB237axZrnm/2IFSx2xk" });
    expect(found[2]).toMatchObject({ key: { kind: "RSA", bits: 3072, exponent: "65537" }, comment: "reader 029", sha256: "SHA256:Vmx3fdq2NnN6Lrcrgssavx8e+ZCPt/owowqyjS9KMT8" });
  });
});

describe("what cannot be read", () => {
  it("goes on with the other blocks when one is broken", () => {
    const half = sampleCertificate.replace(/MIICS/, "MIIC");
    const found = readKeyDocuments(`${half}\n${practiceAuthority}`);
    expect(found.map(({ type }) => type)).toEqual(["unreadable", "certificate"]);
  });

  it("says what is missing", () => {
    expect(readKeyDocuments(sampleCertificate.replace(/-----END.*/, ""))[0]).toMatchObject({ type: "unreadable", error: { key: "The line -----END {label}----- is missing, so the block is not complete." } });
    expect(() => readKeyDocuments("hello")).toThrow("No certificate or key found");
    expect(() => readKeyDocuments("")).toThrow("Paste a certificate");
    expect(() => readKeyDocuments(new Uint8Array([0x30, 0x82, 0xff, 0xff, 1]))).toThrow("breaks off");
    expect(() => readKeyDocuments(utf8Encode("PK not a certificate"))).toThrow();
  });

  it("never fails in another way, however the bytes are damaged", () => {
    const bytes = der(sampleCertificate);
    for (let at = 0; at < bytes.length; at += 1) {
      const damaged = new Uint8Array(bytes);
      damaged[at] = (damaged[at] * 7 + at) & 255;
      try {
        readKeyDocuments(damaged);
      } catch (error) {
        expect((error as { key?: string }).key, `byte ${at}: ${String(error)}`).toBeTruthy();
      }
    }
  });
});

describe("names of hosts", () => {
  const { names } = certificate(sampleCertificate);
  it.each([
    ["cardroom.example", true],
    ["CARDROOM.example.", true],
    ["a.reader.cardroom.example", true],
    ["a.b.reader.cardroom.example", false],
    ["reader.cardroom.example", false],
    ["shop.cardroom.example", false],
    [".reader.cardroom.example", false],
  ])("%s is covered: %s", (host, covered) => {
    expect(coversHost(names, host)).toBe(covered);
  });
});
