// One place that maps a stable icon key to a lucide-react icon. Replaces standard OS emoji in functional UI (quiz tiles,
// chips, Discover context tiles). Decorative by default (aria-hidden): the readable label next to it names the control.
import {
  Armchair,
  Baby,
  Bone,
  Cookie,
  Car,
  Clock,
  Compass,
  Dices,
  Dog,
  Droplets,
  Footprints,
  Gift,
  HeartHandshake,
  House,
  Hourglass,
  Map as MapIcon,
  Route,
  Palette,
  PawPrint,
  Puzzle,
  Shell,
  Sofa,
  Sparkles,
  Snail,
  Soup,
  Timer,
  TreePine,
  Users,
  Volume2,
  Zap,
  CircleQuestionMark,
  Ban,
  Sprout,
  Luggage,
  ScanSearch,
  CircleSlash,
  Coins,
  VolumeOff,
  Ticket,
  type LucideIcon,
} from "lucide-react";

export const APP_ICONS: Record<string, LucideIcon> = {
  home: House,
  outdoors: TreePine,
  hike: Route,
  trip: Luggage,
  map: MapIcon,
  timer: Timer,
  free: Ticket,
  treat: Cookie,
  cookie: Cookie,
  puzzle: Puzzle,
  quiet: VolumeOff,
  play: Bone,
  puppy: Dog,
  adult: Dog,
  senior: HeartHandshake,
  gentle: Sprout,
  walk: Footprints,
  lively: Zap,
  varies: Dices,
  sniff: ScanSearch,
  explore: Compass,
  creative: Palette,
  relax: Sofa,
  paw: PawPrint,
  surprise: Gift,
  food: Soup,
  kids: Baby,
  water: Droplets,
  noise: Volume2,
  crowds: Users,
  stop: Ban,
  sparkle: Sparkles,
  unsure: CircleQuestionMark,
  private: CircleSlash,
  sit: Armchair,
  slow: Snail,
  car: Car,
  medium: Hourglass,
  long: Clock,
  coin: Coins,
  flex: Shell,
};

export function AppIcon({
  name,
  size = 24,
  className,
  title,
}: {
  name: string;
  size?: number;
  className?: string;
  /** Only when the icon carries meaning on its own; otherwise it stays aria-hidden next to a label. */
  title?: string;
}) {
  const Icon = APP_ICONS[name] ?? PawPrint;
  return (
    <Icon
      size={size}
      strokeWidth={1.75}
      className={className}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      role={title ? "img" : undefined}
      focusable="false"
    />
  );
}
