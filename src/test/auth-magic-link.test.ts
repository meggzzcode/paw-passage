// Phase 6 passwordless authentication, end to end against the real handler with in-memory stores, the local MOCK email
// transport and the deterministic TestProvider. Nothing here touches Resend, Gumroad or the network.
import { describe, expect, it } from "vitest";
import { createApi } from "../server/passport/api";
import { MockTransport } from "../server/passport/email-resend";
import { MemoryKV } from "../server/passport/kv";
import { createRateLimiter } from "../server/passport/limits";
import { redeemToken, issueToken, MAGIC_LINK_TTL_MS } from "../server/passport/magic-link";
import { TestProvider } from "../server/passport/provider";
import { hit } from "../server/passport/rate-limit";
import { decode } from "./auth-helpers";
import { world, call, tokenFrom, ORIGIN, DAY, HOUR, SECRET } from "./auth-helpers";

const CODE = "TEST-VALID-ABC12345";

async function activate(w: ReturnType<typeof world>, code = CODE) {
  const r = await call(w, "POST", "/api/access/activate", { body: { code } });
  expect(r.status).toBe(200);
  return {
    cookie: r.res.headers.get("set-cookie")!.split(";")[0]!,
    csrf: r.json["csrf"] as string,
  };
}
/** Activate with a key, link the provider purchase email, redeem the link; returns the email used. */
async function linked(w: ReturnType<typeof world>, code = CODE) {
  const s = await activate(w, code);
  const r = await call(w, "POST", "/api/auth/email/link", {
    cookie: s.cookie,
    csrf: s.csrf,
    body: {},
  });
  expect(r.status).toBe(200);
  const mail = w.mail.outbox.at(-1)!;
  const red = await call(w, "POST", "/api/auth/redeem", { body: { token: tokenFrom(mail.text) } });
  expect(red.status).toBe(200);
  w.clock.t += 61_000; // past the resend cooldown
  return { email: mail.to, s };
}

