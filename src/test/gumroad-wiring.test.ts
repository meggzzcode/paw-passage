import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { checkoutUrlProblem, validCheckoutUrl } from "@/config/checkout";
import { settingsSchema } from "@/content/schema";
// @ts-expect-error plain .mjs script without types
import { gate } from "../../scripts/launch-gate.mjs";

// Checkout wiring: a typo cannot ship, a missing production setting is caught by the launch gate, no secret reaches the
// browser, the buy button is a plain link, analytics never count a click as a purchase. docs/GUMROAD-SETUP.md.
const read = (p: string) => readFileSync(p, "utf8");
const walk = (d: string): string[] =>
  readdirSync(d).flatMap((n) => {
    const f = join(d, n);
    return statSync(f).isDirectory() ? walk(f) : [f];
  });

describe("checkout link validation", () => {
  it.each([
    "https://paws.gumroad.com/l/passport",
    "https://gumroad.com/l/passport",
    "https://paws.gumroad.com/l/adventure-passport/",
    "https://gum.co/pawspass",
    "  https://paws.gumroad.com/l/passport  ",
  ])("accepts %s", (u) => expect(checkoutUrlProblem(u)).toBeNull());
  it("accepts empty (checkout closed)", () => {
    expect(checkoutUrlProblem("")).toBeNull();
    expect(validCheckoutUrl("")).toBeNull();
    expect(validCheckoutUrl(undefined)).toBeNull();
  });
  it.each([
    "http://paws.gumroad.com/l/passport",
    "paws.gumroad.com/l/passport",
    "https://evilgumroad.com/l/passport",
    "https://gumroad.com.evil.test/l/passport",
    "https://paws.gumroad.com/",
    "https://paws.gumroad.com/l/",
    "https://paws.gumroad.com/l/passport#x",
    "https://user:pw@paws.gumroad.com/l/passport",
    "https://paws.gumroad.com:8443/l/passport",
    "https://paws.gumroad.com/l/pass port",
    "https://yourname.gumroad.com/l/passport",
    "https://example.gumroad.com/l/passport",
    "https://paws.gumroad.com/l/PLACEHOLDER",
    "https://paws.gumroad.com/l/test",
    "https://shop.example.org/buy",
    "javascript:alert(1)",
  ])("rejects %s", (u) => {
    expect(checkoutUrlProblem(u)).not.toBeNull();
    expect(validCheckoutUrl(u)).toBeNull();
  });
  it("a bad checkoutUrl in settings fails the build schema with a plain message", () => {
    const bad = settingsSchema.safeParse({ checkoutUrl: "https://paws.gumroad.com/oops" });
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.error.issues[0]?.message).toMatch(/product page|leave it empty/);
    expect(
      settingsSchema.safeParse({ checkoutUrl: "https://paws.gumroad.com/l/passport" }).success,
    ).toBe(true);
    expect(settingsSchema.parse({}).checkoutUrl).toBe("");
  });
  it("the committed settings are valid and the CMS form has the field", () => {
    expect(settingsSchema.safeParse(parse(read("content/settings.yml"))).success).toBe(true);
    expect(read(".pages.yml")).toContain("name: checkoutUrl");
  });
});

