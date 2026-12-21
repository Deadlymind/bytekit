import Link from "next/link";
import { cn } from "@/lib/utils";

/** One byte as eight cells. The lit bits spell 0100 0010, which is the letter "B" in ASCII. */
const BITS = [0, 1, 0, 0, 0, 0, 1, 0];

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <rect width="32" height="32" rx="7" className="fill-brand" />
      {BITS.map((bit, i) => (
        <rect
          key={i}
          x={5 + (i % 4) * 6.2}
          y={i < 4 ? 9 : 17}
          width="4.5"
          height="6"
          rx="1.2"
          className="fill-brand-foreground"
          opacity={bit ? 1 : 0.3}
        />
      ))}
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link translate="no" href="/" className={cn("flex items-center gap-2 font-heading text-[17px] font-semibold tracking-tight", className)}>
      <LogoMark />
      <span>
        Byte<span className="text-brand">Kit</span>
      </span>
    </Link>
  );
}
