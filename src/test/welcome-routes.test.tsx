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
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Your next adventure awaits!",
    );
    expect(screen.getByLabelText("Purchase code")).toBeInTheDocument();
    expect(screen.getByTestId("welcome-code-note").textContent).toBe(PURCHASE_CODE_NOTE);
    expect(screen.getByRole("button", { name: "Open your Passport" })).toBeInTheDocument();
    expect(screen.getByTestId("lost-code-help").textContent).toMatch(/Can't find your code\?/);
  });

  it("/restore-access offers 'New to the Adventure Passport?' only to someone not signed in", async () => {
    await page("restore-access");
    const row = screen.getByTestId("restore-new-buyer");
    expect(row.textContent).toBe("New to the Adventure Passport? Explore what's included.");
    expect(row.querySelector("a")).toHaveAttribute("href", "/unlock");
    cleanup();
    ent.state = { status: "entitled", premium: [], signedIn: true, csrf: "c", message: null };
    await page("restore-access");
    expect(screen.queryByTestId("restore-new-buyer")).toBeNull();
  });

  it("both pages use the same AccessForm, which is the only caller of submitAccessCode", () => {
    const welcome = readFileSync("src/components/site/WelcomePage.tsx", "utf8");
    const restore = readFileSync("src/routes/restore-access.tsx", "utf8");
    expect(welcome).toContain(
      '<AccessForm kind="activate" embedded submitLabel="Open your Passport" />',
    );
    expect(restore).toContain('<AccessForm kind="restore" embedded onState={setState} />');
    for (const t of [welcome, restore]) expect(t).not.toContain("submitAccessCode");
    expect(readFileSync("src/components/passport/AccessForms.tsx", "utf8")).toContain(
      "submitAccessCode(kind, code,",
    );
  });

  it("/unlock tells the customer where the purchase code is", () => {
    const unlock = readFileSync("src/routes/unlock.tsx", "utf8");
    expect(unlock).toContain("Receive your purchase code");
    expect(unlock).toContain("Your code arrives with your purchase details.");
  });
});
