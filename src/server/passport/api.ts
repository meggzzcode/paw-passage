// All /api/ endpoints as one framework-light handler: (Request) -> Response. The Netlify Function is a thin wrapper.
// Security rules enforced here: the browser never names a customer (the id comes from the signed cookie only), raw
// license codes are never logged or returned, every response is no-store, state changes need same-origin plus a CSRF header.
import type { Save } from "../../passport/progress";
import { MAX_SAVE_BODY_BYTES } from "../../passport/save-v3/limits";
import { SaveRejectedError, type SaveCodec } from "./save-codec";
import {
  INVALID_REVOKE_COUNT,
  INVALID_REVOKE_SPAN_MS,
  MAX_BODY_BYTES,
  MIN_SECRET_LENGTH,
  REVERIFY_MS,
} from "./config";
import { handlePreviewRequest, PREVIEW_MAX_BODY_CHARS } from "./preview-v2";
import {
  catalogueDetail,
  catalogueList,
  premiumLibrary,
  engineLibrary,
  previewDepsFor,
  type LibraryV2Runtime,
} from "./library-v2";
import { MATCH_MAX_BODY_BYTES, matchProfile, validateMatchBody } from "./match";
import { PREVIEW_INDEX_KEY, parsePreviewIndex, type PreviewIndex } from "./previews";
import { buildSyntheticPreviewIndex, SYNTHETIC_HEADER } from "./synthetic-previews";
import { open, purchaseRefHash, seal } from "./crypto";
import { createNotificationsApi, type NotifEnv } from "./notifications-api";
import { PushConflictError } from "./push-store";
import type { KV } from "./kv";
import { createRateLimiter, type RateLimiter } from "./limits";
import { authPaths, createAuthRoutes, authConfig, type AuthResult } from "./auth-routes";
import { disabledLookup, type PurchaseEmailLookup } from "./purchase-email-lookup";
import type { EmailTransport } from "./email-resend";
import { decideAccess, type AccessDecision } from "./entitlement-policy";
import type { CheckoutProvider } from "./provider";
import { normalizeLicenseKey } from "./provider";
import {
  clearCookie,
  COOKIE,
  csrfFor,
  CSRF_HEADER,
  readCookie,
  sameOrigin,
  ownerTagFor,
  isRevoked,
  renewSession,
  revokeSession,
  sessionCookie,
  signSession,
  verifySession,
  type Session,
} from "./session";
import {
  ConflictError,
  CustomerStore,
  findCustomerId,
  premiumSummary,
  readPremium,
  type CustomerRecord,
  type EntitlementStatus,
} from "./store";

export type ApiDeps = {
  /** How Saves are read and merged (save-codec.ts). Default: the tolerant reader (the N-1 release). */
  saveCodec?: SaveCodec;
  customers: KV;
  premium: KV;
  /**
   * The premium catalogue bundled with the server function (netlify.ts wires it; tests leave it out). The Blobs store stays
   * the primary source: the bundle is used only while the store has no library / no preview index.
   */
  bundled?: { adventures: unknown[]; previewIndex: PreviewIndex | null };
  provider: CheckoutProvider;
  secret: string | undefined;
  /** Key for purchase hashes and sealed codes. Falls back to the session secret. Keep it stable once customers exist. */
  dataKey?: string | undefined;
  now?: () => number;
  ip?: string | undefined;
  accessLimiter: RateLimiter;
  generalLimiter: RateLimiter;
  log?: (event: string, fields?: Record<string, string | number | boolean>) => void;
  /** Push settings from the environment (kill switch and VAPID keys). Absent means notifications are off. */
  notifEnv?: NotifEnv;
  /** Per-customer limit for notification writes. Defaults to a shared in-memory limiter (best effort per instance). */
  notifLimiter?: RateLimiter;
  /**
   * Netlify branch deploys and deploy previews only (set by netlify.ts from syntheticPreviewsEnabled): when the preview
   * store holds no previews index, serve the built-in SYNTHETIC teaser catalogue instead of an empty one.
   */
  syntheticPreviews?: boolean;
  /**
   * The NEW library (server-only runtime data, library-v2.ts). Null or absent: the new endpoints answer 503 and nothing else changes.
   * netlify.ts passes it only when the single cutover flag is on (docs/PHASE6-INTEGRATION.md section 2).
   */
  libraryV2?: LibraryV2Runtime | null;
  /** Passwordless email sign-in (Phase 6). Absent/null means email sign-in is off; the purchase-code path is unaffected. */
  emailTransport?: EmailTransport | null;
  /** Tier B purchase-email lookup. Absent means disabled (the only state in Phase 6). */
  purchaseLookup?: PurchaseEmailLookup;
  /** Public origin used in emailed links. Chosen by the server from the environment, never from the request. */
  linkBase?: string;
  /** Test hook: replaces the constant-time padding delay. */
  sleep?: (ms: number) => Promise<void>;
};

