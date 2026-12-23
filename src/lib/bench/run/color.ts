import { parseColor, summarizeColor } from "../../bytekit/color";
import type { States } from "../states";
import { only } from "./result";

export const run = ({ text }: States["color"]) => only(text.trim() ? summarizeColor(parseColor(text).rgb).hex : "");
