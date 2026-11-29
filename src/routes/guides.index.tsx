import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { visibleGuides } from "@/content/guides";
import { GuideCard } from "@/components/site/GuideCard";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/guides/")({
  head: () =>
    pageHead({
      title: "Dog travel and outdoor guides",
      description:
        "Researched, practical guides for road trips and outdoor days with your dog: car safety, first aid, water and cold-weather gear, and what to pack.",
      path: "/guides",
    }),
  component: GuidesPage,
});

const groups = [
  { key: "Planning", title: "Planning guides" },
  { key: "Checklist", title: "Checklists" },
  { key: "Gear", title: "Gear guides" },
] as const;

const startHere = [
  { slug: "dog-car-safety-harness-and-crate-guide", label: "Car harness or crate" },
  { slug: "dog-friendly-cabin-packing-list", label: "What to pack" },
] as const;

function GuidesPage() {
  const guides = visibleGuides();
  const [filter, setFilter] = useState<"All" | (typeof groups)[number]["key"]>("All");
  const chips = [
    "All",
    ...groups.filter((g) => guides.some((x) => x.category === g.key)).map((g) => g.key),
  ] as const;
  const start = startHere
    .map((s) => ({ ...s, guide: guides.find((x) => x.slug === s.slug) }))
    .filter((s) => s.guide);
  return (
    <div className="container-page pg pt-[var(--sp-page-top)]">
      <Breadcrumbs items={[{ label: "Home", to: "/" }, { label: "Guides" }]} />
      <header className="ed-head mt-[var(--sp-group)] max-w-[var(--ed-col)]">
        <h1 className="ed-h1">Dog travel guides</h1>
        <p className="ed-lede">
          Practical guides for road trips and cabin stays with your dog. Each one is researched from
          published sources, which we list at the end.
        </p>
      </header>
      {start.length > 0 && (
        <div className="mt-8">
          <p className="ed-meta font-medium">Start here</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {start.map((s) => (
              <Link
                key={s.slug}
                to="/guides/$slug"
                params={{ slug: s.slug }}
                className="ed-btn ed-btn-secondary ed-btn-sm"
              >
                {s.label}
              </Link>
            ))}
          </div>
        </div>
      )}
      <div role="group" aria-label="Filter guides by type" className="mt-6 flex flex-wrap gap-2">
        {chips.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={filter === c}
            onClick={() => setFilter(c)}
            className="ed-chip"
          >
            {c}
          </button>
        ))}
      </div>
      {groups.map((g) => {
        if (filter !== "All" && filter !== g.key) return null;
        const list = guides.filter((x) => x.category === g.key);
        if (!list.length) return null;
        return (
          <section key={g.key} className="mt-16">
            <h2 className="ed-h2">{g.title}</h2>
            <div className="mt-6 grid gap-10 md:grid-cols-2 lg:grid-cols-3">
              {list.map((x) => (
                <GuideCard key={x.slug} guide={x} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
