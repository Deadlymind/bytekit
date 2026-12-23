import { convertLineEndings, stripBom, stripHidden, trimTrailingWhitespace } from "../../bytekit/inspect";
import type { States } from "../states";
import { only } from "./result";

export const run = ({ text, eol, hidden, trim, bom, final }: States["text-inspector"]) => {
  let next = text;
  if (bom) next = stripBom(next);
  if (hidden) next = stripHidden(next);
  if (trim) next = trimTrailingWhitespace(next);
  if (final && next && !/[\r\n]$/.test(next)) next += /\r\n/.test(next) ? "\r\n" : /\r/.test(next) ? "\r" : "\n";
  if (eol !== "keep") next = convertLineEndings(next, eol);
  return only(next);
};
