import { isoOf, parseTime } from "../../bytekit/time";
import type { States } from "../states";
import { only } from "./result";

export const run = ({ input, unit, assumeUtc }: States["timestamp"]) => {
  if (!input.trim()) return only("");
  const found = parseTime(input, unit, assumeUtc);
  return only(isoOf(found), found.note?.level === "warn" ? [found.note] : []);
};
