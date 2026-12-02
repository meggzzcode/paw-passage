import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { PreviewsPage } from "@/components/passport/PreviewsPage";
import { PreviewsV2 } from "@/components/v2/PublicBrowseV2";
import { uiV2 } from "@/design/ui-flag";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/previews")({
  validateSearch: (s: Record<string, unknown>): { id?: string; collection?: string } => ({
    ...(typeof s["id"] === "string" && /^lib-[a-z0-9-]{1,100}$/.test(s["id"])
      ? { id: s["id"] }
      : {}),
    ...(typeof s["collection"] === "string" && /^[a-z0-9-]{1,60}$/.test(s["collection"])
      ? { collection: s["collection"] }
      : {}),
  }),
  head: () =>
    pageHead({
      title: "Adventure previews for your dog",
      description:
        "A selection of previews from the full Adventure Passport. Browse and save them for later, no account needed.",
      path: "/previews",
      // Reachable by URL and linked from the product, but not a search landing page (client-rendered cards). Not in the sitemap.
      noindex: true,
    }),
  component: PreviewsRoute,
});

function PreviewsRoute() {
  return uiV2("previews") ? <PreviewsV2Route /> : <PreviewsPage />;
}

function PreviewsV2Route() {
  const { id, collection } = Route.useSearch();
  const navigate = useNavigate({ from: "/previews" });
  return (
    <PreviewsV2
      id={id}
      collection={collection}
      onCollection={(c) =>
        void navigate({ search: (c ? { collection: c } : {}) as never, replace: true })
      }
    />
  );
}
