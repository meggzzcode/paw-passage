// Tier B (Sales API purchase-email lookup) adapter, entitlement policy and copy decision. All fetches are fakes.
import { describe, expect, it } from "vitest";
import { accessCopyFor } from "../server/passport/access-copy";
import { decideAccess, OUTAGE_GRACE_MS } from "../server/passport/entitlement-policy";
import {
  createGumroadSalesLookup,
  lookupEnabled,
  qualifies,
  disabledLookup,
  MAX_PAGES,
} from "../server/passport/purchase-email-lookup";
import { selectEmailTransport } from "../server/passport/email-resend";
import type { Entitlement } from "../server/passport/store";
import { call, tokenFrom, world } from "./auth-helpers";

const ENV = {
  AUTH_PURCHASE_EMAIL_LOOKUP_ENABLED: "true",
  GUMROAD_SALES_API_VERIFIED: "phase7-verified",
  GUMROAD_SALES_TOKEN: "tok",
  GUMROAD_PRODUCT_ID: "prod1",
};
const sale = (o: Record<string, unknown> = {}) => ({
  id: "s1",
  product_id: "prod1",
  email: "Buyer@Example.org",
  license_key: "TEST-VALID-SALE0001",
  price: 2900,
  ...o,
});
const page = (sales: unknown[], next?: string) =>
  new Response(JSON.stringify({ success: true, sales, ...(next ? { next_page_key: next } : {}) }), {
    status: 200,
  });

describe("Tier B adapter (disabled by default)", () => {
  it("is off unless both flags and the token are set", () => {
    expect(lookupEnabled({})).toBe(false);
    expect(lookupEnabled({ ...ENV, GUMROAD_SALES_API_VERIFIED: "" })).toBe(false);
    expect(lookupEnabled({ ...ENV, AUTH_PURCHASE_EMAIL_LOOKUP_ENABLED: "1" })).toBe(false);
    expect(createGumroadSalesLookup({ env: {} })).toBe(disabledLookup);
    expect(lookupEnabled(ENV)).toBe(true);
  });
  it("qualifying rules fail closed", () => {
    expect(qualifies(sale(), "prod1", "buyer@example.org")).toBe(true);
    for (const bad of [
      { product_id: "other" },
      { email: "x@y.org" },
      { refunded: true },
      { partially_refunded: true },
      { chargebacked: true },
      { disputed: true },
      { license_disabled: true },
      { test: true },
      { price: 0 },
      { license_key: "" },
      { price: undefined },
    ])
      expect(qualifies(sale(bad), "prod1", "buyer@example.org")).toBe(false);
  });
  it("one qualifying purchase found; token goes in a header, not the URL", async () => {
    let seen: { url: string; auth: string | null } | null = null;
    const f = (async (u: URL, init: RequestInit) => {
      seen = { url: String(u), auth: new Headers(init.headers).get("authorization") };
      return page([sale(), sale({ id: "s0", refunded: true })]);
    }) as unknown as typeof fetch;
    const r = await createGumroadSalesLookup({ env: ENV, fetchImpl: f }).find("buyer@example.org");
    expect(r).toEqual({
      status: "found",
      purchase: { ref: "s1", licenseKey: "TEST-VALID-SALE0001" },
    });
    expect(seen!.auth).toBe("Bearer tok");
    expect(seen!.url).not.toContain("tok");
  });
  it("pagination is followed, deduplicated and bounded; multiple distinct purchases are ambiguous, not chosen", async () => {
    let n = 0;
    const two = (async () =>
      ++n === 1
        ? page([sale()], "k2")
        : page([
            sale(),
            sale({ id: "s2", license_key: "TEST-VALID-SALE0002" }),
          ])) as unknown as typeof fetch;
    expect(
      (await createGumroadSalesLookup({ env: ENV, fetchImpl: two }).find("buyer@example.org"))
        .status,
    ).toBe("ambiguous");
    let m = 0;
    const endless = (async () => (m++, page([], "more"))) as unknown as typeof fetch;
    expect(
      (await createGumroadSalesLookup({ env: ENV, fetchImpl: endless }).find("buyer@example.org"))
        .status,
    ).toBe("unavailable");
    expect(m).toBe(MAX_PAGES);
  });
  it("none, outage, bad shape", async () => {
    const mk = (r: () => Promise<Response>) =>
      createGumroadSalesLookup({ env: ENV, fetchImpl: r as unknown as typeof fetch }).find(
        "buyer@example.org",
      );
    expect((await mk(async () => page([]))).status).toBe("none");
    expect((await mk(async () => new Response("x", { status: 500 }))).status).toBe("unavailable");
    expect(
      (
        await mk(async () => {
          throw new Error("t");
        })
      ).status,
    ).toBe("unavailable");
    expect((await mk(async () => new Response("{}", { status: 200 }))).status).toBe("unavailable");
  });
  it("when (hypothetically) enabled, first access sends a link only after a qualifying lookup, then verifies independently", async () => {
    const w = world({
      lookup: {
        enabled: true,
        find: async (e) =>
          e === "buyer@example.org"
            ? { status: "found", purchase: { ref: "s1", licenseKey: "TEST-VALID-SALE0001" } }
            : { status: "none" },
      },
    });
    const a = await call(w, "POST", "/api/auth/first-access/request", {
      body: { email: "buyer@example.org" },
    });
    const b = await call(w, "POST", "/api/auth/first-access/request", {
      body: { email: "nobody@example.org" },
    });
    expect(a.json).toEqual(b.json);
    expect(w.mail.outbox).toHaveLength(1);
    const red = await call(w, "POST", "/api/auth/redeem", {
      body: { token: tokenFrom(w.mail.outbox[0]!.text) },
    });
    expect(red.status).toBe(200);
    expect(red.res.headers.get("set-cookie")).toMatch(/pp_session=/);
    expect((await call(w, "GET", "/api/auth/config")).json["firstAccess"]).toBe("email");
  });
});

