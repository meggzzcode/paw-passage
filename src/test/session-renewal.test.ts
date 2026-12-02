// Sliding session renewal (30 days, renewed on use, absolute ceiling of 180 days since the purchase code was last
// entered). Runs the real handler with in-memory stores; nothing touches a real provider.
import { describe, expect, it } from "vitest";
import { syntheticPremium } from "../passport/fixtures/premium.synthetic";
import { createApi } from "../server/passport/api";
import { deriveKey, hmac } from "../server/passport/crypto";
import { MemoryKV } from "../server/passport/kv";
import { createRateLimiter } from "../server/passport/limits";
import { TestProvider } from "../server/passport/provider";
import {
  csrfFor,
  renewSession,
  SESSION_MAX_DAYS,
  signSession,
  verifySession,
} from "../server/passport/session";

const ORIGIN = "https://pawsandpassage.test";
const SECRET = "s".repeat(48);
const DAY = 86_400_000;
const CODE = "TEST-VALID-RENEW1234";

function world() {
  const customers = new MemoryKV();
  const premium = new MemoryKV();
  void premium.put("index", { ids: syntheticPremium.map((a) => a.id) });
  for (const a of syntheticPremium) void premium.put(`adventure/${a.id}`, a);
  const provider = new TestProvider({ PP_ALLOW_TEST_PROVIDER: "1" }, "dev");
  const clock = { t: 1_800_000_000_000 };
  const api = createApi({
    customers,
    premium,
    provider,
    secret: SECRET,
    now: () => clock.t,
    ip: "9.9.9.9",
    accessLimiter: createRateLimiter({ windowMs: 60_000, max: 1000 }),
    generalLimiter: createRateLimiter({ windowMs: 60_000, max: 1000 }),
    log: () => undefined,
  });
  return { api, customers, provider, clock };
}
type W = ReturnType<typeof world>;

async function call(
  w: W,
  method: string,
  path: string,
  o: { cookie?: string; csrf?: string; body?: unknown } = {},
) {
  const headers: Record<string, string> = { "content-type": "application/json", origin: ORIGIN };
  if (o.cookie) headers["cookie"] = o.cookie;
  if (o.csrf) headers["x-pp-csrf"] = o.csrf;
  const init: RequestInit = { method, headers };
  if (method !== "GET") init.body = JSON.stringify(o.body ?? {});
  const res = await w.api.handle(new Request(`${ORIGIN}${path}`, init));
  const text = await res.text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { res, status: res.status, json: (text ? JSON.parse(text) : {}) as Record<string, any> };
}
const setCookie = (r: { res: Response }) => r.res.headers.get("set-cookie");
const pair = (sc: string) => sc.split(";")[0]!;
const decode = (cookie: string) =>
  JSON.parse(Buffer.from(cookie.split("=")[1]!.split(".")[0]!, "base64url").toString()) as {
    cus: string;
    sid: string;
    exp: number;
    iat?: number;
  };

async function signIn(w: W) {
  const r = await call(w, "POST", "/api/access/activate", { body: { code: CODE } });
  return { cookie: pair(setCookie(r)!), csrf: r.json["csrf"] as string, sc: setCookie(r)! };
}
/** A correctly signed cookie with chosen timing (as an older or aged deploy would have issued). */
function forge(cus: string, sid: string, exp: number, iat?: number) {
  const body = JSON.stringify({ v: 2, cus, exp, sid, ...(iat === undefined ? {} : { iat }) });
  const payload = Buffer.from(body).toString("base64url");
  return `pp_session=${payload}.${hmac(deriveKey(SECRET, "session"), payload)}`;
}

