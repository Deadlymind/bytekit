import { base64Decode, base64Encode, fromHex, looksLikeText, sniffFileType, toHex, utf8Decode, utf8Encode } from "../../bytekit/bytes";
import { type Say, say } from "../../bytekit/say";
import { type Note, type Result, StepError } from "../steps";
// What the steps have in common.

export const only = (text: string, notes: Note[] = []): Result => ({ text, notes });
export const warn = (says: Say): Note => ({ level: "warn", says });

/** Bytes that came out of a decoder. Data that is not text has no text, only its bytes. */
export function fromBytes(bytes: Uint8Array, notes: Note[] = []): Result {
  const file = sniffFileType(bytes);
  if (bytes.length === 0 || (!(file?.image && file.extension !== "svg") && looksLikeText(bytes))) return { text: utf8Decode(bytes), notes, bytes };
  return { text: "", notes: [...notes, { level: "info", says: file ? say("Inside is a file: {type}.", { type: file.label }) : say("What is inside is not text.") }], bytes };
}

/** Reads bytes that were written as Base64 or as hexadecimal digits. */
export function bytesOf(text: string): Uint8Array {
  const plain = text.replace(/\s+/g, "");
  const hex = /^(?:[0-9a-f]{2})+$/i.test(plain) && /^(?:1f8b|78(?:01|5e|9c|da))/i.test(plain) ? fromHex(plain) : null;
  return hex ?? base64Decode(text);
}

export function keyBytes(text: string, encoding: "text" | "hex" | "base64"): Uint8Array {
  if (encoding === "text") return utf8Encode(text);
  const bytes = encoding === "hex" ? fromHex(text) : base64Decode(text);
  if (!bytes) throw new StepError("The key is not hexadecimal: it needs pairs of the digits 0 to 9 and a to f.");
  return bytes;
}
export function writeHash(bytes: Uint8Array, format: "hex" | "HEX" | "base64"): string {
  return format === "base64" ? base64Encode(bytes) : toHex(bytes, format === "HEX");
}