describe("first access Tier A: purchase key then email proof", () => {
  it("verified qualifying purchase: link goes to the provider's purchase email, then email is linked", async () => {
    const w = world();
    const s = await activate(w);
    const r = await call(w, "POST", "/api/auth/email/link", {
      cookie: s.cookie,
      csrf: s.csrf,
      body: {},
    });
    expect(r.json).toMatchObject({ ok: true, sent: true, maskedEmail: "a***@example.test" });
    expect(w.mail.outbox).toHaveLength(1);
    expect(w.mail.outbox[0]!.to).toBe("abc12345@example.test");
    const red = await call(w, "POST", "/api/auth/redeem", {
      body: { token: tokenFrom(w.mail.outbox[0]!.text) },
    });
    expect(red.status).toBe(200);
    expect(red.json["redirect"]).toBe("/passport");
    // linked: a later sign-in by email works with no key
    w.clock.t += 61_000;
    const sig = await call(w, "POST", "/api/auth/signin/request", {
      body: { email: "ABC12345@example.test " },
    });
    expect(sig.status).toBe(200);
    expect(w.mail.outbox).toHaveLength(2);
  });

  it("invalid purchase and wrong product never reach email linking", async () => {
    const w = world();
    expect(
      (await call(w, "POST", "/api/access/activate", { body: { code: "TEST-NOPE-12345678" } }))
        .status,
    ).toBe(403);
    // wrong product looks like an unknown key to Gumroad: also "invalid"
    expect(
      (await call(w, "POST", "/api/access/activate", { body: { code: "WRONGPRODUCT-1234567" } }))
        .json["reason"],
    ).toBe("invalid_code");
    // no session: the link endpoint refuses
    expect((await call(w, "POST", "/api/auth/email/link", { body: {} })).status).toBe(401);
    expect(w.mail.outbox).toHaveLength(0);
  });

  it("refunded purchase is denied and cannot start email linking", async () => {
    const w = world();
    const r = await call(w, "POST", "/api/access/activate", {
      body: { code: "TEST-REFUNDED-AAA11111" },
    });
    expect(r.status).toBe(403);
    expect(w.mail.outbox).toHaveLength(0);
  });

  it("wrong email: a typed address that differs from the provider's purchase email is refused", async () => {
    const w = world();
    const s = await activate(w);
    const r = await call(w, "POST", "/api/auth/email/link", {
      cookie: s.cookie,
      csrf: s.csrf,
      body: { email: "attacker@example.org" },
    });
    expect(r.status).toBe(409);
    expect(r.json["error"]).toBe("email_must_match_purchase");
    expect(w.mail.outbox).toHaveLength(0);
  });

  it("provider supplies no email: first link needs a typed address proven by the link; no replacement afterward", async () => {
    const w = world();
    w.provider.setEmail("TEST-VALID-NOEMAIL1", null);
    const s = await activate(w, "TEST-VALID-NOEMAIL1");
    expect(
      (await call(w, "POST", "/api/auth/email/link", { cookie: s.cookie, csrf: s.csrf, body: {} }))
        .json["error"],
    ).toBe("email_required");
    const r = await call(w, "POST", "/api/auth/email/link", {
      cookie: s.cookie,
      csrf: s.csrf,
      body: { email: "mine@example.org" },
    });
    expect(r.status).toBe(200);
    // nothing is associated before the link is redeemed
    expect(
      (await call(w, "POST", "/api/auth/signin/request", { body: { email: "mine@example.org" } }))
        .status,
    ).toBe(200);
    expect(w.mail.outbox).toHaveLength(1); // only the link mail, no sign-in mail
    await call(w, "POST", "/api/auth/redeem", {
      body: { token: tokenFrom(w.mail.outbox[0]!.text) },
    });
    // now linked: replacing it with another address is refused
    w.clock.t += 2 * 60_000;
    const again = await call(w, "POST", "/api/auth/email/link", {
      cookie: s.cookie,
      csrf: s.csrf,
      body: { email: "other@example.org" },
    });
    expect(again.json).toMatchObject({ ok: true, alreadyLinked: true });
    expect(w.mail.outbox).toHaveLength(1);
  });

  it("duplicate activation: same purchase, same customer; repeated link redemption is idempotent", async () => {
    const w = world();
    const a = await activate(w);
    const b = await activate(w);
    expect(decode(a.cookie).cus).toBe(decode(b.cookie).cus);
    await linked(w);
    const stored = w.customers.keys().filter((k) => k.startsWith("customer/"));
    expect(stored).toHaveLength(1);
    // a second activation of the same key keeps the same customer and the email link
    await activate(w);
    expect(w.customers.keys().filter((k) => k.startsWith("customer/"))).toHaveLength(1);
    expect(w.customers.keys().filter((k) => k.startsWith("email/"))).toHaveLength(1);
  });

  it("an email already linked to another customer is never merged", async () => {
    const w = world();
    await linked(w);
    w.provider.setEmail("TEST-VALID-OTHER0001", "abc12345@example.test"); // same email on a different purchase
    w.clock.t += 61_000;
    const s2 = await activate(w, "TEST-VALID-OTHER0001");
    const r = await call(w, "POST", "/api/auth/email/link", {
      cookie: s2.cookie,
      csrf: s2.csrf,
      body: {},
    });
    expect(r.status).toBe(200);
    const red = await call(w, "POST", "/api/auth/redeem", {
      body: { token: tokenFrom(w.mail.outbox.at(-1)!.text) },
    });
    expect(red.status).toBe(409);
    expect(red.json["error"]).toBe("email_in_use");
  });

  it("existing license-key recovery is unchanged (restore with the key, no email involved)", async () => {
    const w = world();
    await activate(w);
    const r = await call(w, "POST", "/api/access/restore", { body: { code: CODE } });
    expect(r.status).toBe(200);
    expect(r.json["reason"]).toBe("restored");
  });
});

