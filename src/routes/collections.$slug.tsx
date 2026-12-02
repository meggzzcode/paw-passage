import { createFileRoute, notFound } from "@tanstack/react-router";
import { Container } from "@/components/shell/Container";
import { CuratedDetail } from "@/components/passport/CollectionsCurated";
import { CollectionPageV2 } from "@/components/v2/PublicBrowseV2";
import { COLLECTIONS } from "@/components/site/v2/home-content";
import { uiV2 } from "@/design/ui-flag";
import { collections } from "@/passport/content";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/collections/$slug")({
  // With the approved interface on, the seven collections are the ones in the new library; otherwise the current set.
  loader: ({ params }) => {
    if (uiV2("previews")) {
      const n = COLLECTIONS.find((x) => x.slug === params.slug);
      if (!n) throw notFound();
      return { slug: n.slug, title: n.title, description: n.line, v2: true as const };
    }
    const c = collections.find((x) => x.slug === params.slug);
    if (!c) throw notFound();
    return { ...c, v2: false as const };
  },
  head: ({ loaderData }) =>
    loaderData
      ? pageHead({
          title: `${loaderData.title}: dog adventures`,
          description: loaderData.description,
          path: `/collections/${loaderData.slug}`,
        })
      : {},
  component: CollectionPage,
});

function CollectionPage() {
  const c = Route.useLoaderData();
  if (c.v2) return <CollectionPageV2 slug={c.slug} />;
  return (
    <Container>
      <div className="pa-page co-page ed-scope">
        <CuratedDetail c={c} />
      </div>
    </Container>
  );
}
