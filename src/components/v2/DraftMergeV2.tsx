// After verified access: bring the visitor's anonymous draft into the customer's profile (Prompt 09 section 21).
// Revalidated (strict schema, expiry), consumed once, never merged into an unrelated account, and a materially different
// established profile is NEVER overwritten silently: the owner chooses per section. Today's circumstances and the selected
// adventure come back to the caller for re-evaluation; they are not written to the profile.
import { useEffect, useRef, useState } from "react";
import { P2Button } from "@/components/ui/v2/Button";
import { P2Notice } from "@/components/ui/v2/Notice";
import { ownerConflictState } from "@/passport/device-owner";
import {
  mergeDraft,
  resolveConflict,
  type Difference,
  type Draft,
  type Section,
} from "@/passport/v2/draft";
import type { ProfileV2, TodayV2 } from "@/passport/v2/profile";
import { clearDraft, readDraft } from "@/passport/v2-ui/draft-store";

const SECTION_LABEL: Record<Section, string> = {
  dog: "About your dog",
  comfort: "Comfort and company",
  concerns: "Things to keep in mind",
  owner: "Your everyday life",
  preferences: "What you enjoy",
  skills: "Skills",
  clarifications: "Earlier answers",
};

export type DraftCarry = {
  today?: TodayV2 | undefined;
  selection?: { coreId: string; editionId?: string | undefined } | undefined;
};

export function DraftMergeV2({
  profile,
  ready,
  onProfile,
  onCarry,
}: {
  profile: ProfileV2;
  ready: boolean;
  onProfile: (p: ProfileV2) => void;
  onCarry: (c: DraftCarry) => void;
}) {
  const [conflict, setConflict] = useState<{ draft: Draft; diffs: Difference[] } | null>(null);
  const [choices, setChoices] = useState<Partial<Record<Section, "keep" | "use">>>({});
  const done = useRef(false);

  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    const d = readDraft();
    if (!d) return;
    const r = mergeDraft(profile, d, {
      now: Date.now(),
      relation: ownerConflictState() === "none" ? "same_account" : "unrelated",
    });
    if (r.status === "adopted" || r.status === "merged") {
      onProfile(r.profile);
      onCarry({ today: r.today, selection: r.selection });
      clearDraft();
    } else if (r.status === "conflict") {
      setConflict({ draft: r.draft, diffs: r.conflicts });
      onCarry({ today: r.draft.today, selection: r.draft.selection });
    } else if (r.status === "already_consumed" || r.status === "invalid") clearDraft();
    // "refused": another person's draft is never merged and never deleted from under them
  }, [ready, profile, onProfile, onCarry]);

  if (!conflict) return null;
  const sections = [...new Set(conflict.diffs.map((x) => x.section))];
  return (
    <section className="p2-panel p2-merge" aria-labelledby="merge-h">
      <h2 id="merge-h">Your answers from before you bought</h2>
      <P2Notice>
        <p>
          Some of those answers differ from what is already saved. Choose what to keep. Nothing is
          changed until you decide.
        </p>
      </P2Notice>
      {sections.map((s) => (
        <fieldset key={s} className="p2-fs">
          <legend>{SECTION_LABEL[s]}</legend>
          <div className="p2-seg">
            {(["keep", "use"] as const).map((c) => (
              <label key={c} className={(choices[s] ?? "keep") === c ? "is-on" : ""}>
                <input
                  type="radio"
                  name={`merge-${s}`}
                  checked={(choices[s] ?? "keep") === c}
                  onChange={() => setChoices({ ...choices, [s]: c })}
                />
                <span>{c === "keep" ? "Keep what is saved" : "Use my earlier answers"}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="p2-actions">
        <P2Button
          onClick={() => {
            const r = resolveConflict(profile, conflict.draft, choices, Date.now());
            onProfile(r.profile);
            clearDraft();
            setConflict(null);
          }}
        >
          Save my choices
        </P2Button>
      </div>
    </section>
  );
}
