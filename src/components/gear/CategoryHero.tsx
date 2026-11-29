import { ShieldCheck } from "lucide-react";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import type { CategoryView } from "@/content/gear-category-view";

/** Compact category header: breadcrumb, H1, two-sentence intro, decorative icon and what is on the page. */
export function CategoryHero({ view }: { view: CategoryView }) {
  const { category: c, primary, secondary, guides } = view;
  const jumps = [
    secondary.length > 0 && { href: "#also-useful", label: "Also useful" },
    { href: "#how-to-choose", label: "How to choose" },
    guides.length > 0 && { href: "#related-guides", label: "Related guides" },
  ].filter(Boolean) as { href: string; label: string }[];
  return (
    <>
      <Breadcrumbs
        items={[
          { label: "Home", to: "/" },
          { label: "Travel essentials", to: "/gear" },
          { label: c.name },
        ]}
      />
      <header className="ed-head mt-[var(--sp-group)] max-w-[var(--ed-col)]">
        <p className="ed-overline">Travel essentials</p>
        <h1 className="ed-h1">{c.name}</h1>
        <p className="ed-lede">{c.intro}</p>
        <p className="ed-meta mt-3">
          {primary.length} {primary.length === 1 ? "pick" : "picks"}
          {secondary.length > 0 && <> and {secondary.length} more that also fit</>}
        </p>
        <nav aria-label="On this page" className="mt-3">
          <ul className="flex flex-wrap gap-2">
            {jumps.map((j) => (
              <li key={j.href}>
                <a href={j.href} className="ed-btn ed-btn-secondary ed-btn-sm">
                  {j.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>
    </>
  );
}

/** The distinctions that matter most for safety-critical categories, kept visible above the products. */
export function SafetyNote({ text }: { text: string }) {
  return (
    <aside
      role="note"
      aria-label="Know before you choose"
      className="mt-6 flex gap-3 rounded-[var(--ed-r)] border border-[var(--ed-rule)] bg-card p-4 sm:p-5"
    >
      <ShieldCheck
        className="mt-0.5 size-5 shrink-0 text-primary"
        aria-hidden="true"
        focusable="false"
        strokeWidth={1.5}
      />
      <div>
        <p className="text-sm font-semibold">Know before you choose</p>
        <p className="mt-1 text-sm leading-relaxed text-foreground/85">{text}</p>
      </div>
    </aside>
  );
}
