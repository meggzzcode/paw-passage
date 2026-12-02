// Phase 6 integration: the new library on the server (discovery preview, public catalogue, entitled premium endpoint), the cutover flag,
// the Save codec selection and the auth-redeem codec fix. SYNTHETIC library only (no real text). Mocked: KV, provider, email.
import { describe, expect, it } from "vitest";
import { createApi } from "../server/passport/api";
import { MockTransport } from "../server/passport/email-resend";
import { MemoryKV } from "../server/passport/kv";
import { createRateLimiter } from "../server/passport/limits";
import { TestProvider } from "../server/passport/provider";
import { parseLibraryV2, type LibraryV2Runtime } from "../server/passport/library-v2";
import { selectSaveCodec } from "../server/passport/netlify";
import { libraryV2On } from "../passport/library-cutover";
import { emptySave } from "../passport/progress";
import { ADULT, core, lib, profile } from "./engine-v2-fixture";
import { call, ORIGIN, SECRET } from "./auth-helpers";

const SECRET_STEP = "SYNTHETIC-PREMIUM-STEP-do-not-ship-0001";
const card = (id: string) => ({
  id,
  title: `Card ${id}`,
  collection: "cozy-days-in",
  hook: "A synthetic hook.",
  duration: "15 minutes",
  cost: "$0",
  setting: "home",
});
function runtime(): LibraryV2Runtime {
  const cores = ["A01", "A07", "A11"].map((ref, i) => core(`syn-${i}`, ref, [{}]));
  return {
    v: 1,
    sourceSha256: "x",
    engine: lib(...cores),
    publicProjection: {
      version: 1,
      collections: [{ id: "cozy-days-in", available: 3 }],
      cards: cores.map((c) => card(c.id)) as never,
    },
    premium: cores.map((c) => ({
      id: c.id,
      editions: [{ id: `${c.id}-E1`, instructions: [SECRET_STEP] }],
    })),
    rewardCores: cores.map((c) => ({
      id: c.id,
      stamps: [],
      collection: "cozy-days-in",
      counted: true,
    })),
  };
}
const CODE = "TEST-VALID-ABC12345";
function mk(o: { lib?: LibraryV2Runtime | null; max?: number } = {}) {
  const customers = new MemoryKV();
  let writes = 0;
  const c = customers as unknown as { create: MemoryKV["create"]; update: MemoryKV["update"] };
  const cr = c.create.bind(customers);
  const up = c.update.bind(customers);
  c.create = async (...a) => (writes++, cr(...a));
  c.update = async (...a) => (writes++, up(...a));
  const api = createApi({
    customers,
    premium: new MemoryKV(),
    provider: new TestProvider({ PP_ALLOW_TEST_PROVIDER: "1" }, "dev"),
    secret: SECRET,
    now: () => 1_800_000_000_000,
    ip: "9.9.9.9",
    accessLimiter: createRateLimiter({ windowMs: 60_000, max: 10_000 }),
    generalLimiter: createRateLimiter({ windowMs: 60_000, max: o.max ?? 10_000 }),
    emailTransport: new MockTransport(),
    linkBase: ORIGIN,
    sleep: async () => {},
    ...(o.lib !== undefined ? { libraryV2: o.lib } : {}),
  });
  return { api, writes: () => writes };
}
const body = () => ({ v: 2, profile: profile(ADULT).profile });

