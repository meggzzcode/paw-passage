// Customer records. One record per customer plus a lookup from the purchase hash, both in the customers-<env> store.
// Conflict rule: every write is a compare-and-set on the etag. On a lost race we re-read, re-apply the change on top of
// the fresh record (progress goes through merge() from src/passport/progress.ts) and retry a bounded number of times.
import type { Save } from "../../passport/progress";
import { newCustomerId, stableStringify } from "./crypto";
import { defaultSaveCodec, type SaveCodec } from "./save-codec";
import type { KV } from "./kv";
import { notifKey } from "./push-store";

import type { SaleKind } from "./provider";

export type EntitlementStatus = "active" | "refunded" | "disputed" | "revoked";
export type Entitlement = {
  v: 1;
  purchaseRefHash: string;
  status: EntitlementStatus;
  createdAt: number;
  lastVerifiedAt: number;
  /** AES-GCM sealed license code, needed only to re-verify with the provider. Never returned or logged. */
  codeSealed?: string;
  /**
   * Consecutive "invalid" answers on the daily re-check (optional: older records simply lack it). A wrong product id looks
   * like "invalid" for everyone, so a single answer never revokes; see recordInvalidRecheck. Reset by "valid".
   */
  invalidChecks?: number;
  /** Time of the last SUCCESSFUL ("valid") provider verification. The 72-hour outage grace is measured from here; failed or "invalid" checks never move it. Absent on older records (falls back to lastVerifiedAt). */
  lastSuccessAt?: number;
  /** Verified sale vs complimentary vs test, from the provider's data at activation. Server-side only, for later reporting. */
  saleKind?: SaleKind;
  /** AES-GCM sealed purchase email from the provider's response (trusted), used only to send the email-link proof. */
  purchaseEmailSealed?: string;
  /** When the current run of consecutive "invalid" answers began. Only meaningful while invalidChecks > 0. */
  firstInvalidAt?: number;
};
/** Verified sign-in email. `hash` is the HMAC key of the email index entry; the plain address is never stored here. */
export type EmailLink = {
  hash: string;
  linkedAt: number;
  source: "provider_purchase_email" | "self_declared_verified";
};
export type CustomerRecord = {
  v: 1;
  id: string;
  save: Save;
  entitlement: Entitlement;
  emailLink?: EmailLink;
};

export const MAX_RETRIES = 6;
export class ConflictError extends Error {
  constructor() {
    super("too many write conflicts");
  }
}

const custKey = (id: string) => `customer/${id}`;
const lookupKey = (hash: string) => `purchase/${hash}`;

const sameSave = (a: Save, b: Save) =>
  stableStringify({ ...a, rev: 0 }) === stableStringify({ ...b, rev: 0 });

/**
 * Merge client progress into stored progress. The client can never set the server revision. The codec (save-codec.ts) decides how
 * v2 and v3 records merge; the default is the tolerant reader, which keeps v2 behaviour and never drops unknown fields.
 */
export function mergeProgress(
  stored: Save,
  incoming: Save,
  codec: SaveCodec = defaultSaveCodec,
  now: number = Date.now(),
): { save: Save; changed: boolean } {
  const merged = codec.merge(stored, { ...incoming, rev: 0 }, now);
  if (sameSave(merged, stored)) return { save: stored, changed: false };
  return { save: { ...merged, rev: stored.rev + 1 }, changed: true };
}

export class CustomerStore {
  constructor(
    private kv: KV,
    private now: () => number = Date.now,
    readonly codec: SaveCodec = defaultSaveCodec,
  ) {}

  async get(id: string): Promise<{ rec: CustomerRecord; etag: string } | null> {
    const r = await this.kv.get(custKey(id));
    if (!r) return null;
    const rec = r.value as CustomerRecord;
    // Older records hold a v1 Save: upgrade on read. A v3 record is read through the codec, which never drops a field.
    return { rec: { ...rec, save: this.codec.readStored(rec.save) }, etag: r.etag };
  }

  /** Read-modify-write with bounded retries. `fn` must be pure: it is re-run on the fresh record after a conflict. */
  async mutate(
    id: string,
    fn: (rec: CustomerRecord) => CustomerRecord | null,
  ): Promise<{ rec: CustomerRecord; changed: boolean } | null> {
    for (let i = 0; i < MAX_RETRIES; i++) {
      const cur = await this.get(id);
      if (!cur) return null;
      const next = fn(cur.rec);
      if (!next) return { rec: cur.rec, changed: false };
      const w = await this.kv.update(custKey(id), next, cur.etag);
      if (w.ok) return { rec: next, changed: true };
    }
    throw new ConflictError();
  }

