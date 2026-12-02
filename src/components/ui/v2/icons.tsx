// The approved interface uses lucide icons only (no emoji, no second icon set). Every icon is decorative: its words sit beside it.
import {
  Backpack,
  BookOpen,
  Check,
  CircleAlert,
  Clock,
  Coins,
  Compass,
  Heart,
  Info,
  MapPin,
  Star,
  TriangleAlert,
} from "lucide-react";
import type { LucideProps } from "lucide-react";

const ICONS = {
  clock: Clock,
  pin: MapPin,
  coin: Coins,
  bag: Backpack,
  check: Check,
  info: Info,
  warn: TriangleAlert,
  alert: CircleAlert,
  compass: Compass,
  book: BookOpen,
  heart: Heart,
  star: Star,
} as const;
export type V2IconName = keyof typeof ICONS;

export function V2Icon({ name, ...rest }: { name: V2IconName } & Omit<LucideProps, "ref">) {
  const I = ICONS[name];
  return <I className="p2-icon" aria-hidden="true" focusable="false" strokeWidth={1.8} {...rest} />;
}