describe("POST /api/discovery/match", () => {
  it("is unavailable (503, no-store) without the library: the default before cutover", async () => {
    const w = mk();
    const r = await call(w, "POST", "/api/discovery/match", { body: body() });
    expect(r.status).toBe(503);
    expect(r.res.headers.get("cache-control")).toBe("no-store");
  });
  it("answers a strict request statelessly, no-store, with no instructions and no server write", async () => {
    const w = mk({ lib: runtime() });
    const r = await call(w, "POST", "/api/discovery/match", { body: body() });
    expect(r.status).toBe(200);
    expect(r.json["ok"]).toBe(true);
    expect(["match", "needs_clarification", "no_match"]).toContain(r.json["state"]);
    expect(r.res.headers.get("cache-control")).toBe("no-store");
    expect(r.res.headers.get("set-cookie")).toBeNull();
    expect(JSON.stringify(r.json)).not.toContain(SECRET_STEP);
    expect(w.writes()).toBe(0); // no anonymous server record
  });
  it("rejects unknown keys (400), oversized bodies (413), foreign origins (403) and floods (429)", async () => {
    const w = mk({ lib: runtime(), max: 3 });
    expect(
      (await call(w, "POST", "/api/discovery/match", { body: { ...body(), email: "a@b.c" } }))
        .status,
    ).toBe(400);
    const big = { ...body(), pad: "x".repeat(5000) };
    expect((await call(w, "POST", "/api/discovery/match", { body: big })).status).toBe(413);
    const bad = await w.api.handle(
      new Request(`${ORIGIN}/api/discovery/match`, {
        method: "POST",
        headers: { origin: "https://evil.test", "content-type": "application/json" },
        body: JSON.stringify(body()),
      }),
    );
    expect(bad.status).toBe(403);
    const last = await call(w, "POST", "/api/discovery/match", { body: body() });
    expect(last.status).toBe(429);
  });
});

describe("catalogue (public) and premium (entitled) projections", () => {
  it("public list/detail carry only allow-listed card fields, cache publicly with an ETag, and revalidate with 304", async () => {
    const w = mk({ lib: runtime() });
    const l = await call(w, "GET", "/api/library/catalogue");
    expect(l.status).toBe(200);
    expect(l.res.headers.get("cache-control")).toContain("public");
    const tag = l.res.headers.get("etag")!;
    expect(tag).toBeTruthy();
    expect(JSON.stringify(l.json)).not.toContain(SECRET_STEP);
    const again = await w.api.handle(
      new Request(`${ORIGIN}/api/library/catalogue`, { headers: { "if-none-match": tag } }),
    );
    expect(again.status).toBe(304);
    const id = l.json["items"][0].id as string;
    expect((await call(w, "GET", `/api/library/catalogue?id=${id}`)).json["card"].id).toBe(id);
    expect((await call(w, "GET", "/api/library/catalogue?id=lib-nope")).status).toBe(404);
    expect((await call(w, "GET", "/api/library/catalogue?id=../x")).status).toBe(404);
    expect((await call(mk(), "GET", "/api/library/catalogue")).status).toBe(503);
  });
  it("premium: 401 without a session, 200 with the resolved projection and an ETag (never public), 304 on a match", async () => {
    const w = mk({ lib: runtime() });
    const anon = await call(w, "GET", "/api/library/premium");
    expect(anon.status).toBe(401);
    expect(JSON.stringify(anon.json)).not.toContain(SECRET_STEP);
    const act = await call(w, "POST", "/api/access/activate", { body: { code: CODE } });
    const cookie = act.res.headers.get("set-cookie")!.split(";")[0]!;
    const r = await call(w, "GET", "/api/library/premium", { cookie });
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.json)).toContain(SECRET_STEP);
    const cc = r.res.headers.get("cache-control")!;
    expect(cc).toContain("no-store");
    expect(cc).not.toContain("public");
    const tag = r.res.headers.get("etag")!;
    const nm = await w.api.handle(
      new Request(`${ORIGIN}/api/library/premium`, { headers: { cookie, "if-none-match": tag } }),
    );
    expect(nm.status).toBe(304);
    expect(await nm.text()).toBe("");
    // library off: the entitled endpoint says so, never an empty "success"
    const off = mk();
    const act2 = await call(off, "POST", "/api/access/activate", { body: { code: CODE } });
    const c2 = act2.res.headers.get("set-cookie")!.split(";")[0]!;
    expect((await call(off, "GET", "/api/library/premium", { cookie: c2 })).status).toBe(503);
  });
});

