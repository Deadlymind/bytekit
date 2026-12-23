import { formatJson } from "../../bytekit/json";
import type { States } from "../states";
import { only } from "./result";

export const run = ({ input, indent, sort }: States["json"]) => only(input.trim() ? formatJson(input, { indent, sort }) : "");