  /**
   * Finds the customer for a purchase or creates one. The same purchase always resolves to the same customer, on any
   * device. Free local progress is merged in, never replaced.
   */
  async activate(
    hash: string,
    codeSealed: string | undefined,
    local: Save | null,
    status: EntitlementStatus,
    extra: { saleKind?: SaleKind; purchaseEmailSealed?: string } = {},
  ): Promise<{ rec: CustomerRecord; created: boolean }> {
    const stamp = (e: Entitlement): Entitlement => ({
      ...e,
      ...(status === "active" ? { lastSuccessAt: this.now() } : {}),
      ...(extra.saleKind ? { saleKind: extra.saleKind } : {}),
      ...(extra.purchaseEmailSealed ? { purchaseEmailSealed: extra.purchaseEmailSealed } : {}),
    });
    for (let i = 0; i < MAX_RETRIES; i++) {
      const found = await this.kv.get(lookupKey(hash));
      if (found) {
        const id = (found.value as { cus: string }).cus;
        const out = await this.mutate(id, (rec) => {
          const m = local
            ? mergeProgress(rec.save, local, this.codec, this.now())
            : { save: rec.save };
          const ent: Entitlement = { ...rec.entitlement, status, lastVerifiedAt: this.now() };
          if (codeSealed) ent.codeSealed = codeSealed;
          return { ...rec, save: m.save, entitlement: stamp(ent) };
        });
        if (out) return { rec: out.rec, created: false };
        // Lookup points at a missing record (partial earlier failure): fall through and repair it below.
        await this.kv.delete(lookupKey(hash));
        continue;
      }
      const id = newCustomerId();
      const t = this.now();
      const base = this.codec.readStored(null);
      const save = local ? mergeProgress(base, local, this.codec, t).save : base;
      const ent: Entitlement = {
        v: 1,
        purchaseRefHash: hash,
        status,
        createdAt: t,
        lastVerifiedAt: t,
      };
      if (codeSealed) ent.codeSealed = codeSealed;
      const rec: CustomerRecord = { v: 1, id, save, entitlement: stamp(ent) };
      const made = await this.kv.create(custKey(id), rec);
      if (!made.ok) continue;
      const link = await this.kv.create(lookupKey(hash), { v: 1, cus: id });
      if (link.ok) return { rec, created: true };
      await this.kv.delete(custKey(id)); // lost the race: another request created this customer first
    }
    throw new ConflictError();
  }

  /** Merge a progress write. Repeating the same write changes nothing (same rev, no write). */
  async applyProgress(id: string, incoming: Save) {
    return this.mutate(id, (rec) => {
      const m = mergeProgress(rec.save, incoming, this.codec, this.now());
      return m.changed ? { ...rec, save: m.save } : null;
    });
  }

  /** Changes entitlement only. Progress is never touched or deleted. */
  async setEntitlement(id: string, patch: Partial<Pick<Entitlement, "status" | "lastVerifiedAt">>) {
    const out = await this.mutate(id, (rec) => ({
      ...rec,
      entitlement: { ...rec.entitlement, ...patch },
    }));
    // Refund, dispute or revoke: push devices, notification preferences and plans go with the entitlement.
    if (out && out.rec.entitlement.status !== "active") await this.kv.delete(notifKey(id));
    return out;
  }

  /** "valid" re-check: stamps the check time and clears any run of "invalid" answers. */
  async recordValidRecheck(id: string) {
    return this.mutate(id, (rec) => {
      const { invalidChecks: _c, firstInvalidAt: _f, ...rest } = rec.entitlement;
      const t = this.now();
      return {
        ...rec,
        entitlement: { ...rest, status: "active", lastVerifiedAt: t, lastSuccessAt: t },
      };
    });
  }

