import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AdventureDetailV2 } from "@/components/v2/AdventureDetailV2";
import { pageHead } from "@/lib/seo";

// One adventure for a signed-in customer: the complete resolved version. The route carries only an id (and the chosen version id);
// the steps come from the entitled endpoint after the account is confirmed, never from this page's HTML.
export const Route = createFileRoute("/adventures/$id")({
  validateSearch: (s: Record<string, unknown>): { v?: string } => ({
    ...(typeof s["v"] === "string" && /^lib-[a-z0-9-]{1,140}$/.test(s["v"]) ? { v: s["v"] } : {}),
  }),
  head: () =>
    pageHead({
      title: "Your adventure",
      description: "Your adventure, ready to enjoy together.",
      path: "/adventures",
      noindex: true,
    }),
  component: AdventureRoute,
});

function AdventureRoute() {
  const { id } = Route.useParams();
  const { v } = Route.useSearch();
  const navigate = useNavigate({ from: "/adventures/$id" });
  return (
    <AdventureDetailV2
      id={id}
      version={v}
      onVersion={(next) => void navigate({ search: { v: next } as never, replace: true })}
    />
  );
}
