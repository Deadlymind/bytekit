import { base64Decode, dataUrlMediaType, fromHex, isValidUtf8, sniffFileType, utf8Decode, withoutEnd } from "../bytekit/bytes";
import { decompress, gzipHeader, sniffWrapper } from "../bytekit/compress";
import { decodeEntities } from "../bytekit/entities";
import { unescapeString } from "../bytekit/escape";
import type { EscapeTarget } from "../bytekit/lists";
import { InputError } from "../bytekit/input-error";
import { cleanToken, type DecodedJwt, decodeJwt, explainClaims, tokenValidity } from "../bytekit/jwt";
import { say, sayMany } from "../bytekit/say";
import { unicodeDecode } from "../bytekit/unicode";
import { urlDecode } from "../bytekit/url";
import { type KeyDocument, readKeyDocuments } from "../bytekit/x509";
import { attempt, cut, type Detector, type Guess, type Row, type Shown } from "./guess";
// Texts with another text inside: encoded, packed, signed.

/** How much of a text can be read by a person, from 0 to 1. */
export function readable(text: string): number {
  if (!text) return 0;
  let good = 0;
  let all = 0;
  for (const char of text) {
    all += 1;
    if (/[\p{L}\p{M}\p{N}\p{P}\p{Zs}\p{Sc}\p{Sm}\p{Emoji}\n\r\t]/u.test(char)) good += /[\p{L}\p{N}\p{Zs}\n]/u.test(char) ? 1 : 0.7;
    else good -= 2;
  }
  return Math.max(0, good / all);
}

export const token: Detector = ({ text, now }) => {
  const clean = cleanToken(text);
  if (/^eyJ[\w-]+(?:\.[\w-]*){4}$/.test(clean)) return { slug: "jwt", sure: 90, why: say("Five Base64URL parts with dots between them: an encrypted token."), main: say("Only the holder of the key can read it"), state: { token: clean, secret: "" } };
  if (!/^[\w-]+(?:\.[\w-]*){1,3}$/.test(clean)) return null;
  let jwt: DecodedJwt;
  try {
    jwt = decodeJwt(clean);
  } catch (error) {
    if (!/^eyJ[\w-]{8,}\./.test(clean) || !(error instanceof InputError)) return null;
    return { slug: "jwt", sure: 76, why: say("It starts like a token, but it is not complete."), main: { text: error.key, values: error.values }, state: { token: clean, secret: "" } };
  }
  if (!jwt.header.alg && !jwt.header.typ) return null;
  const claims = jwt.written ? explainClaims(jwt.written, now ?? 0) : [];
  const time = ({ exp }: Record<string, unknown>): Shown | null => (typeof exp === "number" && Math.abs(exp) < 1e11 ? { time: exp * 1000 } : null);
  const until = jwt.payload ? time(jwt.payload) : null;
  const state = jwt.payload && now !== null ? tokenValidity(jwt.payload, now).state : null;
  const rows: Row[] = claims
    .filter(({ claim }) => !["exp", "iat", "nbf"].includes(claim))
    .slice(0, 3)
    .map(({ claim, value }) => ({ label: claim, value: cut(value, 60) }));
  if (until) rows.push({ label: state === "expired" ? "Expired" : "Expires", value: until });
  const says = (name: string) => claims.findLast(({ claim, raw }) => claim === name && raw !== null)?.value;
  const known = says("name") ?? says("sub") ?? says("iss");
  return {
    slug: "jwt",
    sure: 99,
    why: say("Three Base64URL parts with dots between them, and the first one is a token header."),
    main: state === "expired" ? say("This token has expired") : known !== undefined ? cut(known, 60) : say("Signed with {algorithm}", { algorithm: jwt.algorithm ?? "?" }),
    rows,
    state: { token: clean, secret: "" },
  };
};

