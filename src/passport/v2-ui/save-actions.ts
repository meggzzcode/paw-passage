// Thin, named actions the screens call on the local Save (src/passport/local-store.ts). Library ids (`lib-...`) are legal wherever an
// adventure id is (docs/PHASE6-SAVE.md). Repeats: with VITE_LIBRARY_V2 on, `repeatAdventure` records a journal repeat event for a
// `lib-` id (never a new completion); the completion screen claims no credit for it.
import {
  completeAdventure,
  favorite,
  getSave,
  repeatAdventure,
  saveForLater,
  setFeedback,
  setMemory,
  unfavorite,
  unsaveForLater,
} from "@/passport/local-store";
import { has } from "@/passport/progress";

export type CompletionKind = "first" | "repeat";

/** Marks complete. A second completion of the same adventure is a repeat: it adds no unique credit. */
export function markComplete(id: string, now: number = Date.now()): CompletionKind {
  const already = has(getSave().done, id);
  if (already) {
    repeatAdventure(id);
    return "repeat";
  }
  completeAdventure(id, now);
  return "first";
}
export function toggleSaved(id: string): boolean {
  const s = getSave();
  const on = has(s.saved, id) || has(s.favorites, id);
  if (on) {
    unsaveForLater(id);
    unfavorite(id);
    return false;
  }
  saveForLater(id);
  return true;
}
export const isSaved = (id: string): boolean =>
  has(getSave().saved, id) || has(getSave().favorites, id);
export { setFeedback, setMemory };

// ------------------------------------------------------------ memories (several per adventure, docs/PHASE6-INTEGRATION.md)
import { useEffect, useState } from "react";
import { addMemory, editMemory, listMemories, repeatsOf, subscribe } from "@/passport/local-store";
import { members } from "@/passport/progress";

export type MemoryEntry = { id: string; adventure: string; text: string; at: number };

/** Adds a written memory. With the library flag on it is a new journal entry; off, it falls back to the single v2 memory. */
export function addMemoryFor(adventure: string, text: string): void {
  if (addMemory(adventure, text) === null) setMemory(adventure, text);
}
/** Edits one memory by its entry id (a legacy mirror entry edits the single v2 memory). */
export function editMemoryEntry(entry: MemoryEntry, text: string): void {
  if (entry.id.startsWith("m-legacy-") || !entry.id.startsWith("m-"))
    setMemory(entry.adventure, text);
  else editMemory(entry.id, text);
}
export function memoryEntries(): MemoryEntry[] {
  const s = getSave();
  const ids = new Set([...members(s.done), ...Object.keys(s.memories)]);
  const out: MemoryEntry[] = [];
  for (const a of ids) for (const m of listMemories(a)) out.push({ ...m, adventure: a });
  return out.sort((a, b) => b.at - a.at);
}
export const repeatCountOf = (id: string): number => repeatsOf(id);

/** Re-reads the memories whenever the local store changes. */
export function useMemoryEntries(): MemoryEntry[] {
  const [, bump] = useState(0);
  useEffect(() => subscribe(() => bump((n) => n + 1)), []);
  return memoryEntries();
}