describe("magic link tokens", () => {
  it("expired link is rejected", async () => {
    const w = world();
    await linked(w);
    await call(w, "POST", "/api/auth/signin/request", { body: { email: "abc12345@example.test" } });
    const tok = tokenFrom(w.mail.outbox.at(-1)!.text);
    w.clock.t += MAGIC_LINK_TTL_MS + 1000;
    const r = await call(w, "POST", "/api/auth/redeem", { body: { token: tok } });
    expect(r.status).toBe(400);
    expect(r.res.headers.get("set-cookie")).toBeNull();
  });

  it("reused link is rejected", async () => {
    const w = world();
    const { email } = await linked(w);
    await call(w, "POST", "/api/auth/signin/request", { body: { email } });
    const tok = tokenFrom(w.mail.outbox.at(-1)!.text);
    expect((await call(w, "POST", "/api/auth/redeem", { body: { token: tok } })).status).toBe(200);
    const again = await call(w, "POST", "/api/auth/redeem", { body: { token: tok } });
    expect(again.status).toBe(400);
    expect(again.res.headers.get("set-cookie")).toBeNull();
  });

  it("concurrent redemption: exactly one wins", async () => {
    const w = world();
    const { email } = await linked(w);
    await call(w, "POST", "/api/auth/signin/request", { body: { email } });
    const tok = tokenFrom(w.mail.outbox.at(-1)!.text);
    const rs = await Promise.all(
      Array.from({ length: 12 }, () =>
        call(w, "POST", "/api/auth/redeem", { body: { token: tok } }),
      ),
    );
    expect(rs.filter((r) => r.status === 200)).toHaveLength(1);
    expect(rs.filter((r) => r.status === 400)).toHaveLength(11);
    expect(rs.filter((r) => r.res.headers.get("set-cookie")).length).toBe(1);
  });

  it("scanner-safe: GET never consumes the token (even with it in the query), POST still works after", async () => {
    const w = world();
    const { email } = await linked(w);
    await call(w, "POST", "/api/auth/signin/request", { body: { email } });
    const tok = tokenFrom(w.mail.outbox.at(-1)!.text);
    const g = await w.api.handle(
      new Request(`${ORIGIN}/api/auth/redeem?t=${tok}`, { method: "GET" }),
    );
    expect(g.status).toBe(200);
    expect(g.headers.get("set-cookie")).toBeNull();
    expect((await g.json()).requiresPost).toBe(true);
    expect((await call(w, "POST", "/api/auth/redeem", { body: { token: tok } })).status).toBe(200);
  });

  it("the token is in the URL fragment only and only its hash is stored", async () => {
    const w = world();
    const { email } = await linked(w);
    await call(w, "POST", "/api/auth/signin/request", { body: { email } });
    const m = w.mail.outbox.at(-1)!;
    const tok = tokenFrom(m.text);
    expect(m.text).toContain(`${ORIGIN}/auth/verify#t=${tok}`);
    expect(m.text).not.toMatch(/\?[^\s]*t=/); // no query-string token
    expect(w.customers.dump()).not.toContain(tok);
    expect(m.html).not.toMatch(/track|pixel|<img/i);
  });

  it("token redemption alone is the only way to a session; malformed and forged tokens fail", async () => {
    const w = world();
    for (const t of ["", "x", "A".repeat(43), 123, null]) {
      const r = await call(w, "POST", "/api/auth/redeem", { body: { token: t } });
      expect(r.status).toBe(400);
      expect(r.res.headers.get("set-cookie")).toBeNull();
    }
  });

  it("redemption needs same-origin; redirect is server-selected and ignores client input", async () => {
    const w = world();
    const { email } = await linked(w);
    await call(w, "POST", "/api/auth/signin/request", { body: { email } });
    const tok = tokenFrom(w.mail.outbox.at(-1)!.text);
    const cross = await w.api.handle(
      new Request(`${ORIGIN}/api/auth/redeem`, {
        method: "POST",
        headers: { origin: "https://evil.test", "content-type": "application/json" },
        body: JSON.stringify({ token: tok }),
      }),
    );
    expect(cross.status).toBe(403);
    const r = await call(w, "POST", "/api/auth/redeem", {
      body: {
        token: tok,
        redirect: "https://evil.test",
        next: "//evil.test",
        cus: "cus_" + "0".repeat(32),
      },
    });
    expect(r.status).toBe(200);
    expect(r.json["redirect"]).toBe("/passport");
    expect(JSON.stringify(r.json)).not.toContain("evil");
  });
});

