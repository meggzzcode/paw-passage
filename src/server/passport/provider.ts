// Checkout provider interface. The rest of the server only knows this interface, never Gumroad.
// A provider NEVER logs, returns or builds a URL from the raw license code.
import type { DeployContext, Env } from "./config";

export type VerifyStatus =
  "valid" | "invalid" | "refunded" | "disputed" | "revoked" | "unavailable";
/** How the sale is classified, recorded server-side for later reporting only (never sent to analytics here). */
export type SaleKind = "verified_sale" | "complimentary" | "test" | "unclassified";
export type VerifyResult = {
  status: VerifyStatus;
  purchaseRef?: string;
  /** Purchase email taken from the provider's own response (trusted). Never from the client. Absent when not supplied. */
  purchaseEmail?: string;
  saleKind?: SaleKind;
};
export interface CheckoutProvider {
  readonly name: string;
  verify(code: string): Promise<VerifyResult>;
}

export const GUMROAD_VERIFY_URL = "https://api.gumroad.com/v2/licenses/verify";

/**
 * Makes a pasted purchase code forgiving without changing what Gumroad would accept: strips spaces, line breaks,
 * zero-width characters and wrapping quotes or brackets, turns typographic dashes into "-", and, ONLY for the documented
 * Gumroad shape (four groups of eight hex digits), restores the canonical upper-case form with dashes. Anything else is
 * passed through trimmed, so an unusual key (for example an imported customer's) is never altered. Never logs the code.
 */