describe("cutover flag and Save codec selection (default off, fail closed)", () => {
  it("the flag defaults off and accepts only explicit values", () => {
    for (const v of [undefined, "", "0", "off", "false", "no"]) expect(libraryV2On(v)).toBe(false);
    for (const v of ["1", "on", "true", "ALL"]) expect(libraryV2On(v)).toBe(true);
  });
  it("v3 writes need the flag, the library AND a cutover time; anything missing stays tolerant", () => {
    const l = runtime();
    expect(selectSaveCodec({}, l).mode).toBe("tolerant");
    expect(selectSaveCodec({ PP_SAVE_V3_WRITES: "on" }, null).mode).toBe("tolerant");
    expect(selectSaveCodec({ PP_SAVE_V3_WRITES: "on" }, l).mode).toBe("tolerant");
    expect(selectSaveCodec({ PP_SAVE_V3_WRITES: "on", PP_RELEASE_CUTOVER_AT: "abc" }, l).mode).toBe(
      "tolerant",
    );
    expect(
      // UPDATED: v3 now also needs the new library AND new UI flags on (single flag guard, flag-guard.ts).
      selectSaveCodec(
        {
          PP_SAVE_V3_WRITES: "on",
          PP_RELEASE_CUTOVER_AT: "1800000000000",
          VITE_LIBRARY_V2: "on",
          VITE_UI_V2: "all",
        },
        l,
      ).mode,
    ).toBe("v3");
    expect(
      selectSaveCodec({ PP_SAVE_V3_WRITES: "on", PP_RELEASE_CUTOVER_AT: "1800000000000" }, l).mode,
    ).toBe("tolerant");
    expect(
      selectSaveCodec({ PP_SAVE_V3_WRITES: "1", PP_RELEASE_CUTOVER_AT: "1800000000000" }, l).mode,
    ).toBe("tolerant");
  });
  it("a malformed runtime file is no library", () => {
    expect(parseLibraryV2({ v: 1 })).toBeNull();
    expect(parseLibraryV2(runtime())).not.toBeNull();
  });
});

describe("auth redeem reads a v3 local save through the codec (N-1 sequence)", () => {
  it("does not answer bad_local_save for a v3 body under the default tolerant codec", async () => {
    const w = mk();
    const act = await call(w, "POST", "/api/access/activate", { body: { code: CODE } });
    const cookie = act.res.headers.get("set-cookie")!.split(";")[0]!;
    const csrf = act.json["csrf"] as string;
    const v3 = { ...emptySave(), v: 3, journal: {} };
    const put = await call(w, "PUT", "/api/progress", {
      cookie,
      csrf,
      body: { save: v3, baseRev: 0 },
    });
    expect(put.status).toBe(200);
    expect((await call(w, "GET", "/api/progress", { cookie })).json["save"]).toHaveProperty(
      "journal",
    );
  });
});

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { withoutPublicText } from "../passport/library/leak-public";
import { fragmentsFrom } from "../passport/library/leak-fragments";

describe("server-only placement and the public-text exclusion", () => {
  it("only netlify.ts, api.ts and tests import the library module; no route, component, lib or passport client module does", () => {
    const bad: string[] = [];
    const walk = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (
          /\.tsx?$/.test(n) &&
          /server\/passport\/library-v2|library-v2\.json/.test(readFileSync(p, "utf8"))
        )
          bad.push(p);
      }
    };
    for (const d of ["src/routes", "src/components", "src/lib", "src/design", "src/passport"])
      walk(d);
    expect(bad).toEqual([]);
  });
  it("premium text shared with the public card is excluded from the gate; premium-only text stays strict", () => {
    const shared = "Required materials: a leash you hold in hand, a familiar mat and a water bowl";
    const only = "Step one: kneel beside the mat and offer the first small portion calmly";
    const f = fragmentsFrom([{ x: shared, y: only }]);
    const { frags, excluded } = withoutPublicText(f, [{ equipment: shared }]);
    expect(excluded).toBeGreaterThan(0);
    expect(frags.exact.some((e) => e.includes("kneel beside"))).toBe(true);
    expect(frags.exact.some((e) => e.includes("required materials"))).toBe(false);
  });
});

import { PRIVATE_ROUTES } from "../passport/isolation/headers";

