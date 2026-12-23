import { say } from "../../bytekit/say";
import { decodeHexDump, unicodeDecode, unicodeEncode } from "../../bytekit/unicode";
import type { States } from "../states";
import { StepError } from "../steps";
import { only } from "./result";

export const run = ({ mode, format, decodeAs, keepAscii, lowercase, input }: States["unicode-escape"]) => {
  if (mode === "encode") return only(unicodeEncode(input, format, { keepAscii, lowercase }));
  if (decodeAs === "escapes") {
    const { text, decoded } = unicodeDecode(input);
    return only(text, decoded || !input ? [] : [{ level: "info", says: say("There are no escapes in this text, so it stays as it is.") }]);
  }
  const text = decodeHexDump(input, decodeAs);
  if (text === null) throw new StepError(decodeAs === "utf-8" ? "Bytes in hexadecimal are pairs of the digits 0 to 9 and a to f, such as 48 69." : "Code units in hexadecimal have up to four digits each, with spaces between them, such as 0048 0069.");
  return only(text);
};
