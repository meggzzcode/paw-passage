// The front of the passport: whose it is, a short line of progress, and the stamps stuck on the cover so far.
import type { ReactNode } from "react";
import { StampArt, STAMP_LABELS } from "./art/StampArt";
import type { StampSlug } from "./art/StampArt";

/**
 * The cover's one primary action, by state: a new or free visitor with no reveal is invited to the first adventure, a free
 * visitor who has revealed their intro adventure goes back to it, and a paying customer looks for another.
 */
export function passportPrimaryLabel(entitled: boolean, revealed: boolean, completed = 0): string {
  if (entitled) return completed > 0 ? "Find another adventure" : "Find your first adventure";
  return revealed ? "Revisit your adventure" : "Find your first adventure";
}

export function PassportCover({
  name,
  headline,
  adventures,
  stamps,
  earnedStamps,
  facts,
  access = "free",
  children,
}: {
  name: string;
  headline: string;
  adventures: number;
  stamps: number;
  earnedStamps: readonly string[];
  facts: readonly string[];
  /** "paid" = verified customer, "unconfirmed" = access check failing (never claims the free state). */
  access?: "free" | "paid" | "unconfirmed";
  children?: ReactNode;
}) {
  const shown = earnedStamps;
  return (
    <header className="pv12-head">
      <p className="ed-overline">{name}'s Adventure Passport</p>
      <h1 className="ed-h1">{headline}</h1>
      {/* While access cannot be confirmed with nothing collected, say nothing about progress: the error card below speaks. */}
      {!(access === "unconfirmed" && adventures === 0) && (
        <p className="ed-lede">
          {adventures === 0
            ? access === "paid"
              ? "Your Passport is ready. Let's find your first adventure."
              : "Your first adventure is waiting."
            : `${adventures} ${adventures === 1 ? "adventure" : "adventures"} collected · ${stamps} ${stamps === 1 ? "stamp" : "stamps"}`}
        </p>
      )}
      {shown.length > 0 && (
        <ul className="pv12-stamps" aria-label="Stamps you have earned">
          {shown.map((s) => (
            <li key={s}>
              <StampArt id={s} state="earned" size={64} />
              <span className="pv12-stamp-name" aria-hidden="true">
                {STAMP_LABELS[s as StampSlug] ?? s}
              </span>
            </li>
          ))}
        </ul>
      )}
      {facts.length > 0 && <p className="ed-meta">{facts.join(" · ")}</p>}
      {children}
    </header>
  );
}
