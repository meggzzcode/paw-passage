import { createFileRoute } from "@tanstack/react-router";
import { MemoriesV2 } from "@/components/v2/MemoriesV2";
import { pageHead } from "@/lib/seo";

// The approved destination for written memories and photo keepsakes (design specification 8). New route: with the approved interface
// off, nothing links here, and the page still answers (it only ever shows the signed-in customer's own memories).
export const Route = createFileRoute("/memories")({
  head: () =>
    pageHead({
      title: "Our little memories",
      description: "The moments worth remembering from your adventures together.",
      path: "/memories",
      noindex: true,
    }),
  component: MemoriesV2,
});