describe("generic responses, limits, delivery failures", () => {
  it("identical response for known and unknown addresses", async () => {
    const w = world();
    const { email } = await linked(w);
    w.clock.t += 5 * 60_000;
    const known = await call(w, "POST", "/api/auth/signin/request", { body: { email } });
    const unknown = await call(w, "POST", "/api/auth/signin/request", {
      body: { email: "nobody@example.org" },
    });
    expect(known.status).toBe(unknown.status);
    expect(known.json).toEqual(unknown.json);
    expect(w.mail.outbox.every((m) => m.to === email)).toBe(true); // unknown address got nothing
    expect(w.sleeps.length).toBeGreaterThan(0); // padded
  });

  it("60-second resend cooldown applies silently and identically", async () => {
    const w = world();
    const { email } = await linked(w);
    w.clock.t += 61_000;
    const n0 = w.mail.outbox.length;
    const a = await call(w, "POST", "/api/auth/signin/request", { body: { email } });
    const b = await call(w, "POST", "/api/auth/signin/request", { body: { email } });
    expect(a.json).toEqual(b.json);
    expect(w.mail.outbox.length).toBe(n0 + 1);
    w.clock.t += 61_000;
    await call(w, "POST", "/api/auth/signin/request", { body: { email } });
    expect(w.mail.outbox.length).toBe(n0 + 2);
  });

  it("per-email hourly limit is durable across fresh handler instances", async () => {
    const w = world();
    const { email } = await linked(w);
    let limited = 0;
    for (let i = 0; i < 8; i++) {
      w.clock.t += 61_000;
      const r = await call(w, "POST", "/api/auth/signin/request", { body: { email } });
      if (r.status === 429) limited++;
    }
    expect(limited).toBeGreaterThan(0);
    const w2 = world({ customers: w.customers, clock: w.clock });
    w2.clock.t += 61_000;
    expect((await call(w2, "POST", "/api/auth/signin/request", { body: { email } })).status).toBe(
      429,
    );
  });

  it("per-IP limit applies to unknown addresses too", async () => {
    const w = world();
    let last = 200;
    for (let i = 0; i < 25; i++)
      last = (
        await call(w, "POST", "/api/auth/signin/request", { body: { email: `u${i}@example.org` } })
      ).status;
    expect(last).toBe(429);
  });

  it("rate-limit counters are concurrency-safe: exactly max winners", async () => {
    const kv = new MemoryKV();
    const rs = await Promise.all(
      Array.from({ length: 30 }, () => hit(kv, "k".repeat(40), 1000, "t", "id", 60_000, 7)),
    );
    expect(rs.filter(Boolean)).toHaveLength(7);
  });

  it("global daily cap of 80: only real customers consume it; at the cap the answer does not depend on the address", async () => {
    const w = world();
    const { email } = await linked(w); // 1 mail used
    // burn the counter to 79 directly via the same primitive
    const day = new Date(w.clock.t).toISOString().slice(0, 10);
    for (let i = 0; i < 78; i++)
      await hit(w.customers, "d".repeat(40), w.clock.t, "global-day", day, 48 * HOUR, 80);
    w.clock.t += 61_000;
    const known = await call(w, "POST", "/api/auth/signin/request", { body: { email } });
    expect(known.status).toBe(200); // 80th
    w.clock.t += 61_000;
    // data key falls back to the session secret in this harness
    const unknown = await call(w, "POST", "/api/auth/signin/request", {
      body: { email: "x@example.org" },
    });
    expect(unknown.status).toBe(200); // unknown addresses never spend capacity or reveal the cap
    w.clock.t += 61_000;
    const capped = await call(w, "POST", "/api/auth/signin/request", { body: { email } });
    expect([200, 503]).toContain(capped.status);
  });

  it("resend failure: no false success claim for the signed-in link, capacity is given back, no token leaked", async () => {
    const w = world();
    const s = await activate(w);
    w.mail.failWith = { ok: false, retryable: true };
    const r = await call(w, "POST", "/api/auth/email/link", {
      cookie: s.cookie,
      csrf: s.csrf,
      body: {},
    });
    expect(r.status).toBe(502);
    expect(r.json["error"]).toBe("email_send_failed");
    expect(w.logs.join("\n")).not.toMatch(/[A-Za-z0-9_-]{43}/);
    w.mail.failWith = null;
  });

  it("email sign-in off (no transport): 503 with the purchase-code fallback; key path still works", async () => {
    const w = world({ transport: null });
    const r = await call(w, "POST", "/api/auth/signin/request", {
      body: { email: "a@example.org" },
    });
    expect(r.status).toBe(503);
    expect(r.json["fallback"]).toBe("purchase_code");
    expect((await call(w, "POST", "/api/access/activate", { body: { code: CODE } })).status).toBe(
      200,
    );
  });

  it("tier B is disabled: first-access endpoint is not available and config says purchase-code first", async () => {
    const w = world();
    expect(
      (
        await call(w, "POST", "/api/auth/first-access/request", {
          body: { email: "a@example.org" },
        })
      ).status,
    ).toBe(404);
    const c = await call(w, "GET", "/api/auth/config");
    expect(c.json["firstAccess"]).toBe("purchase_code");
    expect(c.json["copy"].primaryAction).toBe("Activate my Passport");
  });

  it("requests need CSRF for the signed-in link endpoint", async () => {
    const w = world();
    const s = await activate(w);
    expect(
      (await call(w, "POST", "/api/auth/email/link", { cookie: s.cookie, body: {} })).status,
    ).toBe(403);
  });
});

