// Passwordless sign-in endpoints (Phase 6). Framework-light: returns {status, body, headers, cookies}; api.ts wraps it.
// Security rules: the customer id and entitlement come only from a verified magic-link redemption or the signed cookie;
// the browser never names a customer, a redirect or a destination; every email request answers identically for known and
// unknown addresses; tokens, emails and keys are never logged.
import type { Save } from "../../passport/progress";
import { accessCopyFor, type AccessCopy } from "./access-copy";
import { customerIdForEmail, emailHash, linkEmail, normalizeEmail } from "./account-link";
import { open, purchaseRefHash, seal } from "./crypto";
import { buildAccessEmail, type EmailTransport } from "./email-resend";
import type { KV } from "./kv";
import {
  EMAIL_HOURLY_MAX,
  GLOBAL_DAILY_SEND_CAP,
  IP_HOURLY_MAX,
  RESEND_COOLDOWN_MS,
  issueToken,
  redeemToken,
  type LinkPurpose,
} from "./magic-link";
import { hit, release, utcDay } from "./rate-limit";
import type { CheckoutProvider } from "./provider";
import type { PurchaseEmailLookup } from "./purchase-email-lookup";
import { csrfFor, ownerTagFor, sessionCookie, signSession, type Session } from "./session";
import type { AccessDecision } from "./entitlement-policy";
import type { CustomerRecord, CustomerStore } from "./store";

export type AuthResult = {
  status: number;
  body: Record<string, unknown>;
  headers?: Record<string, string>;
  cookies?: string[];
};
export type AuthCtx = {
  customers: KV;
  store: CustomerStore;
  provider: CheckoutProvider;
  lookup: PurchaseEmailLookup;
  /** null = email sign-in is not available (not configured); the code path still works. */
  transport: EmailTransport | null;
  secret: string;
  dataKey: string;
  now: () => number;
  ip: string | undefined;
  /** Public site origin for emailed links, chosen by the server (never from the request). */
  linkBase: string;
  log: (event: string, fields?: Record<string, string | number | boolean>) => void;
  /** Re-checks the provider when due; same function the rest of the API uses. */
  freshAccess: (rec: CustomerRecord) => Promise<{ rec: CustomerRecord; access: AccessDecision }>;
  sleep?: (ms: number) => Promise<void>;
  body: () => Promise<Record<string, unknown>>;
};

const GENERIC_MS = 400;
export const RETRY_AFTER_SECONDS = RESEND_COOLDOWN_MS / 1000;
/** Fixed, server-chosen post-sign-in destinations. The browser never supplies one. */
const REDIRECT: Record<LinkPurpose, string> = {
  signin: "/passport",
  link: "/passport",
  first_access: "/passport",
};
const CODE_RE = /^[A-Za-z0-9_-]{8,100}$/;

const ok = (body: Record<string, unknown>, extra: Partial<AuthResult> = {}): AuthResult => ({
  status: 200,
  body: { ok: true, ...body },
  ...extra,
});
const no = (
  status: number,
  error: string,
  extra: Record<string, unknown> = {},
  headers?: Record<string, string>,
): AuthResult => ({
  status,
  body: { ok: false, error, ...extra },
  ...(headers ? { headers } : {}),
});

export const authPaths: Record<string, string[]> = {
  "/api/auth/config": ["GET"],
  "/api/auth/signin/request": ["POST"],
  "/api/auth/first-access/request": ["POST"],
  "/api/auth/redeem": ["GET", "POST"],
  "/api/auth/email/link": ["POST"], // needs a session; handled by linkRequest
};

export function authConfig(ctx: Pick<AuthCtx, "lookup" | "transport">): {
  emailSignIn: boolean;
  firstAccess: "email" | "purchase_code";
  copy: AccessCopy;
} {
  const email = ctx.transport !== null;
  const tierB = ctx.lookup.enabled && email;
  return {
    emailSignIn: email,
    firstAccess: tierB ? "email" : "purchase_code",
    copy: accessCopyFor({ purchaseEmailEnabled: ctx.lookup.enabled, purchaseEmailVerified: tierB }),
  };
}