describe("launch gate", () => {
  const files: Record<string, string> = {
    "content/settings.yml": `checkoutUrl: "https://paws.gumroad.com/l/passport"\ncontactEmail: "hello@pawsandpassage.com"\nsiteUrl: "https://www.pawsandpassage.com"\n`,
    "src/config/site.ts": 'export const offer = { price: "$19.99" }',
    "docs/GUMROAD-SETUP.md": "GUMROAD_PRODUCT_ID SESSION_SECRET PP_DATA_KEY",
    "netlify.toml": "[build]\n  command = 'x'\n",
  };
  const routes = [
    "refund-policy",
    "terms",
    "privacy",
    "contact",
    "welcome",
    "unlock",
    "restore-access",
  ];
  const mk = (
    over: Record<string, string | null> = {},
    env: Record<string, string> | null = null,
  ) => {
    const f: Record<string, string | null> = { ...files, ...over };
    return gate({
      read: (p: string) => f[p] ?? null,
      exists: (p: string) => routes.some((r) => p === `src/routes/${r}.tsx`),
      env,
    });
  };
  it("passes a complete configuration", () => expect(mk()).toEqual([]));
  it("fails loudly when the checkout link is missing (no silent dead button)", () => {
    const p = mk({
      "content/settings.yml": files["content/settings.yml"]!.replace(
        /checkoutUrl: ".*"/,
        'checkoutUrl: ""',
      ),
    });
    expect(p.join(" ")).toMatch(/checkoutUrl is empty/);
  });
  it("fails on a placeholder or off-host link", () => {
    for (const u of [
      "https://yourname.gumroad.com/l/passport",
      "https://evil.test/l/passport",
      "http://paws.gumroad.com/l/passport",
    ])
      expect(
        mk({
          "content/settings.yml": files["content/settings.yml"]!.replace(/https:\/\/paws[^"]*/, u),
        }).join(" "),
      ).toMatch(/checkoutUrl/);
  });
  it("fails without a support email, site url or policy page", () => {
    expect(
      mk({
        "content/settings.yml":
          'checkoutUrl: "https://paws.gumroad.com/l/passport"\nsiteUrl: "https://www.pawsandpassage.com"\n',
      }).join(" "),
    ).toMatch(/contactEmail/);
    expect(
      mk({
        "content/settings.yml":
          'checkoutUrl: "https://paws.gumroad.com/l/passport"\ncontactEmail: "a@b.co"\nsiteUrl: ""\n',
      }).join(" "),
    ).toMatch(/siteUrl/);
    const g = gate({ read: (p: string) => files[p] ?? null, exists: () => false, env: null });
    expect(g.join(" ")).toMatch(/refund-policy\.tsx is missing/);
  });
  it("fails when the env docs are missing or a secret is committed in netlify.toml", () => {
    expect(mk({ "docs/GUMROAD-SETUP.md": "nothing" }).length).toBe(3);
    expect(
      mk({ "netlify.toml": '[build.environment]\n  GUMROAD_PRODUCT_ID = "abc"\n' }).join(" "),
    ).toMatch(/netlify\.toml sets GUMROAD_PRODUCT_ID/);
  });
  it("with --env: product id, 32-char secrets, no test provider, no retired variable", () => {
    const good = {
      GUMROAD_PRODUCT_ID: "id==",
      SESSION_SECRET: "s".repeat(40),
      PP_DATA_KEY: "k".repeat(40),
    };
    expect(mk({}, good)).toEqual([]);
    const p = mk(
      {},
      {
        ...good,
        GUMROAD_PRODUCT_ID: "",
        SESSION_SECRET: "tinySecret9",
        PP_ALLOW_TEST_PROVIDER: "1",
        VITE_CHECKOUT_URL: "https://x",
      },
    ).join(" ");
    expect(p).toMatch(/GUMROAD_PRODUCT_ID is not set/);
    expect(p).toMatch(/SESSION_SECRET is missing or shorter/);
    expect(p).toMatch(/PP_ALLOW_TEST_PROVIDER=1/);
    expect(p).toMatch(/VITE_CHECKOUT_URL/);
    expect(p).not.toContain("tinySecret9");
  });
  it("the shipped repository fails the gate only on the owner-pending items", () => {
    const real = gate({
      read: (p: string) => {
        try {
          return read(p);
        } catch {
          return null;
        }
      },
      exists: (p: string) => {
        try {
          read(p);
          return true;
        } catch {
          return false;
        }
      },
      env: null,
    });
    for (const m of real) expect(m).toMatch(/checkoutUrl is empty/);
  });
});

describe("no secret in the browser bundle sources", () => {
  const files = walk("src").filter(
    (f) => /\.(ts|tsx)$/.test(f) && !f.startsWith("src/test") && !f.endsWith(".d.ts"),
  );
  it("GUMROAD_PRODUCT_ID is read only on the server side", () => {
    for (const f of files)
      if (read(f).includes("GUMROAD_PRODUCT_ID")) expect(f.startsWith("src/server/"), f).toBe(true);
  });
  it("no VITE_ variable and no import.meta.env carries a key, secret or product id", () => {
    for (const f of files) {
      const t = read(f);
      expect(t, f).not.toMatch(/VITE_[A-Z_]*(SECRET|KEY|PRODUCT|TOKEN)/);
      expect(t, f).not.toMatch(/import\.meta\.env\[?\.?["']?(GUMROAD|SESSION|PP_)/);
    }
  });
  it("the product id is not in the committed content or the public folder", () => {
    for (const f of [...walk("content"), ...walk("public")].filter((x) =>
      /\.(ya?ml|json|md|txt|html)$/.test(x),
    ))
      expect(read(f), f).not.toMatch(/GUMROAD_PRODUCT_ID/);
  });
  it("only the server reads a Gumroad license endpoint", () => {
    for (const f of files)
      if (read(f).includes("licenses/verify")) expect(f.startsWith("src/server/"), f).toBe(true);
  });
});

describe("buy button and analytics", () => {
  const unlock = read("src/routes/unlock.tsx");
  it("is a plain https link with no overlay script and no embedded checkout", () => {
    expect(unlock).toMatch(/href=\{link\}/);
    expect(unlock).not.toMatch(/gumroad\.com\/js|gumroad-button|data-gumroad|wanted=true|<iframe/i);
    const all = walk("src").filter((f) => /\.(ts|tsx)$/.test(f) && !f.startsWith("src/test"));
    for (const f of all)
      expect(read(f), f).not.toMatch(/gumroad\.com\/js\/gumroad|assets\.gumroad\.com\/packs/);
  });
  it("keeps the disabled 'Checkout opens soon' state only when no link is set", () => {
    expect(unlock).toMatch(/link \? \(/);
    expect(unlock).toContain("Checkout opens soon");
  });
  it("a click is a hand-off, never a purchase; a purchase is only recorded after server verification", () => {
    expect(unlock).toMatch(/track\("checkout_handoff"\)/);
    expect(unlock).not.toMatch(/purchase_confirmed|access_restored/);
    const users = walk("src").filter(
      (f) =>
        /\.(ts|tsx)$/.test(f) &&
        !f.startsWith("src/test") &&
        read(f).includes('"purchase_confirmed"'),
    );
    expect(users.sort()).toEqual(
      [
        "src/components/passport/AccessForms.tsx",
        // approved sign-in screens (Phase 6 part 1): the same rule, the event is sent only after the server accepted the code
        "src/components/site/v2/AccessV2.tsx",
        "src/passport/events.ts",
      ].sort(),
    );
    const forms = read("src/components/passport/AccessForms.tsx");
    expect(forms.indexOf("submitAccessCode")).toBeLessThan(forms.indexOf('"purchase_confirmed"'));
    expect(forms).toMatch(/if \(!r\.ok\)[\s\S]{0,80}return;[\s\S]*purchase_confirmed/);
  });
  it("the post-purchase page takes no code in its address", () => {
    const w = read("src/components/site/WelcomePage.tsx") + read("src/routes/welcome.tsx");
    expect(w).not.toMatch(/search|useSearch|location\.hash|validateSearch/);
  });
});