describe("sliding renewal", () => {
  it("sign-in cookie carries iat, HttpOnly/Secure/Lax and a 30-day Max-Age", async () => {
    const w = world();
    const s = await signIn(w);
    expect(s.sc).toMatch(/HttpOnly/);
    expect(s.sc).toMatch(/Secure/);
    expect(s.sc).toMatch(/SameSite=Lax/);
    expect(s.sc).toContain(`Max-Age=${30 * 86400}`);
    expect(decode(s.cookie).iat).toBe(w.clock.t);
  });

  it("does not renew while at least half the life remains, and renews (same sid, new exp, same iat) once under half", async () => {
    const w = world();
    const t0 = w.clock.t;
    const s = await signIn(w);
    const first = decode(s.cookie);
    w.clock.t = t0 + 14 * DAY; // 16 days left
    const early = await call(w, "GET", "/api/session", { cookie: s.cookie });
    expect(early.status).toBe(200);
    expect(setCookie(early)).toBeNull();
    expect(early.json["expiresAt"]).toBe(first.exp);

    w.clock.t = t0 + 16 * DAY; // 14 days left
    const due = await call(w, "GET", "/api/session", { cookie: s.cookie });
    expect(due.status).toBe(200);
    const sc = setCookie(due)!;
    expect(sc).toMatch(/HttpOnly/);
    expect(sc).toMatch(/Secure/);
    expect(sc).toMatch(/SameSite=Lax/);
    expect(sc).toContain(`Max-Age=${30 * 86400}`);
    const next = decode(pair(sc));
    expect(next.sid).toBe(first.sid);
    expect(next.cus).toBe(first.cus);
    expect(next.iat).toBe(first.iat);
    expect(next.exp).toBe(t0 + 46 * DAY);
    expect(due.json["expiresAt"]).toBe(next.exp);
    // The renewed cookie works; right after renewal there is nothing more to renew.
    const again = await call(w, "GET", "/api/session", { cookie: pair(sc) });
    expect(again.status).toBe(200);
    expect(setCookie(again)).toBeNull();
  });

  it("daily use for 100 days never asks for the code again", async () => {
    const w = world();
    const t0 = w.clock.t;
    let cookie = (await signIn(w)).cookie;
    let renewals = 0;
    for (let d = 1; d <= 100; d++) {
      w.clock.t = t0 + d * DAY;
      const r = await call(w, "GET", "/api/session", { cookie });
      expect(r.status).toBe(200);
      const sc = setCookie(r);
      if (sc) {
        renewals++;
        cookie = pair(sc);
      }
    }
    expect(renewals).toBeGreaterThanOrEqual(5);
    expect(renewals).toBeLessThanOrEqual(8);
  });

  it("35 days of no use: the cookie has expired, 401 and the cookie is cleared (no renewal of a dead cookie)", async () => {
    const w = world();
    const s = await signIn(w);
    w.clock.t += 35 * DAY;
    const r = await call(w, "GET", "/api/session", { cookie: s.cookie });
    expect(r.status).toBe(401);
    expect(setCookie(r)).toContain("Max-Age=0");
  });

  it("the csrf token is unchanged by renewal and still verified server-side", async () => {
    const w = world();
    const s = await signIn(w);
    w.clock.t += 20 * DAY;
    const r = await call(w, "GET", "/api/session", { cookie: s.cookie });
    const renewedCookie = pair(setCookie(r)!);
    expect(r.json["csrf"]).toBe(s.csrf);
    // A tab opened before renewal keeps working with its old token on the renewed cookie.
    const ok = await call(w, "POST", "/api/account/export", {
      cookie: renewedCookie,
      csrf: s.csrf,
    });
    expect(ok.status).toBe(200);
    // Missing and wrong tokens are still refused; so is another session's token for the same customer.
    expect((await call(w, "POST", "/api/account/export", { cookie: renewedCookie })).status).toBe(
      403,
    );
    expect(
      (
        await call(w, "POST", "/api/account/export", {
          cookie: renewedCookie,
          csrf: "x".repeat(s.csrf.length),
        })
      ).status,
    ).toBe(403);
    const other = await call(w, "POST", "/api/access/restore", { body: { code: CODE } });
    expect(other.json["csrf"]).not.toBe(s.csrf);
    expect(
      (
        await call(w, "POST", "/api/account/export", {
          cookie: renewedCookie,
          csrf: other.json["csrf"],
        })
      ).status,
    ).toBe(403);
  });

  it("csrf depends on cus and sid only, not on exp", () => {
    const a = signSession(SECRET, `cus_${"a".repeat(32)}`, 1_800_000_000_000);
    expect(csrfFor(SECRET, { cus: `cus_${"a".repeat(32)}`, sid: a.sid })).toBe(
      csrfFor(SECRET, { cus: `cus_${"a".repeat(32)}`, sid: a.sid }),
    );
    expect(csrfFor(SECRET, { cus: `cus_${"a".repeat(32)}`, sid: a.sid })).not.toBe(
      csrfFor(SECRET, { cus: `cus_${"a".repeat(32)}`, sid: "B".repeat(22) }),
    );
  });
});

