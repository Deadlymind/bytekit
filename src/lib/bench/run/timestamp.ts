import { parseTime } from "../../bytekit/time";
import type { States } from "../states";
import { only } from "./result";

export const run = ({ input, unit, assumeUtc }: States["timestamp"]) => {
  if (!input.trim()) return only("");
  return only(new Date(parseTime(input, unit, assumeUtc).ms).toISOString());
};