describe("entitlement policy (pure)", () => {
  const ent = (o: Partial<Entitlement> = {}): Entitlement => ({
    v: 1,
    purchaseRefHash: "h",
    status: "active",
    createdAt: 0,
    lastVerifiedAt: 0,
    ...o,
  });
  it("grace is measured from lastSuccessAt, not lastVerifiedAt, and never extended", () => {
    const e = ent({ lastSuccessAt: 1000, lastVerifiedAt: 1000 + OUTAGE_GRACE_MS * 5 });
    expect(decideAccess(e, 1000 + OUTAGE_GRACE_MS, true)).toMatchObject({
      entitled: true,
      state: "grace",
    });
    expect(decideAccess(e, 1000 + OUTAGE_GRACE_MS + 1, true)).toMatchObject({
      entitled: false,
      state: "verification_unavailable",
    });
    expect(decideAccess(e, 1000 + OUTAGE_GRACE_MS * 9, false).entitled).toBe(true); // no check due, no outage
  });
  it("no grace for any non-active state", () => {
    for (const status of ["refunded", "disputed", "revoked"] as const)
      expect(decideAccess(ent({ status, lastSuccessAt: 0 }), 1, true)).toEqual({
        entitled: false,
        state: status,
      });
  });
});

describe("copy and transport selection", () => {
  it("email-first copy only when enabled AND verified", () => {
    expect(accessCopyFor({ purchaseEmailEnabled: false, purchaseEmailVerified: false }).mode).toBe(
      "purchase_code_first",
    );
    expect(accessCopyFor({ purchaseEmailEnabled: true, purchaseEmailVerified: false }).mode).toBe(
      "purchase_code_first",
    );
    const c = accessCopyFor({ purchaseEmailEnabled: true, purchaseEmailVerified: true });
    expect(c).toMatchObject({
      mode: "email_first",
      primaryAction: "Send my sign-in link",
      secondaryAction: "Have a purchase code instead?",
    });
  });
  it("real Resend only when explicitly enabled and fully configured; mock never in production; no network in selection", () => {
    expect(selectEmailTransport({}, "production").mode).toBe("off");
    expect(
      selectEmailTransport({ RESEND_API_KEY: "k", AUTH_EMAIL_FROM: "a@b.c" }, "production").mode,
    ).toBe("off");
    expect(
      selectEmailTransport(
        { RESEND_API_KEY: "k", AUTH_EMAIL_FROM: "a@b.c", AUTH_EMAIL_ENABLED: "true" },
        "production",
      ).mode,
    ).toBe("resend");
    expect(selectEmailTransport({ AUTH_EMAIL_TRANSPORT: "mock" }, "production").mode).toBe("off");
    expect(selectEmailTransport({ AUTH_EMAIL_TRANSPORT: "mock" }, "dev").mode).toBe("mock");
  });
  it("the Resend adapter sends one JSON POST with idempotency key and maps failures (fake fetch)", async () => {
    const { createResendTransport } = await import("../server/passport/email-resend");
    let req: { url: string; init: RequestInit } | null = null;
    const t = createResendTransport({
      apiKey: "k",
      from: "F <a@b.c>",
      fetchImpl: (async (url: string, init: RequestInit) => {
        req = { url, init };
        return new Response("{}", { status: 200 });
      }) as unknown as typeof fetch,
    });
    expect(
      await t.send({ to: "x@y.org", subject: "s", text: "t", html: "h", idempotencyKey: "ik" }),
    ).toEqual({ ok: true });
    expect(req!.url).toBe("https://api.resend.com/emails");
    expect(new Headers(req!.init.headers).get("idempotency-key")).toBe("ik");
    const bad = createResendTransport({
      apiKey: "k",
      from: "F",
      fetchImpl: (async () => new Response("", { status: 429 })) as unknown as typeof fetch,
    });
    expect(
      await bad.send({ to: "x@y.org", subject: "s", text: "t", html: "h", idempotencyKey: "i" }),
    ).toEqual({ ok: false, retryable: true });
  });
});