describe("netlify.toml private-route headers and the function's runtime file", () => {
  const toml = readFileSync("netlify.toml", "utf8");
  it("every private route (and its children) is sent no-store with Vary: Cookie", () => {
    for (const r of PRIVATE_ROUTES) {
      const block = new RegExp(
        `for = "${r}"\\s*\\n\\s*\\[headers.values\\]\\s*\\n\\s*Cache-Control = "no-store"`,
      );
      expect(block.test(toml), r).toBe(true);
    }
  });
  it("ships the library runtime only inside the api function, never under the publish directory", () => {
    expect(toml).toMatch(
      /\[functions\."api"\]\s*\n\s*included_files = \[".private\/library-v2\/runtime\/library-v2\.json"\]/,
    );
    expect(toml).toContain('publish = "dist"');
    expect(readFileSync(".gitignore", "utf8")).toMatch(/^\/\.private\/$/m);
  });
});

describe("engine facts, premium enrichment and public browse facts", () => {
  const rt = (): LibraryV2Runtime => {
    const r = runtime();
    r.premium = r.premium.map((p) => ({
      ...(p as object),
      stamps: ["cozy-companion"],
      keepsake: { family: "poster", theme: null },
    }));
    (r.publicProjection.cards as unknown as Record<string, unknown>[]).forEach((c) => {
      c["structured"] = {
        setting: "home",
        durationMin: [10, 20],
        prepMin: 0,
        costUsd: [0, 0],
        transport: "none",
      };
      c["requiredEquipment"] = "None needed";
      c["additionalEquipmentCost"] = "$0";
    });
    return r;
  };
  it("GET /api/library/engine: 401 signed out, 200 with facts and no instruction text, ETag/304, no-store; 503 without the library", async () => {
    const w = mk({ lib: rt() });
    expect((await call(w, "GET", "/api/library/engine")).status).toBe(401);
    const act = await call(w, "POST", "/api/access/activate", { body: { code: CODE } });
    const cookie = act.res.headers.get("set-cookie")!.split(";")[0]!;
    const r = await call(w, "GET", "/api/library/engine", { cookie });
    expect(r.status).toBe(200);
    expect(r.json["engine"].cores.length).toBe(3);
    expect(JSON.stringify(r.json)).not.toContain(SECRET_STEP);
    expect(r.res.headers.get("cache-control")).toContain("no-store");
    const nm = await w.api.handle(
      new Request(`${ORIGIN}/api/library/engine`, {
        headers: { cookie, "if-none-match": r.res.headers.get("etag")! },
      }),
    );
    expect(nm.status).toBe(304);
    const off = mk();
    const a2 = await call(off, "POST", "/api/access/activate", { body: { code: CODE } });
    const c2 = a2.res.headers.get("set-cookie")!.split(";")[0]!;
    expect((await call(off, "GET", "/api/library/engine", { cookie: c2 })).status).toBe(503);
  });
  it("premium entries carry stamps and keepsake {family, theme} (null theme = family default)", async () => {
    const w = mk({ lib: rt() });
    const act = await call(w, "POST", "/api/access/activate", { body: { code: CODE } });
    const cookie = act.res.headers.get("set-cookie")!.split(";")[0]!;
    const r = await call(w, "GET", "/api/library/premium", { cookie });
    const e = r.json["library"][0];
    expect(e.stamps).toEqual(["cozy-companion"]);
    expect(e.keepsake).toEqual({ family: "poster", theme: null });
  });
  it("public list items carry structured facts, equipment flag, extra cost and life stages (facts only)", async () => {
    const w = mk({ lib: rt() });
    const l = await call(w, "GET", "/api/library/catalogue");
    const it0 = l.json["items"][0];
    expect(it0.structured).toMatchObject({ setting: "home", durationMin: [10, 20] });
    expect(it0.needsEquipment).toBe(false);
    expect(it0.additionalEquipmentCost).toBe("$0");
    expect(Array.isArray(it0.lifeStages)).toBe(true);
    expect(JSON.stringify(l.json)).not.toContain(SECRET_STEP);
  });
});
