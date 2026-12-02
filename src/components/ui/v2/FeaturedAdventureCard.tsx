import type { ReactNode } from "react";
import { V2Icon } from "./icons";
import { P2AdventureImage, P2MetaRow } from "./AdventureCard";
import type { PublicAdventureView } from "./adventure-projection";

/**
 * Compact featured adventure card (spec component 7, 07A correction): two columns on desktop with the actions inside a
 * 1440x900 first view, a landscape image above the content on mobile. It takes the PUBLIC projection, so the same component
 * serves the public preview and the paid dashboard. `reasons` must come from the customer's own answers or edition facts.
 */
export function P2FeaturedAdventureCard({
  adventure,
  kicker,
  reasons = [],
  actions,
  headingLevel = 2,
}: {
  adventure: PublicAdventureView;
  /** For example "Picked for you". */
  kicker?: string;
  reasons?: readonly string[];
  /** The primary action first, then secondary ones. */
  actions?: ReactNode;
  headingLevel?: 2 | 3;
}) {
  const H = `h${headingLevel}` as "h2" | "h3";
  return (
    <article className="p2-feat" aria-labelledby={`feat-${adventure.id}`}>
      <P2AdventureImage image={adventure.image} className="p2-feat-img" loading="eager" />
      <div className="p2-feat-body">
        <p className="p2-feat-kicker">
          {kicker && <b>{kicker}</b>}
          {kicker && adventure.collection ? " · " : ""}
          {adventure.collection}
        </p>
        <H id={`feat-${adventure.id}`}>{adventure.title}</H>
        {adventure.synopsis && <p className="p2-feat-desc">{adventure.synopsis}</p>}
        <p className="p2-feat-hook">{adventure.hook}</p>
        <P2MetaRow practical={adventure.practical} />
        {reasons.length > 0 && (
          <ul className="p2-ticks" style={{ margin: 0, gap: "0.25rem", fontSize: "0.9375rem" }}>
            {reasons.slice(0, 2).map((r) => (
              <li key={r}>
                <V2Icon name="check" />
                <span>{r}</span>
              </li>
            ))}
          </ul>
        )}
        {adventure.requiredEquipment && (
          <p className="p2-feat-need">
            <b>What you'll need:</b> {adventure.requiredEquipment}
          </p>
        )}
        {actions && <div className="p2-actions p2-feat-actions">{actions}</div>}
      </div>
    </article>
  );
}
