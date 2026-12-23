import { formatInBase, parseInBase } from "../../bytekit/bases";
import type { States } from "../states";
import { only } from "./result";

export const run = ({ base, text, custom, uppercase }: States["number-base"]) => {
  if (!text.trim()) return only("");
  const from = base === "custom" ? custom : Number(base);
  return only(formatInBase(parseInBase(text, from), from === 10 ? 16 : 10, { uppercase }));
};
