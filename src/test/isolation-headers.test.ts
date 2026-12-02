// Private responses must not be publicly cacheable. Mocked: provider and storage (in memory); real: every route handler.
import { describe, expect, it } from "vitest";
import { isPubliclyCacheable } from "../passport/isolation";
import { createApi } from "../server/passport/api";
import { MemoryKV } from "../server/passport/kv";
import { createRateLimiter } from "../server/passport/limits";
import { TestProvider } from "../server/passport/provider";
import { SECRET, call } from "./auth-helpers";

describe("authenticated API responses", () => {
  it("are no-store and never publicly cacheable", async () => {
    const api = createApi({
      customers: new MemoryKV(),
      premium: new MemoryKV(),
      provider: new TestProvider({ PP_ALLOW_TEST_PROVIDER: "1" }, "dev"),
      secret: SECRET,
      now: () => 1_800_000_000_000,
      ip: "9.9.9.9",
      accessLimiter: createRateLimiter({ windowMs: 60_000, max: 1000 }),
      generalLimiter: createRateLimiter({ windowMs: 60_000, max: 1000 }),
    });
    const w = { api };
    const act = await call(w, "POST", "/api/access/activate", {
      body: { code: "TEST-VALID-ABC12345" },
    });
    const cookie = (act.res.headers.get("set-cookie") ?? "").split(";")[0]!;
    const csrf = act.json["csrf"] as string;
    const seen: Array<[string, Response]> = [["activate", act.res]];
    seen.push(["session", (await call(w, "GET", "/api/session", { cookie })).res]);
    seen.push(["progress get", (await call(w, "GET", "/api/progress", { cookie })).res]);
    seen.push([
      "progress put",
      (await call(w, "PUT", "/api/progress", { cookie, csrf, body: { save: { v: 2 } } })).res,
    ]);
    seen.push(["premium", (await call(w, "GET", "/api/premium/adventures", { cookie })).res]);
    seen.push(["export", (await call(w, "GET", "/api/account/export", { cookie })).res]);
    seen.push(["unauthenticated progress", (await call(w, "GET", "/api/progress")).res]);
    for (const [name, res] of seen) {
      expect(res.headers.get("cache-control"), name).toBe("no-store");
      expect(isPubliclyCacheable(res.headers.get("cache-control")), name).toBe(false);
    }
  });
});