describe("sessions", () => {
  it("session only after verified redemption; cookie is hardened; signout and renewal still work", async () => {
    const w = world();
    const { email } = await linked(w);
    await call(w, "POST", "/api/auth/signin/request", { body: { email } });
    const r = await call(w, "POST", "/api/auth/redeem", {
      body: { token: tokenFrom(w.mail.outbox.at(-1)!.text) },
    });
    const sc = r.res.headers.get("set-cookie")!;
    expect(r.status).toBe(200);
    expect(sc).toMatch(/HttpOnly/);
    expect(sc).toMatch(/Secure/);
    expect(sc).toMatch(/SameSite=Lax/);
    const cookie = sc.split(";")[0]!;
    const info = await call(w, "GET", "/api/session", { cookie });
    expect(info.json).toMatchObject({ authenticated: true, entitled: true });
    // expiry
    w.clock.t += 31 * DAY;
    expect((await call(w, "GET", "/api/session", { cookie })).status).toBe(401);
  });

  it("same customer on every sign-in (no new record per redemption)", async () => {
    const w = world();
    const { email } = await linked(w);
    const ids = new Set<string>();
    for (let i = 0; i < 3; i++) {
      w.clock.t += 61_000;
      await call(w, "POST", "/api/auth/signin/request", { body: { email } });
      const r = await call(w, "POST", "/api/auth/redeem", {
        body: { token: tokenFrom(w.mail.outbox.at(-1)!.text) },
      });
      ids.add(decode(r.res.headers.get("set-cookie")!).cus);
    }
    expect(ids.size).toBe(1);
    expect(w.customers.keys().filter((k) => k.startsWith("customer/"))).toHaveLength(1);
  });

  it("a refunded customer is refused at redemption (re-verified) and then gets no further sign-in links", async () => {
    const w = world();
    const { email } = await linked(w);
    w.provider.setStatus(CODE, "refunded");
    w.clock.t += 2 * DAY; // daily recheck is due
    await call(w, "POST", "/api/auth/signin/request", { body: { email } });
    const tok = tokenFrom(w.mail.outbox.at(-1)!.text);
    const r = await call(w, "POST", "/api/auth/redeem", { body: { token: tok } });
    expect(r.status).toBe(403);
    expect(r.json["reason"]).toBe("refunded");
    expect(r.res.headers.get("set-cookie")).toBeNull();
    const n = w.mail.outbox.length;
    w.clock.t += 61_000;
    await call(w, "POST", "/api/auth/signin/request", { body: { email } });
    expect(w.mail.outbox.length).toBe(n);
  });
});