describe("absolute ceiling", () => {
  it("never renews past iat + 180 days: the last renewal is capped, then re-entering the code is required", async () => {
    const w = world();
    const t0 = w.clock.t;
    const s = await signIn(w);
    const { cus, sid } = decode(s.cookie);
    // Signed in 170 days ago, cookie has 5 days left.
    const aged = forge(cus, sid, t0 + 5 * DAY, t0 - 170 * DAY);
    const r = await call(w, "GET", "/api/session", { cookie: aged });
    expect(r.status).toBe(200);
    const next = decode(pair(setCookie(r)!));
    expect(next.iat).toBe(t0 - 170 * DAY);
    expect(next.exp).toBe(t0 - 170 * DAY + SESSION_MAX_DAYS * DAY);
    expect(next.exp).toBe(t0 + 10 * DAY); // capped, NOT t0 + 30 days
    // Capped cookie cannot renew further, and dies at the ceiling.
    w.clock.t = t0 + 9 * DAY;
    const last = await call(w, "GET", "/api/session", { cookie: pair(setCookie(r)!) });
    expect(last.status).toBe(200);
    expect(setCookie(last)).toBeNull();
    w.clock.t = t0 + 10 * DAY + 1;
    const dead = await call(w, "GET", "/api/session", { cookie: pair(setCookie(r)!) });
    expect(dead.status).toBe(401);
  });

  it("a cookie already at the ceiling does not renew", () => {
    const now = 1_800_000_000_000;
    const s = {
      cus: `cus_${"a".repeat(32)}`,
      sid: "A".repeat(22),
      iat: now - 175 * DAY,
      exp: now + 5 * DAY,
    };
    expect(renewSession(SECRET, s, now)).toBeNull(); // 175+5 = 180 exactly: nothing to gain
    expect(renewSession(SECRET, { ...s, iat: now - 179 * DAY, exp: now + DAY }, now)).toBeNull();
  });

  it("an old cookie without iat renews once and gains iat; a forged future or bogus iat is ignored", async () => {
    const w = world();
    const t0 = w.clock.t;
    const s = await signIn(w);
    const { cus, sid } = decode(s.cookie);
    const legacy = forge(cus, sid, t0 + 3 * DAY); // no iat
    expect(verifySession(SECRET, legacy.split("=")[1], t0)?.iat).toBeUndefined();
    const r = await call(w, "GET", "/api/session", { cookie: legacy });
    const next = decode(pair(setCookie(r)!));
    expect(next.iat).toBe(t0);
    expect(next.exp).toBe(t0 + 30 * DAY);
    // iat in the future cannot be used to extend life: it is dropped and treated as absent.
    const future = forge(cus, sid, t0 + 3 * DAY, t0 + 1000 * DAY);
    expect(verifySession(SECRET, future.split("=")[1], t0)?.iat).toBeUndefined();
  });
});

