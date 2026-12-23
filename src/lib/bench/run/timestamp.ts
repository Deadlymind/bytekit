import { isoOf, parseTime } from "../../bytekit/time";
import type { States } from "../states";
import { only } from "./result";

export const run = ({ input, unit, assumeUtc }: States["timestamp"]) => {
  if (!input.trim()) return only("");
  return only(isoOf(parseTime(input, unit, assumeUtc)));
};