export const keys: Detector = ({ text }) => {
  const marked = /-----BEGIN [A-Z0-9 #]+-----/.test(text);
  const shell = /(?:^|\s)(?:sk-)?(?:ssh-(?:rsa|dss|ed25519)|ecdsa-sha2-nistp\d+)(?:@openssh\.com)?\s+AAAA/.test(text);
  if (!marked && !shell && !/^MI[A-Za-z0-9+/=\s]{60,}$/.test(text)) return null;
  const found = attempt(() => readKeyDocuments(text));
  if (!found) return null;
  const [first] = found;
  const more: Row[] = found.length > 1 ? [{ label: "More in this text", value: String(found.length - 1) }] : [];
  const base = { slug: "certificate" as const, sure: 98, state: { input: text, host: "" } };
  const size = (key: Extract<KeyDocument, { type: "certificate" }>["key"] | null) => (key ? [key.kind, key.curve ?? (/^(?:RSA|DSA)/.test(key.kind) ? key.bits : null)].filter(Boolean).join(" ") : "?");
  switch (first.type) {
    case "certificate":
      return {
        ...base,
        why: marked ? say("It starts with BEGIN CERTIFICATE.") : say("Base64 with the structure of a certificate inside."),
        main: first.commonName ?? first.names[0]?.value ?? first.serial,
        rows: [...(first.issuerName ? [{ label: "Issued by", value: first.issuerName }] : []), { label: "Valid until", value: { time: first.notAfter } }, { label: "Key", value: size(first.key) }, ...more],
      };
    case "request":
      return { ...base, why: say("A request for a certificate."), main: first.commonName ?? first.names[0]?.value ?? "?", rows: [{ label: "Key", value: size(first.key) }, ...more] };
    case "private-key":
      return { ...base, why: say("The lines around it say it is a private key."), main: say("Private key: keep it to yourself"), rows: [{ label: "Key", value: size(first.key) }, { label: "Format", value: first.format }] };
    case "public-key":
      return { ...base, why: say("The lines around it say it is a public key."), main: size(first.key), rows: [{ label: "Format", value: first.format }] };
    case "ssh-key":
      return { ...base, why: say("One line as SSH writes its public keys."), main: size(first.key), rows: [{ label: "Fingerprint", value: first.sha256 }, ...(first.comment ? [{ label: "Comment", value: first.comment }] : []), ...more] };
    case "unreadable":
      return { ...base, sure: 85, why: say("It has the lines of a PEM block."), main: { text: first.error.key, values: first.error.values } };
  }
};

/** Base64 that stands alone: one word, or lines of the same length. */
function base64Body(text: string): string | null {
  const lines = text.split(/\s+/);
  if (lines.length > 1) {
    const [width] = lines.map((line) => line.length);
    if (width < 32 || lines.slice(0, -1).some((line) => line.length !== width) || (lines.at(-1)?.length ?? 0) > width) return null;
  }
  const body = lines.join("");
  return /^[A-Za-z0-9+/]{4,}={0,2}$|^[\w-]{4,}={0,2}$/.test(body) && withoutEnd(body, "=").length % 4 !== 1 ? body : null;
}

const unpackLater = (bytes: Uint8Array) => async (): Promise<Pick<Guess, "main" | "rows">> => {
  const found = await decompress(bytes, "auto", 1024 * 1024);
  return { main: cut(isValidUtf8(found.bytes) ? utf8Decode(found.bytes) : ""), rows: [{ label: "Packed", value: `${bytes.length} B` }, { label: "Unpacked", value: `${found.bytes.length} B` }] };
};

export const base64: Detector = ({ text }) => {
  const media = dataUrlMediaType(text);
  if (media !== null && /^data:[^,]*;base64,/i.test(text)) {
    const bytes = attempt(() => base64Decode(text));
    if (!bytes) return null;
    const inside = sniffFileType(bytes);
    return {
      slug: "base64",
      sure: 97,
      why: say("It starts with data: and says it is Base64."),
      main: isValidUtf8(bytes) && !inside ? cut(utf8Decode(bytes)) : (inside?.label ?? media),
      rows: [{ label: "Type", value: media }, { label: "Bytes", value: String(bytes.length) }],
      state: { mode: "decode", input: text },
    };
  }
  const login = /^(?:authorization\s*:\s*)?basic\s+(\S+)$/i.exec(text)?.[1];
  const body = login ?? base64Body(text);
  if (!body || body.length < 8 || /^\d+$/.test(body)) return null;
  const bytes = attempt(() => base64Decode(body));
  if (!bytes?.length) return null;
  const state = { mode: "decode" as const, input: login ?? text };
  const count: Row = { label: "Bytes", value: String(bytes.length) };
  const wrapper = sniffWrapper(bytes);
  if (wrapper === "gzip" || (wrapper && body.length > 24 && !isValidUtf8(bytes))) {
    const name = gzipHeader(bytes)?.name;
    return {
      slug: "compress",
      sure: 95,
      why: wrapper === "gzip" ? say("Base64, and what is inside starts like a gzip file.") : say("Base64, and what is inside starts like deflate data."),
      main: name ?? say("Something packed"),
      rows: [{ label: "Packed", value: `${bytes.length} B` }],
      state: { mode: "unpack", wrapper: wrapper === "gzip" ? "gzip" : "deflate", input: text },
      later: unpackLater(bytes),
    };
  }
  const file = sniffFileType(bytes);
  if (file && bytes.length > 8) return { slug: "base64", sure: 94, why: say("Base64, and what is inside starts like a file of the type {type}.", { type: file.label }), main: file.label, rows: [{ label: "Type", value: file.mime }, count], state };
  const inside = isValidUtf8(bytes) ? utf8Decode(bytes) : null;
  const clear = inside === null ? 0 : readable(inside);
  if (inside !== null && clear > 0.72) {
    return {
      slug: "base64",
      sure: login ? 96 : body.endsWith("=") || body.length >= 16 ? 92 : 78,
      why: login ? say("The part after Basic is a name and a password in Base64.") : say("Only letters of the Base64 alphabet, and they turn into readable text."),
      main: cut(inside),
      rows: [count],
      state,
    };
  }
  // Nothing readable inside: it may be a key, a signature or simply a long word.
  if (body.length >= 20 && /[A-Z]/.test(body) && /[a-z]/.test(body) && /\d/.test(body)) {
    return { slug: "base64", sure: 46, why: say("It fits the Base64 alphabet, but there is no text inside."), main: sayMany(bytes.length, "{count} byte that is not text", "{count} bytes that are not text"), state };
  }
  return null;
};

export const hexBytes: Detector = ({ text }) => {
  if (!/^(?:0x)?[0-9a-f]{2}(?:[\s,:-]*(?:0x)?[0-9a-f]{2})+$/i.test(text) || text.length > 100_000) return null;
  const apart = /[\s,:-]/.test(text);
  const bytes = fromHex(text);
  if (!bytes || bytes.length < (apart ? 3 : 5) || !/[a-f]/i.test(text)) return null;
  const inside = isValidUtf8(bytes) ? utf8Decode(bytes) : null;
  if (inside === null || readable(inside) < 0.75) return null;
  return {
    slug: "unicode-escape",
    sure: apart || bytes.length >= 8 ? 86 : 64,
    why: say("Pairs of hexadecimal digits, and as bytes they are readable text."),
    main: cut(inside),
    rows: [{ label: "Bytes", value: String(bytes.length) }],
    state: { mode: "decode", decodeAs: "utf-8", input: text },
  };
};

export const percent: Detector = ({ text }) => {
  const count = text.match(/%[0-9a-f]{2}/gi)?.length ?? 0;
  if (!count) return null;
  const { text: plain, invalid } = urlDecode(text);
  if (invalid || plain === text || readable(plain) < 0.6) return null;
  const address = /^[a-z][a-z0-9+.-]*:\/\//i.test(text);
  return {
    slug: "url-encode",
    sure: address ? 62 : /\s/.test(text) ? 58 : 91,
    why: say("Percent signs with two hexadecimal digits after them, as in addresses."),
    main: cut(plain),
    state: { mode: "decode", input: text },
  };
};

export const entities: Detector = ({ text }) => {
  const { text: plain, decoded, unknown } = decodeEntities(text);
  if (!decoded || unknown.length > decoded) return null;
  return { slug: "html-entities", sure: 90, why: say("Names or numbers between & and ;, as HTML writes special characters."), main: cut(plain), state: { mode: "decode", input: text } };
};

export const escapes: Detector = ({ text }) => {
  const found: Guess[] = [];
  if (/\\u\{?[0-9a-f]{2,}|\\U[0-9a-f]{8}|\\x[0-9a-f]{2}|\bU\+[0-9a-f]{4,6}\b/i.test(text)) {
    const { text: plain, decoded } = unicodeDecode(text);
    if (decoded && plain !== text) found.push({ slug: "unicode-escape", sure: 90, why: say("Characters written with their numbers, as in \\u00e9 or U+2713."), main: cut(plain), state: { mode: "decode", decodeAs: "escapes", input: text } });
  }
  if (/\\[nrt"\\]/.test(text) && !/^[A-Za-z]:\\/.test(text)) {
    const target: EscapeTarget = text.startsWith("'") ? "js-single" : text.startsWith("`") ? "js-template" : "json";
    const plain = attempt(() => unescapeString(text, target));
    if (plain !== null && plain !== text) found.push({ slug: "string-escape", sure: /^(["'`])[\s\S]*\1$/.test(text) ? 88 : 66, why: say("Backslashes as in the text of a program, such as \\n for a new line."), main: cut(plain), state: { mode: "unescape", target, input: text } });
  }
  return found;
};
