import { Fragment, type ReactNode } from "react";
import { pieces } from "@/lib/bytekit/display";

/** A long value that goes on in the next line at a good place. Whoever selects it gets no sign more than there is. */
export function loose(text: string): ReactNode {
  const parts = pieces(text);
  if (parts.length === 1) return text;
  return parts.map((part, index) => (
    <Fragment key={`${index}${part}`}>
      {index ? <wbr /> : null}
      {part}
    </Fragment>
  ));
}
