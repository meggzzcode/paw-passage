// Free and full, side by side, as a real table. Only what the product does today. Library size uses the approved
// brand claim (never a number written here). Stacks on narrow screens (CSS keeps the table semantics through roles).
import { Check, Minus } from "lucide-react";
import { LIBRARY_CLAIM_MIN } from "@/config/brand";
import { price } from "@/config/commercial";
import { collections } from "@/passport/content";
import "@/design/purchase-strip.css";

/** "yes" = in the plan, "part" = a taste of it (free column), "no" = not included. */
type Cell = { kind: "yes" | "part" | "no"; text: string };
// Row by row, checked against the implementation (V14): the free column is the one quiz adventure plus selected previews and
// examples; everything else is entitlement-gated. The collection count is the real number of collections.
const ROWS: readonly { id: string; label: string; free: Cell; full: Cell }[] = [
  {
    id: "adventures",
    label: "Adventures",
    free: { kind: "part", text: "One complete adventure" },
    full: { kind: "yes", text: `Over ${LIBRARY_CLAIM_MIN} adventures` },
  },
  {
    id: "picks",
    label: "Personalized picks",
    free: { kind: "part", text: "Your first adventure" },
    full: { kind: "yes", text: "Anytime" },
  },
  {
    id: "collections",
    label: "Collections",
    free: { kind: "part", text: "Selected previews" },
    full: { kind: "yes", text: `All ${collections.length} collections` },
  },
  {
    id: "saved",
    label: "Saved adventures",
    free: { kind: "part", text: "Preview bookmarks" },
    full: { kind: "yes", text: "Full saving and personal lists" },
  },
  {
    id: "rewards",
    label: "Collectible rewards",
    free: { kind: "part", text: "First stamp" },
    full: { kind: "yes", text: "All stamps and achievements" },
  },
  {
    id: "keepsakes",
    label: "Photo keepsakes",
    free: { kind: "part", text: "Finished examples" },
    full: { kind: "yes", text: "Create your own" },
  },
  {
    id: "planning",
    label: "Adventure planning",
    free: { kind: "no", text: "Not included" },
    full: { kind: "yes", text: "Included" },
  },
  {
    id: "sync",
    label: "Cross-device progress",
    free: { kind: "no", text: "Not included" },
    full: { kind: "yes", text: "Included with sign-in" },
  },
  {
    id: "price",
    label: "Price",
    free: { kind: "yes", text: "Free" },
    full: { kind: "yes", text: `${price} once` },
  },
];

function Mark({ cell }: { cell: Cell }) {
  // The icon is decorative; "Not included" and "Included" already say it in words, so only a taste needs no prefix.
  const Icon = cell.kind === "yes" ? Check : cell.kind === "no" ? Minus : null;
  return (
    <span className="ct-cell">
      {Icon ? (
        <Icon className="ct-ico" size={18} aria-hidden="true" />
      ) : (
        <span className="ct-ico" aria-hidden="true" />
      )}
      <span>{cell.text}</span>
    </span>
  );
}

export function CompareTable() {
  return (
    <div
      className="ct-wrap"
      role="table"
      aria-label="Free adventure compared with the full Adventure Passport"
      data-testid="compare-table"
    >
      <div className="ct-head" role="rowgroup">
        <div className="ct-row" role="row">
          <span role="columnheader" className="ct-feature">
            What you get
          </span>
          <span role="columnheader">Free</span>
          <span role="columnheader">Full Passport</span>
        </div>
      </div>
      <div role="rowgroup">
        {ROWS.map((r) => (
          <div className="ct-row" role="row" key={r.id}>
            <span role="rowheader" className="ct-feature">
              {r.label}
            </span>
            <span
              role="cell"
              data-label="Free"
              className={r.free.kind === "no" ? "ct-no" : "ct-yes"}
            >
              <Mark cell={r.free} />
            </span>
            <span role="cell" data-label="Full" className="ct-yes">
              <Mark cell={r.full} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
