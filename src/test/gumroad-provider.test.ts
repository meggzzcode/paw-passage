import { describe, expect, it, vi } from "vitest";
import {
  createGumroadProvider,
  normalizeLicenseKey,
  GUMROAD_VERIFY_URL,
} from "@/server/passport/provider";
// @ts-expect-error plain .mjs script without types
import * as mapLib from "../../scripts/lib/gumroad-map.mjs";
// @ts-expect-error plain .mjs script without types
import { run as runVerifyScript } from "../../scripts/verify-gumroad.mjs";

// Response shapes documented by Gumroad (docs/GUMROAD-SETUP.md section 1: help article 76 and the open-source
// licenses_controller / purchase code, read 2026-11-28). No network: fetch is a stub.
const KEY = "A1B2C3D4-E5F60718-9ABCDEF0-1234ABCD";
const reply = (body: unknown, status = 200) =>
  vi.fn(
    async (_u: string | URL | Request, _i?: RequestInit) =>
      new Response(typeof body === "string" ? body : JSON.stringify(body), { status }),
  );
const mk = (f: ReturnType<typeof reply>) =>
  createGumroadProvider({ productId: "PID==", fetchImpl: f as unknown as typeof fetch });
const ok = (purchase: Record<string, unknown> = {}) => ({
  success: true,
  uses: 1,
  purchase: {
    id: "FO8TXN-dvaYbBbahG97a-Q==",
    sale_id: "FO8TXN-dbxYaBdahG97Y-Q==",
    refunded: false,
    chargebacked: false,
    disputed: false,
    dispute_won: false,
    ...purchase,
  },
});
const fail404 = (message: string) => ({ success: false, message });

const CASES: { name: string; status: number; body: unknown; expect: string; ref?: boolean }[] = [
  { name: "valid", status: 200, body: ok(), expect: "valid", ref: true },
  { name: "refunded", status: 200, body: ok({ refunded: true }), expect: "refunded", ref: true },
  {
    name: "chargebacked",
    status: 200,
    body: ok({ chargebacked: true, disputed: true }),
    expect: "disputed",
    ref: true,
  },
  { name: "open dispute", status: 200, body: ok({ disputed: true }), expect: "disputed" },
  {
    name: "dispute won by the seller",
    status: 200,
    body: ok({ disputed: true, dispute_won: true }),
    expect: "valid",
  },
  {
    name: "license_disabled flag if ever present",
    status: 200,
    body: ok({ license_disabled: true }),
    expect: "revoked",
  },
  {
    name: "disabled key (also what a full refund produces)",
    status: 404,
    body: fail404("This license key has been disabled."),
    expect: "revoked",
  },
  {
    name: "access revoked by the seller",
    status: 404,
    body: fail404("Access to the purchase associated with this license has expired."),
    expect: "revoked",
  },
  {
    name: "unknown key or wrong product id",
    status: 404,
    body: fail404("That license does not exist for the provided product."),
    expect: "invalid",
  },
  { name: "404 with no message", status: 404, body: { success: false }, expect: "invalid" },
  { name: "bad parameter (400)", status: 400, body: fail404("x"), expect: "unavailable" },
  { name: "product_id missing (500)", status: 500, body: fail404("x"), expect: "unavailable" },
  { name: "bad gateway", status: 502, body: "<html>", expect: "unavailable" },
  { name: "rate limited", status: 429, body: fail404("Rate limited."), expect: "unavailable" },
  {
    name: "success false with HTTP 200",
    status: 200,
    body: { success: false },
    expect: "unavailable",
  },
  { name: "html with 200", status: 200, body: "<html>", expect: "unavailable" },
  { name: "empty body", status: 200, body: "null", expect: "unavailable" },
];

describe("Gumroad adapter maps every documented response", () => {
  for (const c of CASES)
    it(`${c.name} -> ${c.expect}`, async () => {
      const r = await mk(reply(c.body, c.status)).verify(KEY);
      expect(r.status).toBe(c.expect);
      if (c.ref) expect(r.purchaseRef).toBe("FO8TXN-dvaYbBbahG97a-Q==");
      if (c.expect === "invalid" || c.expect === "unavailable")
        expect(r.purchaseRef).toBeUndefined();
    });

  it("treats a network error and a timeout as unavailable", async () => {
    const boom = vi.fn(async () => {
      throw new Error("ECONNRESET");
    });
    expect((await mk(boom as never).verify(KEY)).status).toBe("unavailable");
    const slow = vi.fn(
      (_u: unknown, init?: RequestInit) =>
        new Promise<Response>((_res, rej) =>
          init?.signal?.addEventListener("abort", () => rej(new DOMException("t", "TimeoutError"))),
        ),
    );
    const p = createGumroadProvider({
      productId: "p",
      fetchImpl: slow as never,
      timeoutMs: 20,
    });
    expect((await p.verify(KEY)).status).toBe("unavailable");
  });

  it("falls back to sale_id when id is missing", async () => {
    const body = ok();
    delete (body.purchase as Record<string, unknown>)["id"];
    expect((await mk(reply(body)).verify(KEY)).purchaseRef).toBe("FO8TXN-dbxYaBdahG97Y-Q==");
  });
});

