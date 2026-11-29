// Small pieces shared by the Collections screens: the engine context, the library views and one adventure row.
import { useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CheckCircle2, ChevronDown, ChevronUp } from "lucide-react";
import "@/design/lists.css";
import rainyImg from "@/assets/concept/puppy.jpg";
import budgetImg from "@/assets/concept/picnic.jpg";
import gentleImg from "@/assets/guide-packing-list-boots-card.jpg";
import weekendImg from "@/assets/concept/trail.jpg";
import quickImg from "@/assets/concept/portrait.jpg";
import homeImg from "@/assets/concept/cozy.jpg";
import { freeLibrary } from "@/passport/content";
import { isRevealed, savedStarter } from "@/passport/starter";
import { usePassport } from "@/passport/usePassport";
import { useEntitlement } from "@/passport/useEntitlement";
import { eligibility, smartMembers, type Ctx, type History } from "@/passport/engine";
import { getSave, getSaveState, newCollection } from "@/passport/local-store";
import { listCollections, members, newCollectionId, type Save } from "@/passport/progress";
import type { CustomCollection, SessionFilters } from "@/passport/profile";
import type { Adventure } from "@/passport/schema";
import { MysteryCard, RevealedCard } from "@/components/passport/AdventureCard";
import { isSavedMystery } from "@/components/passport/RevealSurface";

export function ctxFor(save: Save, unlocked = false): Ctx {
  return { dog: save.profile.data, owner: save.owner.data, unlocked };
}
export function historyFor(save: Save): History {
  return {
    done: new Set(members(save.done)),
    favorites: new Set(members(save.favorites)),
    skipped: new Set<string>(),
  };
}

/**
 * The library for Discover and the intro flow: the free adventures, plus the premium ones only while access is confirmed.
 * Premium adventures live in memory only. Ids are the same stable ids everywhere. Free wins if an id ever collides.
 * Do NOT use this for the Collections, Saved or editor screens: see useAccessLibrary.
 */
export function useAdventureLibrary() {
  const { status, premium, message } = useEntitlement();
  const unlocked = status === "entitled";
  const all = useMemo(() => {
    const free = freeLibrary();
    if (!unlocked || premium.length === 0) return free;
    const ids = new Set(free.map((a) => a.id));
    return [...free, ...premium.filter((a) => !ids.has(a.id))];
  }, [unlocked, premium]);
  return { all, unlocked, status, message };
}

/**
 * The library the Collections, Saved and editor screens may show. A visitor without the full Passport gets exactly one
 * adventure here: their own revealed intro adventure. Every other free-pool adventure stays behind the intro flow, so no
 * list, expansion, favorite or saved link can reveal a second one. (The free pool is public YAML in the bundle, so this
 * keeps the product promise; it is not a security boundary.) Entitled visitors get the whole library, unchanged.
 */
export function useAccessLibrary() {
  const lib = useAdventureLibrary();
  const { save } = usePassport();
  const introId = useMemo(() => {
    const a = isRevealed(save) ? savedStarter(freeLibrary(), save) : undefined;
    return a?.id;
  }, [save]);
  const all = useMemo(
    () => (lib.unlocked ? lib.all : lib.all.filter((a) => a.id === introId)),
    [lib.unlocked, lib.all, introId],
  );
  return { all, unlocked: lib.unlocked, status: lib.status, message: lib.message, introId };
}