// Module-level so counters survive between requests handled by the same function instance.
const defaultNotifLimiter = createRateLimiter({ windowMs: 60_000, max: 40 });

const CODE_RE = /^[A-Za-z0-9_-]{8,100}$/;
const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Structured log that only ever receives short, non-secret fields. */
export const defaultLog: NonNullable<ApiDeps["log"]> = (event, fields = {}) => {
  console.info(JSON.stringify({ event, ...fields }));
};

function json(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
  cookies: string[] = [],
): Response {
  const h = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    ...headers,
  });
  for (const c of cookies) h.append("set-cookie", c);
  return new Response(JSON.stringify(body), { status, headers: h });
}
const fail = (
  status: number,
  error: string,
  extra: Record<string, unknown> = {},
  h: Record<string, string> = {},
  c: string[] = [],
) => json(status, { ok: false, error, ...extra }, h, c);

class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

async function readBody(req: Request, max = MAX_BODY_BYTES): Promise<Record<string, unknown>> {
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > max) throw new HttpError(413, "payload_too_large");
  const text = await req.text();
  if (Buffer.byteLength(text) > max) throw new HttpError(413, "payload_too_large");
  if (!text) return {};
  try {
    const v = JSON.parse(text) as unknown;
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("not object");
    return v as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "bad_json");
  }
}

