import { emptyParts, jsonToQuery, queryToJson } from "../../bytekit/query-json";
import { say } from "../../bytekit/say";
import type { States } from "../states";
import { only, warn } from "./result";

export const run = ({ mode, nested, dots, coerce, style, encode, input }: States["query-to-json"]) => {
  if (!input.trim()) return only("");
  if (mode === "to-json") {
    const { json, count } = queryToJson(input, { nested, dots, coerce });
    return only(json, count ? [] : [{ level: "info", says: say("This address has nothing after a question mark.") }]);
  }
  const text = jsonToQuery(input, style, encode);
  const lost = emptyParts(JSON.parse(input));
  return only(text, lost.length ? [warn(say("Empty lists and objects cannot be written in a query and are left out: {names}", { names: lost.slice(0, 6).join(", ") }))] : []);
};
