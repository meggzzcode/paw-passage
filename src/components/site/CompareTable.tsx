// Free and full, side by side, as a real table. Only what the product does today. Library size uses the approved
// brand claim (never a number written here). Stacks on narrow screens (CSS keeps the table semantics through roles).
import { Check, Minus } from "lucide-react";
import { BRAND, LIBRARY_CLAIM_WORDS } from "@/config/brand";
import { price } from "@/config/commercial";
import "@/design/purchase-strip.css";

type Cell = { yes: boolean; text: string };
const ROWS: readonly { id: string; label: string; free: Cell; full: Cell }[] = [
  {
    id: "intro",
    label: "A personalized adventure for your dog",
    free: { yes: true, text: "One complete adventure, with an intro stamp" },
    full: { yes: true, text: "Included, plus every adventure below" },
  },
  {
    id: "setup",
    label: "Account, email or payment",
    free: { yes: true, text: "None needed" },
    full: { yes: true, text: `One payment of ${price}, no subscription` },
  },
  {
    id: "library",
    label: "Adventure library",
    free: { yes: false, text: "Selected public previews only" },
    full: { yes: true, text: `${LIBRARY_CLAIM_WORDS} adventures in curated collections` },
  },
  {
    id: "discovery",
    label: "Personalized discovery",
    free: { yes: false, text: "The short quiz picks your first adventure" },
    full: {
      yes: true,
      text: "Picks for your dog, your day and your budget, plus mystery adventures",
    },
  },
  {
    id: "lists",
    label: "Saved adventures and your own lists",
    free: { yes: false, text: "Bookmark previews on this device" },
    full: { yes: true, text: "Save adventures for later and build your own lists" },
  },
  {
    id: "stamps",
    label: "Stamps and achievements",
    free: { yes: false, text: "Your intro stamp" },
    full: { yes: true, text: "The full collectible passport" },
  },
  {
    id: "keepsake",
    label: "Keepsake from your own photo",
    free: { yes: false, text: "Example style only" },
    full: { yes: true, text: "Made on your device. The photo is never uploaded" },
  },
  {
    id: "sync",
    label: "Progress across devices",
    free: { yes: false, text: "Stays on this device, with a backup file" },
    full: { yes: true, text: "Supported progress sync once you restore access" },
  },
  {
    id: "planning",
    label: "Adventure planning",
    free: { yes: false, text: "Not included" },
    full: { yes: true, text: "Plan an outing and add it to your calendar" },
  },
];

function Mark({ cell }: { cell: Cell }) {
  const Icon = cell.yes ? Check : Minus;
  // The icon is decorative, so say in words whether it is part of this plan (skipped when the text already says so).
  const said = /^(not )?included/i.test(cell.text);
  return (
    <span className="ct-cell">
      <Icon className="ct-ico" size={18} aria-hidden="true" />
      <span>
        {!said && <span className="sr-only">{cell.yes ? "Included: " : "Not included: "}</span>}
        {cell.text}
      </span>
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
          <span role="columnheader">{BRAND.freeOption}</span>
          <span role="columnheader">{BRAND.fullOptionName}</span>
        </div>
      </div>
      <div role="rowgroup">
        {ROWS.map((r) => (
          <div className="ct-row" role="row" key={r.id}>
            <span role="rowheader" className="ct-feature">
              {r.label}
            </span>
            <span role="cell" data-label="Free" className={r.free.yes ? "ct-yes" : "ct-no"}>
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
