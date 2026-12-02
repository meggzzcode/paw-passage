// Request epochs. Every private fetch captures a token; its result may touch state only while the token is still current. A delayed
// response for account A that arrives after B signed in is dropped, and A's pending upload can never be sent under B's session.
import { getScope } from "./scope";

export type RequestToken = { epoch: number; tag: string | null; signal: AbortSignal };
const inflight = new Set<AbortController>();

export function beginRequest(): RequestToken {
  const c = new AbortController();
  inflight.add(c);
  c.signal.addEventListener("abort", () => inflight.delete(c), { once: true });
  const s = getScope();
  return { epoch: s.epoch, tag: s.tag, signal: c.signal };
}
export function endRequest(t: RequestToken): void {
  for (const c of inflight) if (c.signal === t.signal) inflight.delete(c);
}
export function abortAllInflight(): void {
  for (const c of [...inflight]) c.abort();
  inflight.clear();
}

/** The scope is unchanged AND, when the response names its owner, that owner is the scoped account. */
export function isCurrent(t: RequestToken, responseOwner?: string | null): boolean {
  const s = getScope();
  if (t.tag === null || s.tag === null) return false;
  if (t.epoch !== s.epoch || t.tag !== s.tag) return false;
  return responseOwner === undefined || responseOwner === s.tag;
}
/** Runs `apply` only for a current response; returns whether it ran. */
export function applyIfCurrent(
  t: RequestToken,
  responseOwner: string | null | undefined,
  apply: () => void,
): boolean {
  if (!isCurrent(t, responseOwner)) return false;
  apply();
  return true;
}
/** An upload built for token `t` may be sent only under a session whose owner tag is the same account. */
export const uploadAllowed = (t: RequestToken, sessionOwner: string | null | undefined): boolean =>
  isCurrent(t) && sessionOwner === t.tag;

/** Unsynced work waiting to upload, held per account in memory. `take` yields it only to a session of the SAME account. */
export class Outbox<T> {
  private items = new Map<string, T>();
  put(tag: string, value: T): void {
    this.items.set(tag, value);
  }
  take(sessionOwner: string | null | undefined): T | null {
    if (!sessionOwner) return null;
    return this.items.get(sessionOwner) ?? null;
  }
  clear(tag?: string): void {
    if (tag) this.items.delete(tag);
    else this.items.clear();
  }
}
