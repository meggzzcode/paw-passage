// One public preview card. It shows only the allowlisted preview fields: a mystery tile, the public title and teaser,
// and at-a-glance facts. Never instructions or anything about how the adventure works. Bookmarking is local.
import { useState } from "react";
import type { PreviewItem } from "@/lib/previews";
import { bookmarkPreview, unbookmarkPreview } from "@/passport/local-store";
import { has } from "@/passport/progress";
import { usePassport } from "@/passport/usePassport";
import { PreviewArt } from "./PreviewArt";
import { flow } from "./flow-events";
import { SaveLabel } from "./SaveForLater";
import {
  costText,
  effortChips,
  goodLabels,
  needChips,
  ownerBadges,
  settingText,
  timeText,
} from "./labels";

export function PreviewCard({ item }: { item: PreviewItem }) {
  const { save } = usePassport();
  const saved = has(save.saved, item.id);
  const [said, setSaid] = useState(false);
  // Three chips at most (time, cost, setting); everything else is one plain line of text.
  const notes = [
    ...effortChips(item),
    ...ownerBadges(item),
    ...needChips(item),
    ...goodLabels(item),
  ];
  return (
    <li className="pa-card pv-card">
      <article aria-label={item.title} className="pv-article">
        <PreviewArt family={item.keepsake.family} theme={item.keepsake.theme} />
        <p className="pa-kicker">{item.category}</p>
        <h3 className="pa-title">{item.title}</h3>
        <p className="pv-teaser">{item.teaser}</p>
        <ul className="pa-facts" aria-label="At a glance">
          <li>{timeText(item)}</li>
          <li>{costText(item)}</li>
          <li>{settingText(item.setting)}</li>
        </ul>
        {notes.length > 0 && (
          <p className="ed-meta pv-notes">
            {notes.map((n, i) => (
              <span key={n}>
                {i > 0 && " · "}
                <span>{n}</span>
              </span>
            ))}
          </p>
        )}
        <div className="pa-actions pv-foot">
          <span className="ed-meta pv-access">Included in the full Passport</span>
          <button
            type="button"
            className="ed-btn ed-btn-secondary"
            aria-pressed={saved}
            aria-label={`${saved ? "Saved" : "Save"}: ${item.title}`}
            onClick={() => {
              if (saved) {
                unbookmarkPreview(item.id);
                setSaid(false);
                flow("preview_unbookmarked", { preview: item.id });
              } else {
                bookmarkPreview(item.id);
                setSaid(true);
                flow("preview_bookmarked", { preview: item.id });
              }
            }}
          >
            <SaveLabel saved={saved} />
          </button>
        </div>
        {saved && said && (
          <p className="pd-status" role="status">
            Saved for later. Find it in Collections under Saved adventures.
          </p>
        )}
      </article>
    </li>
  );
}
