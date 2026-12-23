import { queryToJson } from "../../bytekit/query-json";
import { parseUrl } from "../../bytekit/url";
import type { States } from "../states";
import { only } from "./result";

export const run = ({ input }: States["url-parser"]) => {
  if (!input.trim()) return only("");
  return only(queryToJson(parseUrl(input).query, { nested: true }).json);
};
