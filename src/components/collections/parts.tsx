// Small shared pieces for the Collections screens.
import { ChevronRight } from "lucide-react";
import { AppLink } from "@/components/shell/AppLink";
import type { Collection } from "@/passport/content";
import type { World } from "@/passport/worlds";
import { worldOf } from "@/passport/worlds";
import { adventureWord, type CollectionStats } from "./stats";

/** A decorative photo (the title next to it carries the meaning). Falls back to a flat accent tile. */
export function Thumb({
  world,
  accent,
  size = "sm",
}: {
  world: World | undefined;
  accent: Collection["accent"];
  size?: "sm" | "lg";
}) {
  return (
    <span className={`co-thumb co-thumb-${size} co-acc-${accent}`} aria-hidden="true">
      {world?.image ? (
        <img
          src={world.image}
          alt=""
          loading="lazy"
          decoding="async"
          style={{ objectPosition: world.imagePosition }}
        />
      ) : null}
    </span>
  );
}

/** "12 adventures", plus "5 suit Juno" for entitled visitors. Prints nothing while a count is unknown. */
export function CountLine({
  c,
  stats,
  dogName,
}: {
  c: Collection;
  stats: CollectionStats;
  dogName: string | undefined;
}) {
  const n = stats.shownCountOf(c.slug);
  const s = stats.suitedOf(c.slug);
  if (n === null || n === 0) return null;
  return (
    <span className="co-count">
      {adventureWord(n)}
      {s && s.total > 0 && s.total !== n ? ` · ${s.total} suit ${dogName || "your dog"}` : ""}
    </span>
  );
}

/** One compact collection row: small thumbnail, title, tagline, count. */
export function CollectionRow({
  c,
  stats,
  dogName,
  thumb = true,
  level = 4,
}: {
  c: Collection;
  stats: CollectionStats;
  dogName: string | undefined;
  /** False where every row would repeat the same picture (a world page already shows it in its header). */
  thumb?: boolean;
  /** Heading level of the row title, so it nests under whatever heading introduces the list. */
  level?: 3 | 4;
}) {
  const Title = `h${level}` as "h3" | "h4";
  return (
    <li className="co-crow">
      {thumb ? <Thumb world={worldOf(c.slug)} accent={c.accent} /> : null}
      <div className="co-crow-main">
        <Title className="co-crow-title">
          <AppLink to={`/collections/${c.slug}`}>{c.title}</AppLink>
        </Title>
        <p className="pa-fine">
          {c.tagline} <CountLine c={c} stats={stats} dogName={dogName} />
        </p>
      </div>
      <ChevronRight size={20} className="co-crow-go" aria-hidden="true" />
    </li>
  );
}
