import { say } from "../../bytekit/say";
import { urlDecode, urlEncode } from "../../bytekit/url";
import type { States } from "../states";
import { only, warn } from "./result";

export const run = ({ mode, variant, plus, input }: States["url-encode"]) => {
  if (mode === "encode") return only(urlEncode(input, variant));
  const { text, invalid } = urlDecode(input, { plusAsSpace: plus });
  return only(text, invalid ? [warn(say("{count} percent signs were left as they are, because no two hexadecimal digits or no valid character follow them.", { count: invalid }))] : []);
};