export function createApi(deps: ApiDeps) {
  const now = deps.now ?? Date.now;
  const log = deps.log ?? defaultLog;
  const store = new CustomerStore(deps.customers, now, deps.saveCodec);
  const notifLimiter = deps.notifLimiter ?? defaultNotifLimiter;
  const notif = createNotificationsApi({
    customers: deps.customers,
    premium: deps.premium,
    now,
    env: deps.notifEnv ?? {},
  });

  async function handle(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = req.method.toUpperCase();
    const routes: Record<string, string[]> = {
      "/api/session": ["GET"],
      "/api/session/signout": ["POST"],
      "/api/access/activate": ["POST"],
      "/api/access/restore": ["POST"],
      "/api/progress": ["GET", "PUT"],
      "/api/premium/adventures": ["GET"],
      "/api/premium/summary": ["GET"],
      "/api/previews": ["GET"],
      "/api/previews/match": ["POST"],
      "/api/discovery/match": ["POST"],
      "/api/library/catalogue": ["GET"],
      "/api/library/premium": ["GET"],
      "/api/library/engine": ["GET"],
      "/api/account/export": ["POST"],
      "/api/account/delete": ["POST"],
      ...authPaths,
    };
    const allowed = routes[path] ?? notif.methods(path);
    if (!allowed) return fail(404, "not_found");
    if (!allowed.includes(method))
      return fail(405, "method_not_allowed", {}, { allow: allowed.join(", ") });

    // Public and anonymous: counts only, no session needed, so it works even before sign-in.
    if (path === "/api/premium/summary") {
      if (!deps.generalLimiter.allow(`g:${deps.ip ?? "unknown"}`))
        return fail(429, "rate_limited", {}, { "retry-after": "60" });
      return await summary();
    }

    // Public and anonymous: allowlisted preview records and aggregate counts. Never any card text beyond the teaser.
    if (path === "/api/previews" || path === "/api/previews/match") {
      if (!deps.generalLimiter.allow(`g:${deps.ip ?? "unknown"}`))
        return fail(429, "rate_limited", {}, { "retry-after": "60" });
      return path === "/api/previews" ? await previews() : await previewMatch(req);
    }

    // Public and anonymous, stateless: the new engine's preview. Same-origin only, 120/min/IP (general limiter), nothing stored or logged.
    if (path === "/api/discovery/match") {
      if (!deps.generalLimiter.allow(`g:${deps.ip ?? "unknown"}`))
        return fail(429, "rate_limited", {}, { "retry-after": "60" });
      return await discoveryMatch(req);
    }
    // Public: the new library's PUBLIC projection (list, or one card with ?id=). Allow-listed card fields only.
    if (path === "/api/library/catalogue") {
      if (!deps.generalLimiter.allow(`g:${deps.ip ?? "unknown"}`))
        return fail(429, "rate_limited", {}, { "retry-after": "60" });
      return catalogue(req, url);
    }

    // Public and anonymous: whether notifications are on, and the public VAPID key. Nothing about any customer.
    if (path === "/api/push/config") {
      if (!deps.generalLimiter.allow(`g:${deps.ip ?? "unknown"}`))
        return fail(429, "rate_limited", {}, { "retry-after": "60" });
      try {
        const c = await notif.config();
        return json(c.status, c.body);
      } catch {
        return json(200, { enabled: false, publicKey: null });
      }
    }

    if (path === "/api/auth/config") {
      if (!deps.generalLimiter.allow(`g:${deps.ip ?? "unknown"}`))
        return fail(429, "rate_limited", {}, { "retry-after": "60" });
      return fromAuth({
        status: 200,
        body: {
          ok: true,
          ...authConfig({
            lookup: deps.purchaseLookup ?? disabledLookup,
            transport: deps.emailTransport ?? null,
          }),
        },
      });
    }

    const secret = deps.secret;
    if (!secret || secret.length < MIN_SECRET_LENGTH) {
      log("server_misconfigured", { reason: "session_secret" });
      return fail(503, "server_misconfigured");
    }
    const dataKey =
      deps.dataKey && deps.dataKey.length >= MIN_SECRET_LENGTH ? deps.dataKey : secret;

    const isAccess = path.startsWith("/api/access/") || path.startsWith("/api/auth/");
    const limiter = isAccess ? deps.accessLimiter : deps.generalLimiter;
    if (!limiter.allow(`${isAccess ? "a" : "g"}:${deps.ip ?? "unknown"}`))
      return fail(429, "rate_limited", {}, { "retry-after": "60" });

    if (STATE_CHANGING.has(method) && !sameOrigin(req)) return fail(403, "bad_origin");

    try {
      // Anonymous email-auth endpoints (the signed-in link request is handled below, after the session checks).
      if (path.startsWith("/api/auth/") && path !== "/api/auth/email/link") {
        const auth = authFor(req, secret, dataKey, false);
        if (path === "/api/auth/redeem")
          return fromAuth(method === "GET" ? auth.redeemGet() : await auth.redeem());
        if (path === "/api/auth/signin/request") return fromAuth(await auth.signinRequest());
        return fromAuth(await auth.firstAccessRequest());
      }
      if (path.startsWith("/api/access/"))
        return await access(
          req,
          path.endsWith("/restore") ? "restore" : "activate",
          secret,
          dataKey,
        );

      let session = verifySession(secret, readCookie(req.headers.get("cookie"), COOKIE), now());
      // A correctly signed, unexpired cookie is still dead if its session id was signed out: one strong read of the
      // revocation marker in the customers store. If the store cannot be read this throws and the request fails closed.
      if (session && (await isRevoked(deps.customers, secret, session))) session = null;
      // Sign out of THIS device: writes a revocation marker for this session id (so a captured copy of this cookie stops
      // working) and clears the cookie. Other devices have other session ids and stay signed in. Idempotent: with no
      // valid (or an already revoked) session there is nothing to protect, so it still clears whatever cookie arrived
      // and answers ok. With a valid session the CSRF token and same-origin check are required first.
      if (path === "/api/session/signout") {
        if (session) {
          const sent = req.headers.get(CSRF_HEADER) ?? "";
          const want = csrfFor(secret, session);
          if (!sent || sent.length !== want.length || sent !== want) return fail(403, "bad_csrf");
          try {
            await revokeSession(deps.customers, secret, session);
          } catch {
            // Could not record the revocation. The cookie is deliberately NOT cleared: a retry from this browser must
            // still carry a valid session so it can write the marker. Clearing it here would make the retry look like
            // "nothing to sign out" (200) while a captured copy of the cookie stayed valid.
            log("signout_revoke_failed");
            return fail(503, "busy_retry", {}, { "retry-after": "1" });
          }
        }
        return json(200, { ok: true }, {}, [clearCookie()]);
      }
      if (!session)
        return fail(
          401,
          "not_signed_in",
          {},
          {},
          readCookie(req.headers.get("cookie"), COOKIE) ? [clearCookie()] : [],
        );
      if (STATE_CHANGING.has(method)) {
        const sent = req.headers.get(CSRF_HEADER) ?? "";
        const want = csrfFor(secret, session);
        if (!sent || sent.length !== want.length || sent !== want) return fail(403, "bad_csrf");
      }
      const cur = await store.get(session.cus);
      if (!cur) return fail(401, "not_signed_in", {}, {}, [clearCookie()]);

      if (path === "/api/auth/email/link") {
        const f = await freshEntitlement(cur.rec, dataKey);
        if (!f.access.entitled) return fail(403, "not_entitled", { reason: f.access.state });
        return fromAuth(await authFor(req, secret, dataKey, true).linkRequest(session, f.rec));
      }

      if (
        path.startsWith("/api/push/") ||
        path.startsWith("/api/notifications") ||
        path.startsWith("/api/schedule")
      ) {
        // Customers only: an active entitlement, and the customer is always the one named by the cookie.
        const ent = await freshEntitlement(cur.rec, dataKey);
        if (!ent.access.entitled) return fail(403, "not_entitled", { reason: ent.access.state });
        if (STATE_CHANGING.has(method) && !notifLimiter.allow(`n:${session.cus}`))
          return fail(429, "rate_limited", {}, { "retry-after": "60" });
        const r = await notif.handle(path, method, session.cus, dataKey, (max) =>
          readBody(req, max),
        );
        return json(r.status, r.body);
      }

      switch (path) {
        case "/api/session":
          return await sessionInfo(session, cur.rec, secret, dataKey);
        case "/api/progress":
          return method === "GET"
            ? json(200, { ok: true, save: cur.rec.save, rev: cur.rec.save.rev })
            : await putProgress(req, session);
        case "/api/premium/adventures":
          return await premium(session, cur.rec, dataKey);
        case "/api/library/premium":
        case "/api/library/engine":
          return await premiumV2(req, cur.rec, dataKey, path === "/api/library/engine");
        case "/api/account/export":
          return exportData(cur.rec);
        default:
          return await deleteAccount(req, session);
      }
    } catch (e) {
      if (e instanceof HttpError) return fail(e.status, e.code);
      if (e instanceof ConflictError || e instanceof PushConflictError)
        return fail(503, "busy_retry", {}, { "retry-after": "1" });
      log("unhandled_error", { name: e instanceof Error ? e.name : "unknown" }); // message omitted on purpose
      return fail(500, "server_error");
    }
  }

  function fromAuth(r: AuthResult): Response {
    return json(r.status, r.body, r.headers ?? {}, r.cookies ?? []);
  }

  function authFor(req: Request, secret: string, dataKey: string, _signedIn: boolean) {
    return createAuthRoutes({
      customers: deps.customers,
      store,
      provider: deps.provider,
      lookup: deps.purchaseLookup ?? disabledLookup,
      transport: deps.emailTransport ?? null,
      secret,
      dataKey,
      now,
      ip: deps.ip,
      linkBase: deps.linkBase || new URL(req.url).origin,
      log,
      freshAccess: (rec) => freshEntitlement(rec, dataKey),
      ...(deps.sleep ? { sleep: deps.sleep } : {}),
      body: () => readBody(req),
    });
  }

  /** Verifies a code with the provider and maps it to a response. The code itself goes nowhere else. */
  async function access(
    req: Request,
    kind: "activate" | "restore",
    secret: string,
    dataKey: string,
  ) {
    const body = await readBody(req);
    const code = typeof body["code"] === "string" ? normalizeLicenseKey(body["code"]) : "";
    if (!CODE_RE.test(code)) return fail(400, "invalid_code_format");
    let local: Save | null = null;
    if (body["localSave"] !== undefined && body["localSave"] !== null) {
      local = store.codec.readIncoming(body["localSave"]); // v1, v2 or v3 (per codec)
      if (!local) return fail(400, "bad_local_save");
    }

    const v = await deps.provider.verify(code);
    if (v.status === "unavailable") {
      log("access_unavailable", { kind });
      return fail(
        503,
        "provider_unavailable",
        { reason: "provider_unavailable" },
        { "retry-after": "30" },
      );
    }
    // Fall back to hashing the code only if the provider gives no purchase reference.
    const hash = purchaseRefHash(dataKey, deps.provider.name, v.purchaseRef ?? `code:${code}`);

    if (v.status !== "valid") {
      const existing = await findCustomerId(deps.customers, hash);
      if (existing && v.status !== "invalid")
        await store.setEntitlement(existing, {
          status: v.status as EntitlementStatus,
          lastVerifiedAt: now(),
        });
      const reason = v.status === "invalid" ? "invalid_code" : v.status;
      log("access_denied", { kind, reason });
      return fail(403, reason, { reason }, {}, []);
    }

    const { rec, created } = await store.activate(hash, seal(dataKey, code), local, "active", {
      ...(v.saleKind ? { saleKind: v.saleKind } : {}),
      ...(v.purchaseEmail ? { purchaseEmailSealed: seal(dataKey, v.purchaseEmail) } : {}),
    });
    const t = now();
    const { token, exp, sid } = signSession(secret, rec.id, t);
    const reason = created ? "activated" : kind === "restore" ? "restored" : "already_active";
    log("access_granted", { kind, reason });
    return json(
      200,
      {
        ok: true,
        reason,
        entitled: true,
        csrf: csrfFor(secret, { cus: rec.id, sid }),
        owner: ownerTagFor(secret, rec.id),
        save: rec.save,
        rev: rec.save.rev,
      },
      {},
      [sessionCookie(token, exp, t)],
    );
  }

  /**
   * Re-checks with the provider at most once per 24h (when due). Returns the freshest record plus the access decision.
   * Outage policy (entitlement-policy.ts): an unreachable provider changes no stored state; the customer keeps access
   * for up to 72 h after the last SUCCESSFUL verification, then pauses (never revoked by an outage).
   */
  async function freshEntitlement(
    rec: CustomerRecord,
    dataKey: string,
  ): Promise<{ rec: CustomerRecord; access: AccessDecision }> {
    const ent = rec.entitlement;
    const done = (r: CustomerRecord, outage = false) => ({
      rec: r,
      access: decideAccess(r.entitlement, now(), outage),
    });
    if (ent.status !== "active" || now() - ent.lastVerifiedAt < REVERIFY_MS) return done(rec);
    const code = ent.codeSealed ? open(dataKey, ent.codeSealed) : null;
    if (!code) return done(rec);
    const v = await deps.provider.verify(code);
    if (v.status === "unavailable") return done(rec, true);
    // "invalid" on a RE-check: Gumroad answers the same for a wrong product id as for an unknown key, so one answer never
    // revokes. Count consecutive answers (valid resets, unavailable changes nothing) and revoke after
    // INVALID_REVOKE_COUNT of them spanning INVALID_REVOKE_SPAN_MS. The log line carries no code.
    if (v.status === "invalid") {
      const out = await store.recordInvalidRecheck(rec.id, {
        minGapMs: REVERIFY_MS,
        needCount: INVALID_REVOKE_COUNT,
        needSpanMs: INVALID_REVOKE_SPAN_MS,
      });
      const cur = out?.rec ?? rec;
      log("entitlement_recheck_invalid", { count: cur.entitlement.invalidChecks ?? 0 });
      if (out?.changed && cur.entitlement.status !== "active")
        log("entitlement_revoked", { reason: "invalid" });
      return done(cur);
    }
    if (v.status === "valid") return done((await store.recordValidRecheck(rec.id))?.rec ?? rec);
    const status: EntitlementStatus = v.status;
    log("entitlement_revoked", { reason: status });
    const out = await store.setEntitlement(rec.id, { status, lastVerifiedAt: now() });
    return done(out?.rec ?? rec);
  }

  async function sessionInfo(
    session: Session,
    rec0: CustomerRecord,
    secret: string,
    dataKey: string,
  ) {
    const fe = await freshEntitlement(rec0, dataKey);
    const rec = fe.rec;
    const active = fe.access.entitled;
    // Sliding renewal: only for a signed-in, not-revoked (checked in handle) customer whose entitlement is still active
    // after the fresh provider check, and only when due. Same sid, so a sign-out marker still covers the new cookie.
    // One extra strong read of the marker right before issuing, so a sign-out that landed while this request ran is
    // not undone by a late Set-Cookie. Any failure here just skips renewal (the current cookie is still valid).
    let renewed: { token: string; exp: number } | null = null;
    if (active) {
      const due = renewSession(secret, session, now());
      if (due) {
        try {
          if (!(await isRevoked(deps.customers, secret, session))) renewed = due;
        } catch {
          log("session_renew_skipped");
        }
      }
    }
    return json(
      200,
      {
        ok: true,
        authenticated: true,
        entitled: active,
        status:
          fe.access.state === "verification_unavailable" ? fe.access.state : rec.entitlement.status,
        accessState: fe.access.state,
        ...(fe.access.graceEndsAt ? { graceEndsAt: fe.access.graceEndsAt } : {}),
        csrf: csrfFor(secret, session),
        owner: ownerTagFor(secret, session.cus),
        expiresAt: renewed ? renewed.exp : session.exp,
      },
      {},
      renewed ? [sessionCookie(renewed.token, renewed.exp, now())] : [],
    );
  }

  async function putProgress(req: Request, session: Session) {
    const body = await readBody(req, MAX_SAVE_BODY_BYTES); // any id or customer field in the body is ignored: only the cookie names the customer
    const incoming = store.codec.readIncoming(body["save"]); // v1/v2 always; v3 per codec (never down-converted, never field-dropping)
    if (!incoming)
      return fail(400, "bad_save", { detail: store.codec.invalidReason(body["save"]) });
    const baseRev = typeof body["baseRev"] === "number" ? body["baseRev"] : -1;
    let out;
    try {
      out = await store.applyProgress(session.cus, incoming);
    } catch (e) {
      // The merged record would break a size limit: nothing is stored and nothing is dropped; the client keeps its copy.
      if (e instanceof SaveRejectedError) return fail(413, "record_full", { detail: e.reason });
      throw e;
    }
    if (!out) return fail(401, "not_signed_in", {}, {}, [clearCookie()]);
    return json(200, {
      ok: true,
      save: out.rec.save,
      rev: out.rec.save.rev,
      changed: out.changed,
      stale: baseRev !== out.rec.save.rev - (out.changed ? 1 : 0),
    });
  }

  async function premium(_s: Session, rec0: CustomerRecord, dataKey: string) {
    const fe = await freshEntitlement(rec0, dataKey);
    if (fe.access.state === "verification_unavailable")
      return fail(
        503,
        "verification_unavailable",
        { reason: "verification_unavailable", graceEndedAt: fe.access.graceEndsAt },
        { "retry-after": "300" },
      );
    if (!fe.access.entitled) return fail(403, "not_entitled", { reason: fe.access.state });
    return json(200, { ok: true, adventures: await readPremium(deps.premium, deps.bundled) });
  }

  /** POST /api/discovery/match. Body is a strict ProfileV2 request, at most 4096 characters; never logged, never stored. */
  async function discoveryMatch(req: Request) {
    if (!sameOrigin(req)) return fail(403, "bad_origin");
    if (!deps.libraryV2) return fail(503, "previews_unavailable", {}, { "retry-after": "60" });
    let text: string;
    try {
      const len = Number(req.headers.get("content-length") ?? "0");
      if (len > PREVIEW_MAX_BODY_CHARS * 4) return fail(413, "too_large");
      text = await req.text();
    } catch {
      return fail(400, "bad_request");
    }
    if (text.length > PREVIEW_MAX_BODY_CHARS) return fail(413, "too_large");
    const r = handlePreviewRequest(text, previewDepsFor(deps.libraryV2, now()));
    return json(r.status, r.body, r.status === 503 ? { "retry-after": "60" } : {});
  }

  function catalogue(req: Request, url: URL) {
    if (!deps.libraryV2) return fail(503, "library_unavailable", {}, { "retry-after": "60" });
    const id = url.searchParams.get("id");
    if (id !== null) {
      const card = /^lib-[a-z0-9-]{1,100}$/.test(id) ? catalogueDetail(deps.libraryV2, id) : null;
      if (!card) return fail(404, "not_found");
      return json(200, { ok: true, card }, { "cache-control": "public, max-age=300" });
    }
    const l = catalogueList(deps.libraryV2);
    if (req.headers.get("if-none-match") === l.etag)
      return new Response(null, {
        status: 304,
        headers: { etag: l.etag, "cache-control": "public, max-age=300" },
      });
    return new Response(l.text, {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "public, max-age=300",
        etag: l.etag,
        "x-content-type-options": "nosniff",
      },
    });
  }

  /** Entitled only (same checks as premium()); `engineOnly` serves the engine facts (no instructions) instead. ETag for in-memory revalidation; never publicly cacheable. */
  async function premiumV2(
    req: Request,
    rec0: CustomerRecord,
    dataKey: string,
    engineOnly = false,
  ) {
    const fe = await freshEntitlement(rec0, dataKey);
    if (fe.access.state === "verification_unavailable")
      return fail(
        503,
        "verification_unavailable",
        { reason: "verification_unavailable", graceEndedAt: fe.access.graceEndsAt },
        { "retry-after": "300" },
      );
    if (!fe.access.entitled) return fail(403, "not_entitled", { reason: fe.access.state });
    if (!deps.libraryV2) return fail(503, "library_unavailable", {}, { "retry-after": "60" });
    const p = engineOnly ? engineLibrary(deps.libraryV2) : premiumLibrary(deps.libraryV2);
    const base = {
      "cache-control": "private, no-store",
      etag: p.etag,
      vary: "cookie",
      "x-content-type-options": "nosniff",
    };
    if (req.headers.get("if-none-match") === p.etag)
      return new Response(null, { status: 304, headers: base });
    return new Response(p.text, {
      status: 200,
      headers: { ...base, "content-type": "application/json; charset=utf-8" },
    });
  }

  /** Cacheable for 10 minutes. An unreadable store is a 503 the client treats as "unknown"; an empty one is zero. */
  async function summary() {
    try {
      const s = await premiumSummary(deps.premium, deps.bundled);
      return json(200, { ok: true, ...s }, { "cache-control": "public, max-age=600" });
    } catch {
      log("summary_unavailable");
      return fail(503, "summary_unavailable", {}, { "retry-after": "60" });
    }
  }

  /** The stored index, or (preview contexts only, and only when none is stored) the synthetic one. */
  async function readPreviewStore() {
    const stored = parsePreviewIndex((await deps.premium.get(PREVIEW_INDEX_KEY))?.value);
    if (stored) return { index: stored, synthetic: false };
    if (deps.bundled?.previewIndex) return { index: deps.bundled.previewIndex, synthetic: false };
    if (deps.syntheticPreviews !== true) return { index: stored, synthetic: false };
    return { index: buildSyntheticPreviewIndex(), synthetic: true };
  }

  /** Cacheable for 5 minutes. No store (or an empty one) is an honest empty answer, not an error. */
  async function previews() {
    try {
      const { index: idx, synthetic } = await readPreviewStore();
      const body = idx
        ? { items: idx.items, total: idx.total, collections: idx.collections }
        : { items: [], total: 0, collections: 0 };
      return json(200, body, {
        "cache-control": "public, max-age=300",
        ...(synthetic ? { [SYNTHETIC_HEADER]: "1" } : {}),
      });
    } catch {
      log("previews_unavailable");
      return fail(503, "previews_unavailable", {}, { "retry-after": "60" });
    }
  }

  /** The body (an optional dog profile) is validated and never logged. Not cacheable. */
  async function previewMatch(req: Request) {
    if (!sameOrigin(req)) return fail(403, "bad_origin");
    try {
      const parsed = validateMatchBody(await readBody(req, MATCH_MAX_BODY_BYTES));
      if (!parsed) return fail(400, "bad_profile");
      const { index, synthetic } = await readPreviewStore();
      return json(
        200,
        matchProfile(index, parsed.dog, parsed.owner),
        synthetic ? { [SYNTHETIC_HEADER]: "1" } : {},
      );
    } catch (e) {
      if (e instanceof HttpError) return fail(e.status, e.code);
      log("previews_unavailable");
      return fail(503, "previews_unavailable", {}, { "retry-after": "60" });
    }
  }

  function exportData(rec: CustomerRecord) {
    return json(
      200,
      { exportedAt: now(), progress: rec.save, entitlementStatus: rec.entitlement.status },
      { "content-disposition": 'attachment; filename="paws-passage-progress.json"' },
    );
  }

  async function deleteAccount(req: Request, session: Session) {
    const body = await readBody(req);
    if (body["confirm"] !== "DELETE") return fail(400, "confirmation_required");
    await store.remove(session.cus);
    log("account_deleted");
    return json(200, { ok: true, deleted: true }, {}, [clearCookie()]);
  }

  return { handle };
}
