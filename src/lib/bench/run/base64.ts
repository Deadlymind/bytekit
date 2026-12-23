import { base64Decode, base64Encode, utf8Encode } from "../../bytekit/bytes";
import type { States } from "../states";
import { fromBytes, only } from "./result";

export const run = ({ mode, input, urlSafe, padding, wrap, dataUrl }: States["base64"]) => {
  if (mode === "decode") return input.trim() ? fromBytes(base64Decode(input)) : only("");
  const bytes = utf8Encode(input);
  if (!input) return only("");
  return dataUrl ? only(`data:text/plain;charset=utf-8;base64,${base64Encode(bytes)}`) : only(base64Encode(bytes, { urlSafe, padding, wrap: Number(wrap) }));
};
