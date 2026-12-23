import { escapeString, unescapeString } from "../../bytekit/escape";
import { say } from "../../bytekit/say";
import type { States } from "../states";
import { only, warn } from "./result";

export const run = ({ mode, target, wrap, input }: States["string-escape"]) => {
  if (!input) return only("");
  if (mode === "unescape") return only(unescapeString(input, target));
  const sql = target === "sql" || target === "sql-mysql";
  return only(escapeString(input, target, wrap), sql ? [warn(say("Placeholders of your database library are safer than any escaping by hand."))] : []);
};
