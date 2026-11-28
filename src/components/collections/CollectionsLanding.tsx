// The Collections directory. Editorial hierarchy and nothing more: a short intro, one featured collection (this season's
// pick takes its place when it is in season), six worlds, four practical shortcuts and ONE action that opens the compact
// list of every collection. No second list of "relevant" collections, no inline list of all of them.
// Worlds are presentation only: the 25 collections, their ids and their addresses are unchanged.
import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { collections, type Collection } from "@/passport/content";
import { AppLink } from "@/components/shell/AppLink";
import {
  FEATURED_SLUG,
  SHORTCUT_COLLECTIONS,
  WORLDS,
  featuredPick,
  worldOf,
  type World,
} from "@/passport/worlds";
import { CollectionRow, CountLine, Thumb } from "./parts";
import { adventureWord, totalCollections, useCollectionStats, type CollectionStats } from "./stats";

const bySlug = (slug: string): Collection | undefined => collections.find((c) => c.slug === slug);

function WorldTile({ w, i, stats }: { w: World; i: number; stats: CollectionStats }) {
  const present = w.slugs.map(bySlug).filter((c): c is Collection => !!c);
  const distinct = stats.distinctIn(w.slugs);
  return (
    <li className={`co-world co-world-${i + 1} co-acc-${w.accent}`}>
      <AppLink to="/collections" search={{ world: w.slug } as never} className="co-world-link">
        <span className="co-world-img" aria-hidden="true">
          <img
            src={w.image}
            alt=""
            loading="lazy"
            decoding="async"
            style={{ objectPosition: w.imagePosition }}
          />
        </span>
        <span className="co-world-body">
          <span className="co-world-title">{w.title}</span>
          <span className="co-world-blurb">{w.blurb}</span>
          <span className="co-world-meta">
            {present.length} {present.length === 1 ? "collection" : "collections"}
            {distinct ? ` · ${adventureWord(distinct)}` : ""}
          </span>
        </span>
      </AppLink>
    </li>
  );
}

export function CollectionsLanding() {
  const stats = useCollectionStats();
  const dogName = stats.save.profile.data.name;
  const pick = featuredPick(new Date().getMonth());
  // The feature must be a collection with something to open: an empty one (no adventures, or none that suit this dog)
  // gives way to the next candidate, and with no candidate left the feature is not shown at all. An unknown count
  // (still loading) is not treated as empty.
  const usable = (c: Collection | undefined): c is Collection => {
    if (!c) return false;
    const n = stats.countOf(c.slug);
    const s = stats.suitedOf(c.slug);
    return n !== 0 && (!s || s.total > 0);
  };
  const candidates = [pick.slug, FEATURED_SLUG, ...WORLDS.flatMap((w) => w.slugs)];
  const featuredSlug = candidates.find((slug) => usable(bySlug(slug)));
  const featured = featuredSlug ? bySlug(featuredSlug) : undefined;
  const lead = featuredSlug === pick.slug ? pick.lead : "Worth a look";
  const unplaced = collections.filter((c) => !worldOf(c.slug));
  const total = totalCollections();
  const [showAll, setShowAll] = useState(false);

  return (
    <div className="co-landing">
      {featured && (
        <section aria-labelledby="co-feat-h" className="co-featured">
          <Thumb world={worldOf(featured.slug)} accent={featured.accent} size="lg" />
          <div className="co-featured-body">
            <p className="ed-overline" id="co-feat-h">
              {lead}
            </p>
            <h2 className="co-featured-title">
              <AppLink to={`/collections/${featured.slug}`}>{featured.title}</AppLink>
            </h2>
            <p className="co-featured-tag">{featured.tagline}</p>
            <p className="ed-meta">
              <CountLine c={featured} stats={stats} dogName={dogName} />
            </p>
            <AppLink to={`/collections/${featured.slug}`} className="ed-btn ed-btn-primary">
              Explore {featured.title}
            </AppLink>
          </div>
        </section>
      )}

      <section aria-labelledby="co-worlds-h" className="co-block">
        <h2 id="co-worlds-h" className="ed-h2">
          Ways to wander
        </h2>
        <ul className="co-worlds">
          {WORLDS.map((w, i) => (
            <WorldTile key={w.id} w={w} i={i} stats={stats} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="co-quick-h" className="co-block">
        <h2 id="co-quick-h" className="ed-h2">
          Quick ways in
        </h2>
        <ul className="co-shortcuts">
          {SHORTCUT_COLLECTIONS.filter((s) => bySlug(s.slug)).map((s) => (
            <li key={s.slug}>
              <AppLink to={`/collections/${s.slug}`} className="pa-chip co-chip-link">
                {s.label}
              </AppLink>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="All collections" className="co-block co-browse">
        <button
          type="button"
          className="ed-btn ed-btn-secondary"
          aria-expanded={showAll}
          aria-controls="all-collections"
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll ? `Hide the ${total} collections` : `Browse all ${total} collections`}
          {showAll ? (
            <ChevronUp size={18} aria-hidden="true" />
          ) : (
            <ChevronDown size={18} aria-hidden="true" />
          )}
        </button>
        {showAll && (
          <div id="all-collections">
            {WORLDS.map((w) => {
              const list = w.slugs.map(bySlug).filter((c): c is Collection => !!c);
              if (list.length === 0) return null;
              return (
                <div key={w.id} className="co-allgroup">
                  <h3 className="co-allgroup-h">
                    <AppLink to="/collections" search={{ world: w.slug } as never}>
                      {w.title}
                    </AppLink>
                  </h3>
                  <ul className="co-clist">
                    {list.map((c) => (
                      <CollectionRow key={c.slug} c={c} stats={stats} dogName={dogName} />
                    ))}
                  </ul>
                </div>
              );
            })}
            {unplaced.length > 0 && (
              <div className="co-allgroup">
                <h3 className="co-allgroup-h">More collections</h3>
                <ul className="co-clist">
                  {unplaced.map((c) => (
                    <CollectionRow key={c.slug} c={c} stats={stats} dogName={dogName} />
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
