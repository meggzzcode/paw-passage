import { AppLink } from "@/components/shell/AppLink";
import { FAQS, type Faq } from "@/components/site/faq-content";

/** Accordion of questions. Links inside answers are added for the few that point to another page. */
const LINKS: Record<string, { to: string; label: string }> = {
  refund: { to: "/refund-policy", label: "Read the refund policy" },
  contact: { to: "/contact", label: "Go to the contact page" },
  recover: { to: "/restore-access", label: "Sign in" },
  "try-first": { to: "/discover", label: "Find your first adventure" },
};

const EXTERNAL: Record<string, { href: string; label: string }> = {
  recover: {
    href: "https://gumroad.com/license-key-lookup",
    label: "Find your purchase code (opens the checkout provider's lookup)",
  },
};

/** The /faq page groups its questions under short headings. Anything not listed here lands in a final "More questions" group. */
const GROUPS: { heading: string; ids: readonly string[] }[] = [
  {
    heading: "Buying your Passport",
    ids: [
      "what-you-buy",
      "subscription",
      "pay-again",
      "promo-code",
      "digital-not-book",
      "no-app",
      "spending",
    ],
  },
  {
    heading: "Finding adventures",
    ids: [
      "try-first",
      "choose-own",
      "puppies",
      "seniors",
      "limited-mobility",
      "quiet-dogs",
      "multi-dog",
      "backyard",
      "car",
      "phone-use",
    ],
  },
  {
    heading: "Signing in and recovery",
    ids: ["keep-access", "recover", "sync", "household"],
  },
  { heading: "Memories and keepsakes", ids: ["keepsake-paid", "keep-photos"] },
  { heading: "Privacy", ids: ["photos-not-uploaded"] },
  { heading: "Refunds and support", ids: ["refund", "contact"] },
];

const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export function FaqList({
  items = FAQS,
  grouped = false,
}: {
  items?: readonly Faq[];
  grouped?: boolean;
}) {
  if (grouped) {
    const used = new Set(GROUPS.flatMap((g) => g.ids));
    const sections = [
      ...GROUPS.map((g) => ({
        heading: g.heading,
        items: items.filter((f) => g.ids.includes(f.id)),
      })),
      { heading: "More questions", items: items.filter((f) => !used.has(f.id)) },
    ].filter((g) => g.items.length > 0);
    return (
      <div className="pg-faq-groups">
        {sections.map((g) => (
          <section
            key={g.heading}
            className="pg-faq-group"
            aria-labelledby={`faqg-${slug(g.heading)}`}
          >
            <h2 id={`faqg-${slug(g.heading)}`} className="ed-h2">
              {g.heading}
            </h2>
            <FaqList items={g.items} />
          </section>
        ))}
      </div>
    );
  }
  return (
    <div className="pp-faq pg-faq">
      {items.map((f) => (
        <details key={f.id} id={f.id} className="ed-disclosure">
          <summary>{f.q}</summary>
          <p>{f.a}</p>
          {LINKS[f.id] && (
            <p>
              <AppLink to={LINKS[f.id]!.to} className="pp-textlink">
                {LINKS[f.id]!.label}
              </AppLink>
            </p>
          )}
          {EXTERNAL[f.id] && (
            <p>
              <a
                href={EXTERNAL[f.id]!.href}
                className="pp-textlink"
                target="_blank"
                rel="noopener noreferrer"
              >
                {EXTERNAL[f.id]!.label}
              </a>
            </p>
          )}
        </details>
      ))}
    </div>
  );
}
