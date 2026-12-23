import { sayMany } from "../../bytekit/say";
import { urlDecode, urlEncode } from "../../bytekit/url";
import type { States } from "../states";
import { only, warn } from "./result";

export const run = ({ mode, variant, plus, input }: States["url-encode"]) => {
  if (mode === "encode") return only(urlEncode(input, variant));
  const { text, invalid } = urlDecode(input, { plusAsSpace: plus });
  return only(text, invalid ? [warn(sayMany(invalid, "{count} percent sign was left as it is, because no two hexadecimal digits or no valid character follow it.", "{count} percent signs were left as they are, because no two hexadecimal digits or no valid character follow them."))] : []);
};
