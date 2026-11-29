import { createFileRoute } from "@tanstack/react-router";
import { Container } from "@/components/shell/Container";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { FaqList } from "@/components/site/FaqList";
import { FAQS } from "@/components/site/faq-content";
import { breadcrumbLd, jsonLd, pageHead } from "@/lib/seo";

export const Route = createFileRoute("/faq")({
  head: () => ({
    ...pageHead({
      title: "Adventure Passport FAQ",
      description:
        "Answers about the Adventure Passport: what you buy, your free first adventure, puppies and senior dogs, privacy, restoring access and refunds.",
      path: "/faq",
    }),
    scripts: [
      breadcrumbLd([{ name: "FAQ", path: "/faq" }]),
      {
        type: "application/ld+json",
        children: jsonLd({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: FAQS.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        }),
      },
    ],
  }),
  component: Faq,
});

function Faq() {
  return (
    <Container>
      <div className="ed-page pg">
        <Breadcrumbs items={[{ label: "Home", to: "/" }, { label: "FAQ" }]} />
        <div className="ed-measure">
          <h1 className="ed-h1">How can we help?</h1>
          <p className="ed-lede">
            Everything you need to know about the Adventure Passport, from finding your first
            adventure to making memories and keeping them safe.
          </p>
          <FaqList grouped />
        </div>
      </div>
    </Container>
  );
}
