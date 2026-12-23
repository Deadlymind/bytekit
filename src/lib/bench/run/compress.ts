import { base64Encode, toHex, utf8Encode } from "../../bytekit/bytes";
import { compress, decompress } from "../../bytekit/compress";
import { say } from "../../bytekit/say";
import type { States } from "../states";
import type { Note } from "../steps";
import { bytesOf, fromBytes, only, warn } from "./result";

export const run = async ({ mode, wrapper, show, input }: States["compress"]) => {
  if (!input) return only("");
  if (mode === "unpack") {
    const found = await decompress(bytesOf(input));
    const notes: Note[] = [];
    if (found.damaged) notes.push(warn(say("The data breaks off. This is what could be read before that.")));
    if (found.cut) notes.push(warn(say("The result is larger than 64 MB. This is only its beginning.")));
    return fromBytes(found.bytes, notes);
  }
  const packed = await compress(utf8Encode(input), wrapper);
  return { text: show === "hex" ? toHex(packed) : base64Encode(packed), notes: [], bytes: packed };
};
