import { decodeEntities, encodeEntities } from "../../bytekit/entities";
import { say } from "../../bytekit/say";
import type { States } from "../states";
import { only, warn } from "./result";

/** Only the browser's own parser knows all 2,231 names of HTML. In the text of a page it would read &notthis; as ¬this; */
function resolveInBrowser(name: string): string | null {
  if (typeof DOMParser === "undefined") return null;
  const text = new DOMParser().parseFromString(`<i title="&${name};">`, "text/html").querySelector("i")?.title ?? "";
  return text && text !== `&${name};` ? text : null;
}

export const run = ({ mode, scope, named, hex, input }: States["html-entities"]) => {
  if (mode === "encode") return only(encodeEntities(input, { scope, named, hex }));
  const { text, unknown } = decodeEntities(input, resolveInBrowser);
  return only(text, unknown.length ? [warn(say("Not known to HTML and left as they are: {names}", { names: unknown.slice(0, 8).join(" ") + (unknown.length > 8 ? " …" : "") }))] : []);
};
