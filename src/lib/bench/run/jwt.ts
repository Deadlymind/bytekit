import { decodeJwt } from "../../bytekit/jwt";
import type { States } from "../states";
import { only } from "./result";

export const run = ({ token }: States["jwt"]) => {
  if (!token.trim()) return only("");
  const { payload, payloadJson, payloadText } = decodeJwt(token);
  return only(payload ? payloadJson : (payloadText ?? ""));
};
