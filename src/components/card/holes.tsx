import { useId } from "react";
import { holePath, PITCH, punch, ROWS, STEP } from "@/lib/punch";

/**
 * The holes that spell a text, one column for each letter. With `digits` the card also carries
 * the small numbers that were printed on real ones, so that people could find the rows.
 */
export function Holes({ text, columns, digits, className }: { text: string; columns?: number; digits?: boolean; className?: string }) {
  const id = useId();
  const punched = punch(text, columns);
  const width = (columns ?? Math.max(1, punched.length)) * PITCH;
  const height = ROWS.length * STEP;
  return (
    <svg className={className} viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true" focusable="false">
      {digits ? (
        <>
          <defs>
            <pattern id={id} width={PITCH} height={height} patternUnits="userSpaceOnUse">
              {ROWS.slice(2).map((row, index) => (
                <text key={row} x={PITCH / 2} y={(index + 2) * STEP + 11.6} textAnchor="middle" fontSize="8.5" fill="var(--ink)" opacity="0.42" fontFamily="var(--print)">
                  {row}
                </text>
              ))}
            </pattern>
          </defs>
          <rect width={width} height={height} fill={`url(#${id})`} />
        </>
      ) : null}
      <path d={holePath(punched)} fill="var(--hole)" />
    </svg>
  );
}
