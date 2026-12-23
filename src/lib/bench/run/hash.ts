import { utf8Encode } from "../../bytekit/bytes";
import { hashBytes, hmacBytes } from "../../bytekit/hash";
import type { States } from "../states";
import { keyBytes, only, writeHash } from "./result";

export const run = ({ input, algorithm, format, hmac, key, keyEncoding }: States["hash"]) => {
  const bytes = utf8Encode(input);
  return only(writeHash(hmac ? hmacBytes(algorithm, keyBytes(key, keyEncoding), bytes) : hashBytes(algorithm, bytes), format));
};