describe("renewal never revives a dead session", () => {
  it("a signed-out (revoked) sid cannot renew, with the old or a renewed cookie", async () => {
    const w = world();
    const s = await signIn(w);
    w.clock.t += 20 * DAY;
    const r = await call(w, "GET", "/api/session", { cookie: s.cookie });
    const renewed = pair(setCookie(r)!);
    const out = await call(w, "POST", "/api/session/signout", { cookie: renewed, csrf: s.csrf });
    expect(out.status).toBe(200);
    for (const c of [s.cookie, renewed]) {
      w.clock.t += 20 * DAY;
      const again = await call(w, "GET", "/api/session", { cookie: c });
      expect(again.status).toBe(401);
      expect(setCookie(again)).toContain("Max-Age=0");
      expect(setCookie(again)).not.toContain(`pp_session=ey`);
    }
  });

  it("a sign-out that lands before renewal is issued wins (marker re-read before Set-Cookie)", async () => {
    const w = world();
    const s = await signIn(w);
    const sid = decode(s.cookie).sid;
    w.clock.t += 20 * DAY;
    // Revoke between the handler's first marker read and the renewal: simulate by revoking on the 2nd marker read.
    const realGet = w.customers.get.bind(w.customers);
    let markerReads = 0;
    w.customers.get = (async (key: string) => {
      if (key.startsWith("revoked/")) {
        markerReads++;
        if (markerReads === 2) return { value: { v: 1, exp: 1 }, etag: "x" };
      }
      return realGet(key);
    }) as typeof w.customers.get;
    const r = await call(w, "GET", "/api/session", { cookie: s.cookie });
    expect(sid).toBeTruthy();
    expect(markerReads).toBe(2);
    expect(setCookie(r)).toBeNull(); // no fresh cookie for a session that was just signed out
  });

  it("a refunded customer cannot renew (and gets no premium)", async () => {
    const w = world();
    const s = await signIn(w);
    w.provider.setStatus(CODE, "refunded");
    w.clock.t += 20 * DAY; // renewal due and the 24h re-check due
    const r = await call(w, "GET", "/api/session", { cookie: s.cookie });
    expect(r.status).toBe(200);
    expect(r.json["entitled"]).toBe(false);
    expect(setCookie(r)).toBeNull();
    const lib = await call(w, "GET", "/api/premium/adventures", { cookie: s.cookie });
    expect(lib.status).toBe(403);
  });

  // Phase 6: an outage longer than the 72 h grace pauses access (no renewal, nothing revoked or cleared); when the provider
  // answers again the same cookie works and renews.
  it("an outage beyond the 72 h grace pauses without revoking; recovery restores access and renewal", async () => {
    const w = world();
    const s = await signIn(w);
    w.provider.setStatus(CODE, "unavailable");
    w.clock.t += 20 * DAY;
    const r = await call(w, "GET", "/api/session", { cookie: s.cookie });
    expect(r.json["entitled"]).toBe(false);
    expect(r.json["status"]).toBe("verification_unavailable");
    expect(setCookie(r)).toBeNull();
    w.provider.setStatus(CODE, "valid");
    const back = await call(w, "GET", "/api/session", { cookie: s.cookie });
    expect(back.json["entitled"]).toBe(true);
    expect(setCookie(back)).not.toBeNull();
  });

  it("unauthenticated, forged, expired and legacy v1 requests never receive a session cookie", async () => {
    const w = world();
    const s = await signIn(w);
    const { cus, sid } = decode(s.cookie);
    const v1 = Buffer.from(JSON.stringify({ v: 1, cus, exp: w.clock.t + DAY })).toString(
      "base64url",
    );
    const cases = [
      undefined,
      "pp_session=garbage",
      `pp_session=${v1}.${hmac(deriveKey(SECRET, "session"), v1)}`,
      forge(cus, sid, w.clock.t - 1, w.clock.t - 40 * DAY),
      `pp_session=${signSession("z".repeat(48), cus, w.clock.t).token}`,
    ];
    for (const cookie of cases) {
      const r = await call(w, "GET", "/api/session", cookie ? { cookie } : {});
      expect(r.status).toBe(401);
      const sc = setCookie(r);
      if (sc) expect(sc).toContain("Max-Age=0");
    }
  });

  it("renewal does not touch the other endpoints: progress and premium never set a session cookie", async () => {
    const w = world();
    const s = await signIn(w);
    w.clock.t += 20 * DAY;
    for (const p of ["/api/progress", "/api/premium/adventures"]) {
      const r = await call(w, "GET", p, { cookie: s.cookie });
      expect(r.status).toBe(200);
      expect(setCookie(r)).toBeNull();
    }
  });
});