describe("Gumroad request", () => {
  it("is a form POST to the documented URL with product_id, license_key and increment_uses_count=false", async () => {
    const f = reply(ok());
    await mk(f).verify(KEY);
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).toBe("https://api.gumroad.com/v2/licenses/verify");
    expect(GUMROAD_VERIFY_URL).toBe(String(url));
    expect(init?.method).toBe("POST");
    const params = new URLSearchParams(String(init?.body));
    expect([...params.keys()].sort()).toEqual([
      "increment_uses_count",
      "license_key",
      "product_id",
    ]);
    expect(params.get("product_id")).toBe("PID==");
    expect(params.get("license_key")).toBe(KEY);
    expect(params.get("increment_uses_count")).toBe("false");
    expect(String(url)).not.toContain(KEY);
  });

  it("never logs the code", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    await mk(reply(fail404("This license key has been disabled."), 404)).verify(KEY);
    await mk(reply({}, 503)).verify(KEY);
    for (const s of spies) {
      expect(JSON.stringify(s.mock.calls)).not.toContain(KEY);
      s.mockRestore();
    }
  });

  it("sends a forgiving normalised key", async () => {
    const f = reply(ok());
    await mk(f).verify("  “a1b2c3d4-e5f60718-9abcdef0-1234abcd” \n");
    expect(new URLSearchParams(String(f.mock.calls[0]![1]?.body)).get("license_key")).toBe(KEY);
  });
});

describe("normalizeLicenseKey", () => {
  it.each([
    [KEY, KEY],
    [`  ${KEY}\n`, KEY],
    [KEY.toLowerCase(), KEY],
    ["a1b2c3d4 e5f60718 9abcdef0 1234abcd", KEY],
    ["A1B2C3D4E5F607189ABCDEF01234ABCD", KEY],
    ["A1B2C3D4–E5F60718–9ABCDEF0–1234ABCD", KEY],
    [`"${KEY}"`, KEY],
    [`${KEY}.`, KEY],
    ["​A1B2C3D4-E5F60718-9ABCDEF0-1234ABCD﻿", KEY],
  ])("%j", (raw, want) => expect(normalizeLicenseKey(raw)).toBe(want));
  it("leaves an unusual (non-Gumroad-shaped) key's case alone", () => {
    expect(normalizeLicenseKey(" AbCdEf-123456789 ")).toBe("AbCdEf-123456789");
  });
});

describe("scripts/lib/gumroad-map.mjs stays in step with the adapter", () => {
  for (const c of CASES)
    it(`${c.name}`, async () => {
      const r = await mk(reply(c.body, c.status)).verify(KEY);
      const parsed = typeof c.body === "string" ? (c.body === "null" ? null : undefined) : c.body;
      expect(mapLib.mapResponse(c.status, parsed).status).toBe(r.status);
    });
  it("normalises like the adapter", () => {
    for (const raw of [`  ${KEY.toLowerCase()} `, "x y z", KEY, `"${KEY}"`])
      expect(mapLib.normalizeLicenseKey(raw)).toBe(normalizeLicenseKey(raw));
  });
});

describe("scripts/verify-gumroad.mjs", () => {
  const go = async (env: Record<string, string>, key: string, f: ReturnType<typeof reply>) => {
    const lines: string[] = [];
    const code = await runVerifyScript({
      env,
      readKey: async () => key,
      fetchImpl: f as never,
      out: (l: string) => lines.push(l),
      err: (l: string) => lines.push(l),
    });
    return { code, text: lines.join("\n") };
  };
  it("prints only the status and yes/no flags, never the key, and does not count a use", async () => {
    const f = reply(ok({ refunded: true, email: "buyer@example.com" }));
    const r = await go({ GUMROAD_PRODUCT_ID: "PID==" }, KEY.toLowerCase(), f);
    expect(r.code).toBe(1);
    expect(r.text).toContain("status:       refunded");
    expect(r.text).toContain("refunded:     yes");
    expect(r.text).not.toContain(KEY);
    expect(r.text).not.toContain("buyer@example.com");
    expect(r.text).not.toContain("PID==");
    expect(new URLSearchParams(String(f.mock.calls[0]![1]?.body)).get("increment_uses_count")).toBe(
      "false",
    );
  });
  it("exits 0 for valid, 3 for unavailable, 2 without a product id or key", async () => {
    expect((await go({ GUMROAD_PRODUCT_ID: "p" }, KEY, reply(ok()))).code).toBe(0);
    expect((await go({ GUMROAD_PRODUCT_ID: "p" }, KEY, reply({}, 503))).code).toBe(3);
    expect((await go({}, KEY, reply(ok()))).code).toBe(2);
    expect((await go({ GUMROAD_PRODUCT_ID: "p" }, "  ", reply(ok()))).code).toBe(2);
  });
  it("explains an invalid key as a possible wrong product id", async () => {
    const r = await go(
      { GUMROAD_PRODUCT_ID: "p" },
      KEY,
      reply(fail404("That license does not exist for the provided product."), 404),
    );
    expect(r.code).toBe(1);
    expect(r.text).toMatch(/GUMROAD_PRODUCT_ID is NOT this product's id/);
  });
  it("takes the key from stdin only (no argv)", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("scripts/verify-gumroad.mjs", "utf8");
    expect(src).not.toMatch(/process\.argv\[[2-9]\]|process\.argv\.slice/);
    expect(src).toMatch(/process\.stdin|stdin/);
  });
});
