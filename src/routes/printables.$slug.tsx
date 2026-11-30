import { createFileRoute, notFound } from "@tanstack/react-router";
import { PrintablePage } from "@/components/printables/PrintablePage";
import { printableBySlug } from "@/components/printables/data";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/printables/$slug")({
  // Unknown slugs answer a genuine HTTP 404 (server-rendered), never a soft 404 page with status 200.
  loader: ({ params }) => {
    if (!printableBySlug(params.slug)) throw notFound();
  },
  head: ({ params }) => {
    const p = printableBySlug(params.slug);
    return pageHead({
      title: p ? `${p.title} (printable)` : "Printable",
      description: p ? p.teaser : "Printable adventure pages for dog owners.",
      path: `/printables/${params.slug}`,
      noindex: !p?.sample,
    });
  },
  component: PrintableRoute,
});

function PrintableRoute() {
  const { slug } = Route.useParams();
  return <PrintablePage slug={slug} />;
}