export function normalizeLicenseKey(raw: string): string {
  const cleaned = raw
    .replace(/[\s\u200b-\u200f\u2060\ufeff]+/g, "")
    .replace(/^["'`\u2018\u2019\u201c\u201d<([{]+|["'`\u2018\u2019\u201c\u201d>)\]}.,;:]+$/g, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-");
  const m = /^([0-9a-f]{8})-?([0-9a-f]{8})-?([0-9a-f]{8})-?([0-9a-f]{8})$/i.exec(cleaned);
  return m ? m.slice(1).join("-").toUpperCase() : cleaned;
}

/**
 * Gumroad adapter. CONFIRMED against Gumroad's own source and help center on 2026-11-28 (details, URLs and what is
 * still unverified: docs/GUMROAD-SETUP.md, section 1):
 * - POST https://api.gumroad.com/v2/licenses/verify, form fields product_id, license_key, increment_uses_count ("false" is honoured).
 *   product_id (not product_permalink) is REQUIRED for products created after 2023-01-09; without it Gumroad answers HTTP 500.
 * - 200 {success:true, uses, purchase:{id, sale_id, refunded, chargebacked, disputed, dispute_won, ...}}.
 * - Every failure is HTTP 404 {success:false, message}: "That license does not exist for the provided product." (unknown
 *   key OR wrong product_id: Gumroad cannot tell them apart), "This license key has been disabled." (Gumroad disables the
 *   key itself on a FULL refund, so a refund normally arrives as this 404, not as refunded:true), "Access to the purchase
 *   associated with this license has expired." (access revoked by the seller).
 * - 400 only for non-string parameters, 429 JSON when throttled, 5xx on a Gumroad fault.
 * - There is no license_disabled field in the verify response (it exists on sales pings only); it is still honoured if present.
 * STILL UNVERIFIED without a real account: the live rate limit for this endpoint and whether a seller test purchase creates a key.
 */
export function createGumroadProvider(opts: {
  productId: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): CheckoutProvider {
  const doFetch = opts.fetchImpl ?? fetch;
  return {
    name: "gumroad",
    async verify(code: string): Promise<VerifyResult> {
      let res: Response;
      try {
        res = await doFetch(GUMROAD_VERIFY_URL, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          // The code travels only in the POST body, never in a URL.
          body: new URLSearchParams({
            product_id: opts.productId,
            license_key: normalizeLicenseKey(code),
            increment_uses_count: "false", // do not burn a "use" on every check
          }).toString(),
          signal: AbortSignal.timeout(opts.timeoutMs ?? 6000),
        });
      } catch {
        return { status: "unavailable" }; // network error or timeout: never grant or revoke
      }
      if (res.status >= 500 || res.status === 429) return { status: "unavailable" };
      let body: unknown;
      try {
        body = await res.json();
      } catch {
        return { status: "unavailable" };
      }
      if (!body || typeof body !== "object") return { status: "unavailable" };
      const b = body as {
        success?: unknown;
        message?: unknown;
        purchase?: Record<string, unknown>;
      };
      if (b.success !== true) {
        // Gumroad answers every refusal with HTTP 404. Any other status is something we did not expect (a changed API,
        // a bad parameter, a block): never grant, never revoke, say "unavailable".
        if (res.status !== 404) return { status: "unavailable" };
        const msg = typeof b.message === "string" ? b.message : "";
        if (/disabled/i.test(msg) || /access to the purchase.*expired/i.test(msg))
          return { status: "revoked" };
        return { status: "invalid" };
      }
      const p = b.purchase ?? {};
      const ref = p["id"] ?? p["sale_id"];
      const pe = p["email"] ?? b.purchase?.["purchase_email"];
      const price = p["price"];
      const saleKind: SaleKind =
        p["test"] === true
          ? "test"
          : typeof price === "number"
            ? price > 0
              ? "verified_sale"
              : "complimentary"
            : "unclassified";
      const out = (status: VerifyStatus): VerifyResult => ({
        status,
        saleKind,
        ...(typeof ref === "string" && ref ? { purchaseRef: ref } : {}),
        ...(typeof pe === "string" && pe.includes("@") ? { purchaseEmail: pe } : {}),
      });
      if (p["refunded"] === true) return out("refunded");
      if (p["chargebacked"] === true || (p["disputed"] === true && p["dispute_won"] !== true))
        return out("disputed");
      if (p["license_disabled"] === true) return out("revoked");
      return out("valid");
    },
  };
}

/** Contexts where a fake provider may exist. Anything else, including a missing context, is treated as production. */
const TEST_SAFE_CONTEXTS = ["dev", "deploy-preview", "branch-deploy"];

/** Deterministic provider for tests and previews. Codes: TEST-VALID-x, TEST-REFUNDED-x, TEST-DISPUTED-x, TEST-REVOKED-x, TEST-DOWN-x. */
export class TestProvider implements CheckoutProvider {
  readonly name = "test";
  private overrides = new Map<string, VerifyStatus>();
  private emails = new Map<string, string | null>();
  /** Test helper: the purchase email the "provider" reports for a code (null = provider supplies none). */
  setEmail(code: string, email: string | null): void {
    this.emails.set(code, email);
  }
  constructor(env: Env, deployContext: DeployContext) {
    if (
      env.PP_ALLOW_TEST_PROVIDER !== "1" ||
      !deployContext ||
      !TEST_SAFE_CONTEXTS.includes(deployContext)
    )
      throw new Error("TestProvider is not allowed in this environment");
  }
  /** Lets a test flip a code's state to simulate a later refund. */
  setStatus(code: string, status: VerifyStatus): void {
    this.overrides.set(code, status);
  }
  async verify(code: string): Promise<VerifyResult> {
    const forced = this.overrides.get(code);
    const m = /^TEST-(VALID|REFUNDED|DISPUTED|REVOKED|DOWN)-([A-Z0-9]{1,40})$/.exec(code);
    if (!m && !forced) return { status: "invalid" };
    const kind = m?.[1] ?? "VALID";
    const ref = `test-${m?.[2] ?? code}`;
    const status: VerifyStatus =
      forced ??
      (kind === "VALID"
        ? "valid"
        : kind === "REFUNDED"
          ? "refunded"
          : kind === "DISPUTED"
            ? "disputed"
            : kind === "REVOKED"
              ? "revoked"
              : "unavailable");
    if (status === "unavailable" || status === "invalid") return { status };
    const email = this.emails.has(code)
      ? this.emails.get(code)
      : `${(m?.[2] ?? "x").toLowerCase()}@example.test`;
    return {
      status,
      purchaseRef: ref,
      saleKind: "test",
      ...(email ? { purchaseEmail: email } : {}),
    };
  }
}

/** Picks the provider from the environment. No product id and no test flag means "unavailable" (never a silent grant). */
export function selectProvider(env: Env, deployContext: DeployContext): CheckoutProvider {
  if (env.PP_ALLOW_TEST_PROVIDER === "1") {
    try {
      return new TestProvider(env, deployContext);
    } catch {
      // Flag set in production: ignore it and fall through to the real provider.
    }
  }
  if (env.GUMROAD_PRODUCT_ID) return createGumroadProvider({ productId: env.GUMROAD_PRODUCT_ID });
  return { name: "unconfigured", verify: async () => ({ status: "unavailable" }) };
}