  /**
   * An "invalid" answer on the daily re-check. Counts one more consecutive invalid and stamps the check time (so the
   * re-check stays at most once a day). Revokes only once `needCount` consecutive answers have spanned `needSpanMs`
   * since the first. Concurrency: the decision is made on the freshest record; a record already checked within
   * `minGapMs` is left alone, so two simultaneous requests count once. Nothing but entitlement is touched.
   */
  async recordInvalidRecheck(
    id: string,
    rule: { minGapMs: number; needCount: number; needSpanMs: number },
  ) {
    const out = await this.mutate(id, (rec) => {
      const ent = rec.entitlement;
      const t = this.now();
      if (ent.status !== "active" || t - ent.lastVerifiedAt < rule.minGapMs) return null;
      const prior = ent.invalidChecks ?? 0;
      const first = prior > 0 ? (ent.firstInvalidAt ?? t) : t;
      const count = prior + 1;
      const revoke = count >= rule.needCount && t - first >= rule.needSpanMs;
      return {
        ...rec,
        entitlement: {
          ...ent,
          status: revoke ? "revoked" : "active",
          lastVerifiedAt: t,
          invalidChecks: count,
          firstInvalidAt: first,
        },
      };
    });
    if (out && out.rec.entitlement.status !== "active") await this.kv.delete(notifKey(id));
    return out;
  }

  /** Deletes the customer's progress, the purchase lookup and any push devices, preferences and plans. */
  async remove(id: string): Promise<boolean> {
    await this.kv.delete(notifKey(id));
    const cur = await this.get(id);
    if (!cur) return false;
    await this.kv.delete(lookupKey(cur.rec.entitlement.purchaseRefHash));
    if (cur.rec.emailLink) await this.kv.delete(`email/${cur.rec.emailLink.hash}`);
    await this.kv.delete(custKey(id));
    return true;
  }
}

/** Premium library layout in the premium-<env> store: `index` -> {ids}, `adventure/<id>` -> one adventure. */
export async function readPremium(kv: KV, fallback?: BundledPremium): Promise<unknown[]> {
  const idx = await kv.get("index");
  const ids = (idx?.value as { ids?: string[] } | undefined)?.ids ?? [];
  // The store is the primary source (a later import overrides the bundled files). An empty or absent store falls back to the
  // catalogue bundled with the server function (docs/PREMIUM-IN-REPO.md).
  if (ids.length === 0 && fallback) return [...fallback.adventures];
  const all = await Promise.all(ids.map((id) => kv.get(`adventure/${id}`)));
  return all.filter((x) => x !== null).map((x) => x.value);
}

/** The catalogue bundled with the server function; structurally what the import script stores. */
export type BundledPremium = { adventures: unknown[] };

/** Public, anonymous shape: counts only. No titles, text or ids. */
export type PremiumSummary = { count: number; collections: { slug: string; count: number }[] };

/**
 * Counts PUBLISHED premium adventures from the store's `index` record. The import script writes
 * `items: [{id, status, collections}]` there, so no adventure body is read. An older index with only `ids` falls back
 * to reading each adventure once. Throws when the store cannot be read (the caller maps that to unknown).
 */
export async function premiumSummary(kv: KV, fallback?: BundledPremium): Promise<PremiumSummary> {
  const idx = (await kv.get("index"))?.value as { ids?: unknown; items?: unknown } | undefined;
  let rows: { status?: unknown; collections?: unknown }[] = [];
  const stored = Array.isArray(idx?.items)
    ? idx.items.length
    : Array.isArray(idx?.ids)
      ? idx.ids.length
      : 0;
  if (stored === 0 && fallback) {
    rows = fallback.adventures as typeof rows;
  } else if (Array.isArray(idx?.items)) {
    rows = idx.items as typeof rows;
  } else if (Array.isArray(idx?.ids)) {
    const got = await Promise.all(
      (idx.ids as unknown[])
        .filter((id): id is string => typeof id === "string")
        .map((id) => kv.get(`adventure/${id}`)),
    );
    rows = got.filter((x) => x !== null).map((x) => x.value as (typeof rows)[number]);
  }
  const bySlug = new Map<string, number>();
  let count = 0;
  for (const r of rows) {
    if (!r || r.status !== "published") continue;
    count++;
    const slugs = Array.isArray(r.collections) ? r.collections : [];
    for (const s of new Set(slugs.filter((x): x is string => typeof x === "string")))
      bySlug.set(s, (bySlug.get(s) ?? 0) + 1);
  }
  const collections = [...bySlug.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([slug, n]) => ({ slug, count: n }));
  return { count, collections };
}

export async function findCustomerId(kv: KV, hash: string): Promise<string | null> {
  const f = await kv.get(lookupKey(hash));
  return f ? ((f.value as { cus?: string }).cus ?? null) : null;
}
