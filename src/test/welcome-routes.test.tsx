// /welcome (first purchase, Gumroad's purchased-content instructions) and /restore-access ("Sign in", returning customers)
// share ONE form and ONE client path; they cross-link plainly; the purchase code location is stated.
import { cleanup, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "./collections-fixtures";
import { _resetForTests } from "@/passport/local-store";
import { PURCHASE_CODE_NOTE } from "@/config/commercial";

vi.mock("@/passport/content", async () => (await import("./collections-fixtures")).contentMock);
const ent = vi.hoisted(() => ({
  state: { status: "free", premium: [], signedIn: false, csrf: "", message: null } as {
    status: string;
    premium: unknown[];
    signedIn: boolean;
    csrf: string;
    message: string | null;
  },
}));
vi.mock("@/passport/useEntitlement", () => ({ useEntitlement: () => ent.state }));

beforeEach(() => {
  window.localStorage.clear();
  _resetForTests();
  ent.state = { status: "free", premium: [], signedIn: false, csrf: "", message: null };
});
afterEach(cleanup);

const page = async (path: "welcome" | "restore-access") => {
  const { Route } = await import(`@/routes/${path}`);
  const C = Route.options.component as () => ReactNode;
  return renderUi(<C />);
};

describe("/welcome and /restore-access", () => {
  it("the site address is the exact one Gumroad's instructions use", () => {
    expect(readFileSync("content/settings.yml", "utf8")).toMatch(
      /^siteUrl:\s*"https:\/\/www\.pawsandpassage\.com"/m,
    );
  });

  it("/welcome works for a visitor with no code: form, code location, and a plain Sign in link", async () => {
    await page("welcome");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/Welcome/);
    expect(screen.getByLabelText("Purchase code")).toBeInTheDocument();
    expect(screen.getByTestId("welcome-code-note").textContent).toBe(PURCHASE_CODE_NOTE);
    const row = screen.getByTestId("welcome-returning");
    expect(row.textContent).toBe("Already signed in before? Sign in");
    expect(row.querySelector("a")).toHaveAttribute("href", "/restore-access");
  });

  it("/restore-access offers 'Just bought it? Start here' only to someone not signed in", async () => {
    await page("restore-access");
    const row = screen.getByTestId("restore-new-buyer");
    expect(row.textContent).toBe("Just bought it? Start here.");
    expect(row.querySelector("a")).toHaveAttribute("href", "/welcome");
    cleanup();
    ent.state = { status: "entitled", premium: [], signedIn: true, csrf: "c", message: null };
    await page("restore-access");
    expect(screen.queryByTestId("restore-new-buyer")).toBeNull();
  });

  it("both pages use the same AccessForm, which is the only caller of submitAccessCode", () => {
    const welcome = readFileSync("src/components/site/WelcomePage.tsx", "utf8");
    const restore = readFileSync("src/routes/restore-access.tsx", "utf8");
    expect(welcome).toContain('<AccessForm kind="activate" embedded />');
    expect(restore).toContain('<AccessForm kind="restore" embedded onState={setState} />');
    for (const t of [welcome, restore]) expect(t).not.toContain("submitAccessCode");
    expect(readFileSync("src/components/passport/AccessForms.tsx", "utf8")).toContain(
      "submitAccessCode(kind, code,",
    );
  });

  it("/unlock tells the customer where the purchase code is", () => {
    const unlock = readFileSync("src/routes/unlock.tsx", "utf8");
    expect(unlock.match(/PURCHASE_DELIVERY_LINE/g)!.length).toBeGreaterThanOrEqual(2); // import + the one sentence under the button
  });
});
