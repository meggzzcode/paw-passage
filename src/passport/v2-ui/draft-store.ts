// UI side of the anonymous draft (Prompt 09 section 21). The schema, size cap, lifetime and merge rules live in
// src/passport/v2/draft.ts; this file only reads and writes the one device-local record and never adds anything to it.
// The draft holds quiz answers, today's circumstances, the selected core/version and approved referral context. It has no
// entitlement, email, token or purchase identifier (the schema rejects unknown keys), and nothing here is sent to a server
// except through the explicit preview request the visitor triggers.
import {
  DRAFT_KEY,
  DRAFT_MAX_CHARS,
  newDraft,
  validateDraft,
  type Draft,
} from "@/passport/v2/draft";
import { emptyProfile, type ProfileV2, type TodayV2 } from "@/passport/v2/profile";
import { campaignFields } from "@/lib/campaign";

const listeners = new Set<() => void>();
let memory: Draft | null = null;
let memoryUsed = false;

const emit = () => listeners.forEach((l) => l());
export function subscribeDraft(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The stored draft, or null when none exists, it expired, it was consumed or it fails the strict schema (dropped, never trusted). */
export function readDraft(now: number = Date.now()): Draft | null {
  if (typeof window === "undefined") return null;
  if (memoryUsed) return memory;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const chk = validateDraft(raw, now);
    if (chk.ok) return chk.draft;
    window.localStorage.removeItem(DRAFT_KEY); // stale, oversized or unknown shape: drop it
  } catch {
    /* storage blocked: fall through to the in-memory copy */
  }
  return null;
}

/** Writes the draft. Returns false (and keeps an in-memory copy) when storage is blocked or the record would exceed the cap. */
export function writeDraft(d: Draft): boolean {
  const text = JSON.stringify(d);
  if (text.length > DRAFT_MAX_CHARS) return false;
  memory = d;
  try {
    window.localStorage.setItem(DRAFT_KEY, text);
    memoryUsed = false;
    emit();
    return true;
  } catch {
    memoryUsed = true;
    emit();
    return false;
  }
}

export type DraftPatch = {
  profile?: ProfileV2;
  today?: TodayV2;
  /** null clears the selection */
  selection?: { coreId: string; editionId?: string } | null;
};

/** Merge a change into the draft (creating it on first use). `ref` carries only the sanitized campaign fields already approved for analytics. */
export function updateDraft(patch: DraftPatch, now: number = Date.now()): Draft {
  const cur = readDraft(now);
  const base: Draft = cur ?? newDraft(patch.profile ?? emptyProfile(), now);
  const next: Draft = { ...base, updated: now };
  if (patch.profile) next.profile = patch.profile;
  if (patch.today) next.today = patch.today;
  if (patch.selection === null) delete next.selection;
  else if (patch.selection)
    next.selection = {
      coreId: patch.selection.coreId,
      ...(patch.selection.editionId ? { editionId: patch.selection.editionId } : {}),
      shownAt: now,
    };
  if (!next.ref) {
    const c = campaignFields() as Record<string, string | undefined>;
    const partner =
      c["utm_source"] && /^[a-z0-9_-]{1,40}$/.test(c["utm_source"]) ? c["utm_source"] : undefined;
    const campaign =
      c["utm_campaign"] && /^[a-z0-9_-]{1,60}$/.test(c["utm_campaign"])
        ? c["utm_campaign"]
        : undefined;
    if (partner || campaign)
      next.ref = { ...(partner ? { partner } : {}), ...(campaign ? { campaign } : {}) };
  }
  writeDraft(next);
  return next;
}

export function clearDraft(): void {
  memory = null;
  memoryUsed = false;
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* nothing to remove */
  }
  emit();
}

/** Test helper. */
export function _resetDraftForTests(): void {
  memory = null;
  memoryUsed = false;
  listeners.clear();
}
