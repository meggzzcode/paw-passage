// TIER B: first access by purchase email through the Gumroad Sales API. DISABLED. Not verified against the real account.
// This adapter is bounded and conservative, but nothing in Phase 6 may turn it on. It runs only when BOTH
//   AUTH_PURCHASE_EMAIL_LOOKUP_ENABLED=true  and  GUMROAD_SALES_API_VERIFIED=phase7-verified
// are set (the second is set by the owner only after the procedure in docs/PHASE6-AUTH.md section 6 passed), and a
// GUMROAD_SALES_TOKEN exists. No webhooks or Pings are used. Field names below follow Gumroad's public Sales API docs
// and are UNVERIFIED: Phase 7 must confirm each against real responses before enabling.
import type { Env } from "./config";

export const MAX_PAGES = 5;
export type QualifyingPurchase = { ref: string; licenseKey: string };
export type LookupResult =
  | { status: "found"; purchase: QualifyingPurchase }
  | { status: "none" } // no qualifying purchase
  | { status: "ambiguous" } // more than one distinct qualifying purchase: never choose one arbitrarily, use the key path
  | { status: "unavailable" } // outage, truncated pagination, or an unexpected shape: never grants
  | { status: "disabled" };
export interface PurchaseEmailLookup {
  readonly enabled: boolean;
  find(email: string): Promise<LookupResult>;
}

export const disabledLookup: PurchaseEmailLookup = {
  enabled: false,
  find: async () => ({ status: "disabled" }),
};

export const lookupEnabled = (env: Env): boolean =>
  env.AUTH_PURCHASE_EMAIL_LOOKUP_ENABLED === "true" &&
  env.GUMROAD_SALES_API_VERIFIED === "phase7-verified" &&
  !!env.GUMROAD_SALES_TOKEN &&
  !!env.GUMROAD_PRODUCT_ID;

type Sale = Record<string, unknown>;

/** A sale qualifies only if every check passes. Anything missing or unexpected fails closed. */
export function qualifies(s: Sale, productId: string, email: string): boolean {
  const str = (k: string) => (typeof s[k] === "string" ? (s[k] as string) : "");
  if (str("product_id") !== productId) return false;
  if (str("email").trim().toLowerCase() !== email) return false;
  if (!str("id") || !str("license_key")) return false;
  if (s["refunded"] === true || s["partially_refunded"] === true) return false;
  if (s["chargebacked"] === true || s["disputed"] === true) return false;
  if (s["license_disabled"] === true || s["access_revoked"] === true) return false;
  if (s["test"] === true) return false;
  if (typeof s["price"] !== "number" || (s["price"] as number) <= 0) return false; // complimentary orders do not use this path
  return true;
}

export function createGumroadSalesLookup(opts: {
  env: Env;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): PurchaseEmailLookup {
  if (!lookupEnabled(opts.env)) return disabledLookup;
  const { GUMROAD_SALES_TOKEN: token, GUMROAD_PRODUCT_ID: productId } = opts.env as Required<
    Pick<Env, "GUMROAD_SALES_TOKEN" | "GUMROAD_PRODUCT_ID">
  >;
  const doFetch = opts.fetchImpl ?? fetch;
  return {
    enabled: true,
    async find(email) {
      const found = new Map<string, QualifyingPurchase>();
      let pageKey = "";
      for (let page = 0; page < MAX_PAGES; page++) {
        const u = new URL("https://api.gumroad.com/v2/sales");
        u.searchParams.set("product_id", productId);
        u.searchParams.set("email", email);
        if (pageKey) u.searchParams.set("page_key", pageKey);
        let res: Response;
        try {
          res = await doFetch(u, {
            headers: { authorization: `Bearer ${token}` }, // never in the URL
            signal: AbortSignal.timeout(opts.timeoutMs ?? 6000),
          });
        } catch {
          return { status: "unavailable" };
        }
        if (!res.ok) return { status: "unavailable" };
        let body: { success?: unknown; sales?: unknown; next_page_key?: unknown };
        try {
          body = (await res.json()) as typeof body;
        } catch {
          return { status: "unavailable" };
        }
        if (body.success !== true || !Array.isArray(body.sales)) return { status: "unavailable" };
        for (const s of body.sales as Sale[]) {
          if (s && typeof s === "object" && qualifies(s, productId, email))
            found.set(s["id"] as string, {
              ref: s["id"] as string,
              licenseKey: s["license_key"] as string,
            });
        }
        if (typeof body.next_page_key !== "string" || !body.next_page_key) {
          if (found.size === 0) return { status: "none" };
          // Several sales may share one license (same purchase listed twice) or be distinct purchases.
          const keys = new Set([...found.values()].map((p) => p.licenseKey));
          if (found.size > 1 && keys.size > 1) return { status: "ambiguous" };
          return {
            status: "found",
            purchase: [...found.values()].sort((a, b) => a.ref.localeCompare(b.ref))[0]!,
          };
        }
        pageKey = body.next_page_key;
      }
      return { status: "unavailable" }; // more pages than we are willing to read: refuse rather than guess
    },
  };
}
