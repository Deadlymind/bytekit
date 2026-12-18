import {
  Binary,
  Braces,
  CalendarClock,
  Clock,
  Code,
  Dices,
  FileType,
  Fingerprint,
  HardDrive,
  Hash,
  Hourglass,
  KeyRound,
  Languages,
  Link2,
  Lock,
  Palette,
  ScanText,
  Server,
  Split,
  TextQuote,
  type LucideIcon,
} from "lucide-react";
import type { ToolIconName } from "@/lib/tools";

const ICONS: Record<ToolIconName, LucideIcon> = {
  binary: Binary,
  link: Link2,
  split: Split,
  code: Code,
  languages: Languages,
  fingerprint: Fingerprint,
  key: KeyRound,
  dice: Dices,
  clock: Clock,
  hash: Hash,
  palette: Palette,
  drive: HardDrive,
  hourglass: Hourglass,
  lock: Lock,
  server: Server,
  file: FileType,
  calendar: CalendarClock,
  quote: TextQuote,
  scan: ScanText,
  braces: Braces,
};

export function ToolIcon({ name, className }: { name: ToolIconName; className?: string }) {
  const Icon = ICONS[name];
  return <Icon className={className} aria-hidden="true" />;
}