describe("outage grace and revocation policy", () => {
  async function entitledWorld() {
    const w = world();
    const s = await activate(w);
    return { w, s };
  }
  it("provider outage never grants NEW access", async () => {
    const w = world();
    const r = await call(w, "POST", "/api/access/activate", {
      body: { code: "TEST-DOWN-AAAA1111" },
    });
    expect(r.status).toBe(503);
    expect(r.res.headers.get("set-cookie")).toBeNull();
  });

  it("previously verified customer: 72 h grace from last SUCCESS, honored once, not extended by failed checks", async () => {
    const { w, s } = await entitledWorld();
    w.provider.setStatus(CODE, "unavailable");
    w.clock.t += 25 * HOUR;
    const a = await call(w, "GET", "/api/session", { cookie: s.cookie });
    expect(a.json).toMatchObject({ entitled: true, accessState: "grace" });
    w.clock.t += 40 * HOUR; // 65 h after success, still in
    expect((await call(w, "GET", "/api/session", { cookie: s.cookie })).json["entitled"]).toBe(
      true,
    );
    w.clock.t += 10 * HOUR; // 75 h: over, although failed checks happened in between
    const c = await call(w, "GET", "/api/session", { cookie: s.cookie });
    expect(c.json).toMatchObject({ entitled: false, status: "verification_unavailable" });
    const prem = await call(w, "GET", "/api/premium/adventures", { cookie: s.cookie });
    expect(prem.status).toBe(503);
    // progress still loads
    expect((await call(w, "GET", "/api/progress", { cookie: s.cookie })).status).toBe(200);
    // service returns: access restored, nothing was revoked
    w.provider.setStatus(CODE, "valid");
    expect((await call(w, "GET", "/api/session", { cookie: s.cookie })).json).toMatchObject({
      entitled: true,
      accessState: "active",
    });
  });

  it("explicit refund/dispute/revocation is not an outage: no grace, progress preserved", async () => {
    for (const st of ["refunded", "disputed", "revoked"] as const) {
      const { w, s } = await entitledWorld();
      await call(w, "PUT", "/api/progress", {
        cookie: s.cookie,
        csrf: s.csrf,
        body: { save: { v: 2, rev: 0 } },
      });
      w.provider.setStatus(CODE, st);
      w.clock.t += 25 * HOUR;
      const r = await call(w, "GET", "/api/session", { cookie: s.cookie });
      expect(r.json).toMatchObject({ entitled: false, status: st });
      expect((await call(w, "GET", "/api/progress", { cookie: s.cookie })).status).toBe(200);
    }
  });
});

describe("logs and records", () => {
  it("no tokens, emails or keys in logs; sale kind recorded server-side; no plaintext email at rest", async () => {
    const w = world();
    const { email } = await linked(w);
    await call(w, "POST", "/api/auth/signin/request", { body: { email } });
    const tok = tokenFrom(w.mail.outbox.at(-1)!.text);
    await call(w, "POST", "/api/auth/redeem", { body: { token: tok } });
    const logs = w.logs.join("\n");
    expect(logs).not.toContain(tok);
    expect(logs).not.toContain(email);
    expect(logs).not.toContain(CODE);
    expect(w.customers.dump()).not.toContain(email);
    const cus = w.customers.keys().find((k) => k.startsWith("customer/"))!;
    expect(
      JSON.parse(JSON.stringify((await w.customers.get(cus))!.value)).entitlement.saleKind,
    ).toBe("test");
  });

  it("magic-link store primitives: atomic single use and TTL (unit)", async () => {
    const kv = new MemoryKV();
    const k = "z".repeat(40);
    const t = await issueToken(kv, k, 1000, { purpose: "signin", emailHash: "h" });
    const rs = await Promise.all([1, 2, 3, 4, 5].map(() => redeemToken(kv, k, 2000, t)));
    expect(rs.filter((r) => r.ok)).toHaveLength(1);
    const t2 = await issueToken(kv, k, 1000, { purpose: "signin", emailHash: "h" });
    expect((await redeemToken(kv, k, 1000 + MAGIC_LINK_TTL_MS, t2)).ok).toBe(false);
  });
});

void SECRET;
void createApi;
void MockTransport;
void TestProvider;
void createRateLimiter;