export function createAuthRoutes(ctx: AuthCtx) {
  const sleep = ctx.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const mask = (e: string) => {
    const [l = "", d = ""] = e.split("@");
    return `${l.slice(0, 1)}***@${d}`;
  };

  /** Limits, in order. `generic` outcomes carry no information about whether an address is a customer. */
  async function allowSend(emailH: string): Promise<"ok" | "cooldown" | "limited"> {
    const t = ctx.now();
    const ipId = ctx.ip ?? "unknown";
    if (!(await hit(ctx.customers, ctx.dataKey, t, "ip", ipId, 3_600_000, IP_HOURLY_MAX)))
      return "limited";
    if (
      !(await hit(ctx.customers, ctx.dataKey, t, "email-hour", emailH, 3_600_000, EMAIL_HOURLY_MAX))
    )
      return "limited";
    if (
      !(await hit(ctx.customers, ctx.dataKey, t, "email-cooldown", emailH, RESEND_COOLDOWN_MS, 1))
    )
      return "cooldown";
    return "ok";
  }

  /** Reserves global daily capacity, sends, and gives the capacity back if the send failed. */
  async function sendLink(
    purpose: LinkPurpose,
    to: string,
    tokenRec: Parameters<typeof issueToken>[3],
  ): Promise<"sent" | "capacity" | "failed"> {
    const tr = ctx.transport;
    if (!tr) return "failed";
    const day = utcDay(ctx.now());
    if (
      !(await hit(
        ctx.customers,
        ctx.dataKey,
        ctx.now(),
        "global-day",
        day,
        48 * 3_600_000,
        GLOBAL_DAILY_SEND_CAP,
      ))
    ) {
      ctx.log("auth_email_cap_reached"); // owner-monitored; recovery in docs/PHASE6-AUTH.md section 4
      return "capacity";
    }
    try {
      const token = await issueToken(ctx.customers, ctx.dataKey, ctx.now(), tokenRec);
      const key = `${purpose}-${tokenRec.emailHash.slice(0, 16)}-${Math.floor(ctx.now() / RESEND_COOLDOWN_MS)}`;
      const r = await tr.send(buildAccessEmail(purpose, ctx.linkBase, token, to, key));
      if (r.ok) {
        ctx.log("auth_email_sent", { purpose });
        return "sent";
      }
      ctx.log("auth_email_failed", { purpose, retryable: r.retryable });
    } catch {
      ctx.log("auth_email_failed", { purpose, retryable: true });
    }
    await release(ctx.customers, ctx.dataKey, "global-day", day);
    return "failed";
  }

  const genericSent = (): AuthResult => ok({ sent: true, retryAfterSeconds: RETRY_AFTER_SECONDS });
  const unavailable = (): AuthResult =>
    no(503, "email_sign_in_unavailable", { fallback: "purchase_code" }, { "retry-after": "60" });

  /** Returning customer: "send me a sign-in link". Identical response for known and unknown addresses. */
  async function signinRequest(): Promise<AuthResult> {
    const started = performance.now();
    const pad = async () => {
      const left = GENERIC_MS - (performance.now() - started);
      if (left > 0) await sleep(left);
    };
    const body = await ctx.body();
    const email = normalizeEmail(body["email"]);
    if (!email) return no(400, "invalid_email");
    if (!ctx.transport) return unavailable();
    const h = emailHash(ctx.dataKey, email);
    const gate = await allowSend(h);
    if (gate === "limited") {
      await pad();
      return no(429, "rate_limited", {}, { "retry-after": "60" });
    }
    if (gate === "ok") {
      const cus = await customerIdForEmail(ctx.customers, h);
      const cur = cus ? await ctx.store.get(cus) : null;
      if (cur && cur.rec.emailLink?.hash === h && cur.rec.entitlement.status === "active") {
        const r = await sendLink("signin", email, {
          purpose: "signin",
          emailHash: h,
          cus: cur.rec.id,
        });
        if (r === "capacity") return unavailable(); // independent of the address, so no leak
      }
    }
    await pad();
    return genericSent();
  }

  /** Signed-in customer asks to set up email sign-in. The target email is the provider's purchase email when known. */
  async function linkRequest(session: Session, rec: CustomerRecord): Promise<AuthResult> {
    if (!ctx.transport) return unavailable();
    const body = await ctx.body();
    if (rec.emailLink) return ok({ alreadyLinked: true });
    const supplied = body["email"] === undefined ? null : normalizeEmail(body["email"]);
    if (body["email"] !== undefined && !supplied) return no(400, "invalid_email");
    const sealed = rec.entitlement.purchaseEmailSealed;
    const fromProvider = sealed ? normalizeEmail(open(ctx.dataKey, sealed)) : null;
    let target: string;
    if (fromProvider) {
      // Trusted address from the provider. A different typed address is refused: no arbitrary replacement.
      if (supplied && supplied !== fromProvider) return no(409, "email_must_match_purchase");
      target = fromProvider;
    } else {
      if (!supplied) return no(400, "email_required");
      target = supplied; // provider gave no email: first link only, proven by the link below
    }
    const h = emailHash(ctx.dataKey, target);
    const gate = await allowSend(h);
    if (gate === "limited") return no(429, "rate_limited", {}, { "retry-after": "60" });
    if (gate === "cooldown")
      return ok({
        sent: false,
        reason: "cooldown",
        retryAfterSeconds: RETRY_AFTER_SECONDS,
        maskedEmail: mask(target),
      });
    const r = await sendLink("link", target, { purpose: "link", emailHash: h, cus: session.cus });
    if (r === "capacity") return unavailable();
    if (r === "failed") return no(502, "email_send_failed", {}, { "retry-after": "30" });
    return ok({ sent: true, retryAfterSeconds: RETRY_AFTER_SECONDS, maskedEmail: mask(target) });
  }

  /** Tier B. Off unless the lookup is enabled AND verified (never in Phase 6). */
  async function firstAccessRequest(): Promise<AuthResult> {
    if (!ctx.lookup.enabled) return no(404, "not_available");
    const started = performance.now();
    const body = await ctx.body();
    const email = normalizeEmail(body["email"]);
    if (!email) return no(400, "invalid_email");
    if (!ctx.transport) return unavailable();
    const h = emailHash(ctx.dataKey, email);
    const gate = await allowSend(h);
    if (gate === "limited") return no(429, "rate_limited", {}, { "retry-after": "60" });
    if (gate === "ok") {
      const f = await ctx.lookup.find(email);
      if (f.status === "found") {
        const r = await sendLink("first_access", email, {
          purpose: "first_access",
          emailHash: h,
          codeSealed: seal(ctx.dataKey, f.purchase.licenseKey),
          purchaseRef: f.purchase.ref,
        });
        if (r === "capacity") return unavailable();
      }
    }
    const left = GENERIC_MS - (performance.now() - started);
    if (left > 0) await sleep(left);
    return genericSent();
  }

  async function issueSession(
    rec: CustomerRecord,
    purpose: LinkPurpose,
    local: Save | null,
  ): Promise<AuthResult> {
    let save = rec.save;
    if (local) {
      const out = await ctx.store.applyProgress(rec.id, local);
      if (out) save = out.rec.save;
    }
    const t = ctx.now();
    const { token, exp, sid } = signSession(ctx.secret, rec.id, t);
    ctx.log("auth_session_issued", { purpose });
    return ok(
      {
        entitled: true,
        purpose,
        redirect: REDIRECT[purpose],
        csrf: csrfFor(ctx.secret, { cus: rec.id, sid }),
        owner: ownerTagFor(ctx.secret, rec.id),
        save,
        rev: save.rev,
        expiresAt: exp,
      },
      { cookies: [sessionCookie(token, exp, t)] },
    );
  }

  /**
   * POST only. The emailed page reads the token from the URL fragment, scrubs it from the address bar, and sends it
   * here after one explicit click. A GET (scanner, preview, prefetch) never consumes anything.
   */
  async function redeem(): Promise<AuthResult> {
    const body = await ctx.body();
    const bad = no(400, "invalid_or_expired_link");
    const r = await redeemToken(ctx.customers, ctx.dataKey, ctx.now(), body["token"]);
    if (!r.ok) {
      ctx.log("auth_redeem_rejected", { why: r.why });
      return bad;
    }
    const rec = r.rec;
    let local: Save | null = null;
    if (body["localSave"] !== undefined && body["localSave"] !== null) {
      local = ctx.store.codec.readIncoming(body["localSave"]); // v1, v2 or v3 per codec (never down-converted)
      if (!local) return no(400, "bad_local_save");
    }
    const needActive = (c: CustomerRecord) => c.entitlement.status === "active";

    if (rec.purpose === "signin") {
      const cus = await customerIdForEmail(ctx.customers, rec.emailHash);
      const cur = cus && cus === rec.cus ? await ctx.store.get(cus) : null;
      if (!cur || cur.rec.emailLink?.hash !== rec.emailHash) return bad;
      const fresh = await ctx.freshAccess(cur.rec);
      if (!fresh.access.entitled) return no(403, "not_entitled", { reason: fresh.access.state });
      return await issueSession(fresh.rec, "signin", local);
    }

    if (rec.purpose === "link") {
      const cur = rec.cus ? await ctx.store.get(rec.cus) : null;
      if (!cur || !needActive(cur.rec))
        return no(403, "not_entitled", { reason: cur?.rec.entitlement.status ?? "unknown" });
      const source = cur.rec.entitlement.purchaseEmailSealed
        ? "provider_purchase_email"
        : "self_declared_verified";
      const l = await linkEmail(
        ctx.customers,
        ctx.store,
        cur.rec.id,
        rec.emailHash,
        source,
        ctx.now(),
      );
      if (l.status === "in_use") return no(409, "email_in_use");
      if (l.status === "replace_refused") return no(409, "email_already_linked");
      if (l.status === "no_customer") return bad;
      const fresh = await ctx.store.get(cur.rec.id);
      return await issueSession(fresh!.rec, "link", local);
    }

    // first_access (Tier B): re-verify independently with the provider; the email proof alone grants nothing.
    const code = rec.codeSealed ? open(ctx.dataKey, rec.codeSealed) : null;
    if (!code || !CODE_RE.test(code) || !rec.purchaseRef) return bad;
    const v = await ctx.provider.verify(code);
    if (v.status === "unavailable")
      return no(503, "provider_unavailable", {}, { "retry-after": "30" });
    if (v.status !== "valid") return no(403, v.status === "invalid" ? "invalid_code" : v.status);
    const hash = purchaseRefHash(ctx.dataKey, ctx.provider.name, v.purchaseRef ?? `code:${code}`);
    const { rec: cust } = await ctx.store.activate(hash, seal(ctx.dataKey, code), local, "active", {
      ...(v.saleKind ? { saleKind: v.saleKind } : {}),
      ...(v.purchaseEmail ? { purchaseEmailSealed: seal(ctx.dataKey, v.purchaseEmail) } : {}),
    });
    const l = await linkEmail(
      ctx.customers,
      ctx.store,
      cust.id,
      rec.emailHash,
      "provider_purchase_email",
      ctx.now(),
    );
    if (l.status === "in_use" || l.status === "replace_refused") return no(409, "email_conflict");
    const fresh = await ctx.store.get(cust.id);
    return await issueSession(fresh!.rec, "first_access", null);
  }

  return {
    config: () => ok(authConfig(ctx)),
    signinRequest,
    firstAccessRequest,
    linkRequest,
    redeemGet: (): AuthResult =>
      ok({
        requiresPost: true,
        note: "Open the link from your email in a browser and confirm there.",
      }),
    redeem,
  };
}
