import { createFileRoute } from "@tanstack/react-router";
import { Container } from "@/components/shell/Container";
import { AppLink } from "@/components/shell/AppLink";
import { CuratedCollections } from "@/components/passport/CollectionsCurated";
import { MyCollections } from "@/components/passport/CollectionsMine";
import { FavoriteCollections } from "@/components/passport/CollectionsFavorites";
import { useAccessLibrary } from "@/components/passport/collections-shared";
import { worldBySlug } from "@/passport/worlds";
import { pageHead } from "@/lib/seo";
import { uiV2 } from "@/design/ui-flag";
import { CollectionsIndexV2 } from "@/components/v2/PublicBrowseV2";

export type CollectionsTab = "curated" | "mine" | "favorites";
// Organised around what a visitor wants to do: explore our collections, revisit what they saved, or keep their own lists
// (full Passport only). Each tab carries a one-line purpose.
const TABS: { tab: CollectionsTab; label: string; hint: string; paid?: boolean }[] = [
  {
    tab: "curated",
    label: "Explore collections",
    hint: "",
  },
  { tab: "favorites", label: "Saved adventures", hint: "Adventures you saved for later." },
  {
    tab: "mine",
    label: "My lists",
    hint: "Make your own lists of adventures you'd love to try together.",
    paid: true,
  },
];

export const Route = createFileRoute("/collections/")({
  // The default tab (curated) is left OUT of the search so /collections is not normalised into a 307 redirect to
  // /collections?tab=curated (the indexable page must answer 200 at its canonical URL).
  validateSearch: (s: Record<string, unknown>): { tab?: CollectionsTab; world?: string } => ({
    ...(s["tab"] === "mine" || s["tab"] === "favorites" ? { tab: s["tab"] as CollectionsTab } : {}),
    ...(worldBySlug(typeof s["world"] === "string" ? s["world"] : undefined)
      ? { world: s["world"] as string }
      : {}),
  }),
  // ?tab=mine and ?tab=favorites show the visitor's own lists (stored on their device): noindex, canonical stays /collections.
  head: ({ match }) =>
    pageHead({
      title: "Dog Adventure Collections | Paws & Passage",
      description:
        "Adventures for every kind of day: cozy days at home, doggy dates, playful moments and outdoor discoveries. Self-paced, no deadlines.",
      path: "/collections",
      noindex:
        match.search.tab === "mine" || match.search.tab === "favorites" || !!match.search.world,
    }),
  component: CollectionsPage,
});

function CollectionsPage() {
  const { tab: tabParam, world } = Route.useSearch();
  // The approved interface takes over the seven-collection landing only; the saved and own-list tabs keep their current screens.
  const tab: CollectionsTab = tabParam ?? "curated";
  const { unlocked } = useAccessLibrary();
  const inWorld = tab === "curated" && !!world;
  if (uiV2("previews") && !tabParam && !world) return <CollectionsIndexV2 />;
  return (
    <Container>
      <div className="pa-page co-page ed-scope">
        {!inWorld && (
          <>
            <h1 className="ed-h1">An adventure for every kind of day</h1>
            <p className="ed-lede co-lede">Find inspiration for every kind of day.</p>
            <nav aria-label="Collections sections" className="co-tabs">
              {TABS.filter((t) => !t.paid || unlocked || tab === t.tab).map((t) => (
                <AppLink
                  key={t.tab}
                  to="/collections"
                  search={{ tab: t.tab } as never}
                  className="pa-chip co-tab"
                  aria-current={tab === t.tab ? "page" : undefined}
                >
                  {t.label}
                </AppLink>
              ))}
            </nav>
            {TABS.find((t) => t.tab === tab)?.hint && (
              <p className="ed-meta co-tab-hint">{TABS.find((t) => t.tab === tab)?.hint}</p>
            )}
          </>
        )}
        {tab === "mine" ? (
          <MyCollections />
        ) : tab === "favorites" ? (
          <FavoriteCollections />
        ) : (
          <CuratedCollections world={world} />
        )}
      </div>
    </Container>
  );
}
