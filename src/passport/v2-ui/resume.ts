// "Pick up where you left off": the one adventure this account last opened, in ACCOUNT-SCOPED storage (emptied by the isolation
// purge on sign-out). It holds an adventure id and the version id only, never text. Cleared when that adventure is completed.
import { registerPrivateStore, scopedKey } from "@/passport/isolation";

export const RESUME_KEY = "pp.resume.v2";
export type Resume = { id: string; edition?: string; at: number };
let memory: Resume | null | undefined;
registerPrivateStore(() => {
  memory = undefined;
});

export function readResume(): Resume | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(scopedKey(RESUME_KEY));
    if (!raw) return null;
    const v = JSON.parse(raw) as Resume;
    return typeof v?.id === "string" && /^lib-[a-z0-9-]+$/.test(v.id) && typeof v.at === "number"
      ? v
      : null;
  } catch {
    return memory ?? null;
  }
}
export function writeResume(r: Resume): void {
  memory = r;
  try {
    window.localStorage.setItem(scopedKey(RESUME_KEY), JSON.stringify(r));
  } catch {
    /* kept in memory only */
  }
}
export function clearResume(): void {
  memory = null;
  try {
    window.localStorage.removeItem(scopedKey(RESUME_KEY));
  } catch {
    /* nothing to remove */
  }
}