/** The library, and the part of it that suits this dog (hard eligibility only; never loosened here). */
export function useLibrary(save: Save) {
  const { all, unlocked } = useAccessLibrary();
  return useMemo(() => {
    const ctx = ctxFor(save, unlocked);
    const eligible = all.filter((a) => eligibility(a, ctx).eligible);
    return {
      all,
      unlocked,
      eligible,
      byId: new Map(all.map((a) => [a.id, a])),
      eligibleIds: new Set(eligible.map((a) => a.id)),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save.profile, save.owner, all, unlocked]);
}

type Lib = ReturnType<typeof useLibrary>;

/** The adventures that currently count toward a custom collection (always suited to this dog). */
export function memberIdsOf(c: CustomCollection, lib: Lib, save: Save): string[] {
  if (c.kind === "smart")
    return smartMembers(lib.all, c, ctxFor(save, lib.unlocked), historyFor(save)).map((a) => a.id);
  return c.ids.filter((id) => lib.eligibleIds.has(id));
}

export const timeText = (a: Adventure) =>
  a.minutesMin === a.minutesMax ? `${a.minutesMin} min` : `${a.minutesMin}–${a.minutesMax} min`;
export const costText = (a: Adventure) =>
  a.costMax === 0
    ? "Free"
    : a.costMin === a.costMax
      ? `$${a.costMax}`
      : `$${a.costMin}–$${a.costMax}`;

/** One adventure in a list: title, facts, done state and an expandable full card. `actions` are extra buttons. */
export function AdventureRow({
  a,
  done,
  note,
  actions,
  dogName,
}: {
  a: Adventure;
  done: boolean;
  note?: string | undefined;
  actions?: ReactNode;
  dogName?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  const [, bump] = useState(0);
  const { unlocked, introId } = useAccessLibrary();
  // Defense in depth: only an entitled visitor, or the visitor's own intro adventure, can be opened from a list.
  const canOpen = unlocked || a.id === introId;
  // A saved adventure that was never revealed stays a mystery here: no title, no instructions, until it is revealed.
  const mystery = !done && isSavedMystery(a.id);
  const expanded = open && canOpen;
  return (
    <li
      className="co-row lst-row"
      data-mystery={mystery ? "true" : undefined}
      data-open={expanded ? "true" : undefined}
    >
      {/* Open: the card carries the title, facts and Save, so the row keeps only its Close control. */}
      {!expanded && (
        <div className="co-row-main">
          <p className="co-row-title">
            {done && (
              <CheckCircle2 className="lst-done-icon" aria-label="Completed" role="img" size={18} />
            )}
            {mystery ? "Mystery adventure, saved for later" : a.title}
          </p>
          <p className="pa-fine">
            {timeText(a)} · {costText(a)}
            {done ? " · completed" : ""}
            {mystery ? " · not revealed yet" : ""}
            {note ? ` · ${note}` : ""}
          </p>
        </div>
      )}
      <div className="co-row-actions">
        {!expanded && actions}
        {canOpen && (
          <button
            type="button"
            className="ed-btn ed-btn-quiet"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "Close" : mystery ? "Reveal" : "Open"}
            <span className="sr-only"> {mystery ? "this mystery adventure" : a.title}</span>
            {open ? (
              <ChevronUp size={18} aria-hidden="true" />
            ) : (
              <ChevronDown size={18} aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      {expanded && (
        <div className="co-row-detail">
          {mystery ? (
            <MysteryCard a={a} onReveal={() => bump((n) => n + 1)} />
          ) : (
            <RevealedCard a={a} dogName={dogName} />
          )}
        </div>
      )}
    </li>
  );
}

export type FilterTemplate = { name: string; blurb: string; filters: SessionFilters };

/** One-tap starting points for smart collections. Names that mention a dog use the dog's name when we know it. */
export function smartTemplates(dogName: string | undefined): FilterTemplate[] {
  return [
    {
      name: dogName ? `Rainy Days with ${dogName}` : "Rainy Days",
      blurb: "Indoor adventures for wet weather",
      filters: { setting: "indoor", weather: "rain" },
    },
    { name: "Adventures Under $10", blurb: "Budget up to $10", filters: { budget: 10 } },
    {
      name: "Gentle Golden Days",
      blurb: "Gentle-energy adventures",
      filters: { energy: ["gentle"] },
    },
    {
      name: "New Weekend Adventures",
      blurb: "Ones we have not done yet",
      filters: { novelty: "new-only" },
    },
    { name: "Quick Adventures", blurb: "Thirty minutes or less", filters: { minutes: 30 } },
    {
      name: "No-Car Adventures",
      blurb: "Home or on foot",
      filters: { transport: "none-or-walk" },
    },
  ];
}

/** What a list shows about itself: how many adventures, how many done, in plain words (never "0 of 10 done"). */
export function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}
export function listStatusText(total: number, done: number): string {
  if (total === 0) return "No adventures yet";
  const count = plural(total, "adventure", "adventures");
  if (done === 0) return `${count} \u00b7 ${total === 1 ? "not done yet" : "none done yet"}`;
  if (done >= total) return `${count} \u00b7 ${total === 1 ? "done" : "all done"}`;
  return `${count} \u00b7 ${done} done`;
}

/**
 * A ready-made list idea: the same one-tap starting points, now with a real description and a photograph. Tapping one makes
 * an ordinary list holding the matching adventures right now, so it can be edited like any other list.
 */
export type ListIdea = FilterTemplate & { description: string; image: string; alt: string };
export function listIdeas(dogName: string | undefined): ListIdea[] {
  // Existing approved lifestyle photography, one fitting picture per idea (decorative, never shown as a customer's dog).
  const photo: { src: string; alt: string }[] = [
    { src: rainyImg, alt: "A corgi puppy in a yellow raincoat splashing through a puddle" },
    { src: budgetImg, alt: "A woman and her golden retriever on a picnic blanket in the park" },
    { src: gentleImg, alt: "A golden dog resting calmly on a bench in the sun" },
    { src: weekendImg, alt: "A family and their dog walking together through an autumn wood" },
    { src: quickImg, alt: "A happy dog wearing a daisy crown in a wildflower meadow" },
    { src: homeImg, alt: "A small dog curled up on a cozy sofa beside a cup of coffee" },
  ];
  const text: string[] = [
    "Cozy indoor adventures for wet days, so a gray forecast still ends in a good memory.",
    "Adventures that cost ten dollars or less, for days when you want fun without a big plan.",
    "Slow, soft, low-energy adventures for gentle days and gentle dogs.",
    "Adventures you have not tried yet, ready for the next free weekend.",
    "Quick ideas for busy days: adventures that take thirty minutes or less.",
    "Adventures that start at your front door, on foot or at home, with no car needed.",
  ];
  return smartTemplates(dogName).map((t, i) => ({
    ...t,
    description: text[i] ?? t.blurb,
    image: photo[i]?.src ?? homeImg,
    alt: photo[i]?.alt ?? "A dog enjoying an adventure",
  }));
}

// Ideas that were renamed: a list saved under the old name is still that idea (keeps its description, no duplicate offered).
const LEGACY_IDEA_NAMES: Record<string, string> = {
  "Our Weekend Bucket List": "New Weekend Adventures",
  "Five-Minute Adventures": "Quick Adventures",
};
export const sameIdeaName = (ideaName: string, listName: string): boolean =>
  ideaName === listName || LEGACY_IDEA_NAMES[listName] === ideaName;

/** The matching adventures for an idea, for this dog, right now (hard eligibility is applied by smartMembers). */
export function ideaMemberIds(idea: ListIdea, lib: Lib, save: Save): string[] {
  return smartMembers(
    lib.all,
    { id: "col-idea0000", kind: "smart", name: idea.name, filters: idea.filters },
    ctxFor(save, lib.unlocked),
    historyFor(save),
  ).map((a) => a.id);
}

// One short message that follows the visitor from the screen that made a list to the list itself. It is set only after the
// list really exists, and is shown once at the top of that list's screen.
let flash: { id: string; text: string } | null = null;
export const setListFlash = (id: string, text: string) => {
  flash = { id, text };
};
export const peekListFlash = (id: string) => (flash && flash.id === id ? flash.text : "");
export const clearListFlash = () => {
  flash = null;
};

/** Creates a list and opens it, but only when it really was saved. Returns false (and opens nothing) otherwise. */
export function useCreateAndOpen() {
  const navigate = useNavigate();
  return (c: Parameters<typeof newCollection>[0], message: (name: string) => string): boolean => {
    const id = newCollectionId();
    newCollection({ ...c, id } as Parameters<typeof newCollection>[0]);
    // Only call it saved when the browser really kept it (not just held in memory for this tab).
    const made = getSaveState() === "saved" && listCollections(getSave()).some((x) => x.id === id);
    if (!made) return false;
    setListFlash(id, message(c.name));
    void navigate({ to: "/collections/mine/$id", params: { id } } as never);
    return true;
  };
}

/** The banner every list screen uses for confirmations: at the top, announced, and kept in view while scrolling. */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="lst-notice-slot">
      {children ? (
        <p className="lst-notice">
          <CheckCircle2 size={20} aria-hidden="true" />
          <span>{children}</span>
        </p>
      ) : null}
    </div>
  );
}

/** One plain sentence about what a list is: its ready-made description, or how it fills. */
export function listDescription(c: CustomCollection, dogName: string | undefined): string {
  if (c.kind === "smart") return "Fills itself with every adventure that fits your filters.";
  const idea = listIdeas(dogName).find((i) => sameIdeaName(i.name, c.name));
  return idea ? idea.description : "Adventures you chose yourself.";
}
