// Durable, concurrency-safe counters for authentication email limits. State lives in the customers store (Netlify Blobs),
// so limits hold across function instances and cold starts (unlike the in-memory limiter in limits.ts, which stays as the
// cheap first line). Every change is a compare-and-set on the etag; a lost race re-reads and retries, and exhausting the
// retries DENIES (fail closed). Keys are HMACs, so no email address or IP is stored in readable form.
import { deriveKey, hmac } from "./crypto";
import type { KV } from "./kv";

type Counter = { v: 1; start: number; n: number };
const RETRIES = 10;

const keyFor = (dataKey: string, scope: string, id: string) =>
  `rl/${scope}/${hmac(deriveKey(dataKey, "rate-limit"), `${scope}|${id}`)}`;

/**
 * Counts one hit in a fixed window and says whether it is within `max`. A denied hit is not recorded.
 * Exactly `max` concurrent callers win in a window, however they interleave (CAS), unless contention exhausts retries,
 * in which case the surplus callers are denied rather than allowed.
 */
export async function hit(
  kv: KV,
  dataKey: string,
  now: number,
  scope: string,
  id: string,
  windowMs: number,
  max: number,
): Promise<boolean> {
  const key = keyFor(dataKey, scope, id);
  for (let i = 0; i < RETRIES; i++) {
    const cur = await kv.get(key);
    if (!cur) {
      const w = await kv.create(key, { v: 1, start: now, n: 1 } satisfies Counter);
      if (w.ok) return max >= 1;
      continue;
    }
    const c = cur.value as Counter;
    if (now - c.start >= windowMs) {
      const w = await kv.update(key, { v: 1, start: now, n: 1 } satisfies Counter, cur.etag);
      if (w.ok) return true;
      continue;
    }
    if (c.n >= max) return false;
    const w = await kv.update(key, { ...c, n: c.n + 1 } satisfies Counter, cur.etag);
    if (w.ok) return true;
  }
  return false;
}

/** Gives back one hit (used for the global daily send cap when a send fails, so failures do not burn capacity). */
export async function release(kv: KV, dataKey: string, scope: string, id: string): Promise<void> {
  const key = keyFor(dataKey, scope, id);
  for (let i = 0; i < RETRIES; i++) {
    const cur = await kv.get(key);
    if (!cur) return;
    const c = cur.value as Counter;
    if (c.n <= 0) return;
    if ((await kv.update(key, { ...c, n: c.n - 1 }, cur.etag)).ok) return;
  }
}

/** Plain counter read for monitoring (the owner can also read the `rl/global/...` blob directly). */
export async function peek(kv: KV, dataKey: string, scope: string, id: string): Promise<number> {
  const cur = await kv.get(keyFor(dataKey, scope, id));
  return cur ? (cur.value as Counter).n : 0;
}

export const utcDay = (now: number): string => new Date(now).toISOString().slice(0, 10);
