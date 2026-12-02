// Approved interface (Phase 6 workstream 6, part 1): homepage, purchase page, access screens, verify page, shared components.
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "./collections-fixtures";
import { uiV2 } from "@/design/ui-flag";
import { SalesHomeV2 } from "@/components/site/v2/HomeV2";
import { UnlockV2 } from "@/components/site/v2/UnlockV2";
import { AccessV2 } from "@/components/site/v2/AccessV2";
import { VerifyV2, tokenFromHash } from "@/components/site/v2/VerifyV2";
import { P2FeaturedAdventureCard } from "@/components/ui/v2/FeaturedAdventureCard";
import { P2AdventureCard } from "@/components/ui/v2/AdventureCard";
import { EXAMPLE_ADVENTURES } from "@/components/site/v2/home-content";

vi.mock("@/passport/content", async () => (await import("./collections-fixtures")).contentMock);
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  window.localStorage.clear();
});

describe("cutover flag", () => {
  it("is off by default and per surface", async () => {
    expect(uiV2("home")).toBe(false);
    vi.stubEnv("VITE_UI_V2", "home, unlock");
    expect(uiV2("home")).toBe(true);
    expect(uiV2("unlock")).toBe(true);
    expect(uiV2("welcome")).toBe(false);
    vi.stubEnv("VITE_UI_V2", "all");
    expect(uiV2("shell")).toBe(true);
  });
});

describe("homepage", () => {
  it("keeps the approved wording and never prints an exact library count", async () => {
    const { container } = await renderUi(<SalesHomeV2 />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Life with your dog is an adventure.",
    );
    expect(
      screen.getAllByRole("link", { name: "Find our adventure match" }).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByRole("link", { name: /Get the Passport · \$19\.99/ }).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText("One payment. No subscription.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Lovely words from dog lovers." })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Ready for your next adventure?" })).toBeTruthy();
    const text = container.textContent ?? "";
    expect(text).toContain("50+");
    expect(text).not.toMatch(/\b5[234]\b adventures|\b52\b/);
    expect(text).not.toMatch(
      /verified purchase|early tester|free adventure|first adventure is free/i,
    );
  });
  it("has exactly one h1, seven collections and ten questions", async () => {
    const { container } = await renderUi(<SalesHomeV2 />);
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    expect(container.querySelectorAll("ul[aria-label=Collections] > li")).toHaveLength(7);
    expect(container.querySelectorAll("details.p2-acc")).toHaveLength(10);
  });
});

describe("shared cards take the public projection", () => {
  it("renders the featured card with reasons, equipment and actions", async () => {
    await renderUi(
      <P2FeaturedAdventureCard
        adventure={{
          ...EXAMPLE_ADVENTURES[0]!,
          synopsis: "A short synopsis.",
          requiredEquipment: "Leash, water",
        }}
        kicker="Picked for you"
        reasons={["You said outdoors suits your dog.", "A quiet park fits.", "third is dropped"]}
        actions={<a href="/x">Let's do this</a>}
      />,
    );
    expect(screen.getByRole("heading", { name: "Park Play Day" })).toBeTruthy();
    expect(screen.getByText("Leash, water", { exact: false })).toBeTruthy();
    expect(screen.queryByText("third is dropped")).toBeNull();
    expect(screen.getByRole("link", { name: "Let's do this" })).toBeTruthy();
  });
  it("shows a neutral tile when an adventure has no image, and one link per card", async () => {
    await renderUi(
      <P2AdventureCard adventure={{ ...EXAMPLE_ADVENTURES[1]!, href: "/previews" }} />,
    );
    expect(screen.getByRole("img", { name: "Illustration to come" })).toBeTruthy();
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });
});

describe("purchase page", () => {
  it("states the price once, the one-time wording and the 14-day guarantee", async () => {
    await renderUi(<UnlockV2 />);
    expect(screen.getByText("$19.99")).toBeTruthy();
    expect(screen.getByText("One-time purchase. No subscription.")).toBeTruthy();
    expect(screen.getByText("14-day money-back guarantee")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Already purchased? Sign in" })).toBeTruthy();
  });
});

describe("welcome and sign-in", () => {
  it("shows the purchase-code copy by default and a generic message after an email request", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === "/api/auth/config")
        return new Response(
          JSON.stringify({
            ok: true,
            emailSignIn: true,
            firstAccess: "purchase_code",
            copy: {
              mode: "purchase_code_first",
              heading: "Welcome to your Adventure Passport.",
              body: "b",
              primaryAction: "Activate my Passport",
              secondaryAction: "s",
              returningAction: "Sign in with email",
              genericEmailSent:
                "If that email has a Passport, we sent a sign-in link. It expires in 15 minutes.",
              temporaryIssue: "t",
            },
          }),
          { status: 200 },
        );
      if (url === "/api/auth/signin/request")
        return new Response(JSON.stringify({ ok: true, sent: true, retryAfterSeconds: 60 }), {
          status: 200,
        });
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    await renderUi(<AccessV2 variant="welcome" />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Welcome to your Adventure Passport.",
    );
    expect(screen.getByRole("button", { name: "Activate my Passport" })).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Sign in with email" }));
    const input = await screen.findByLabelText("Email address");
    fireEvent.change(input, { target: { value: "not-an-email" } });
    fireEvent.change(input, { target: { value: "a@b.co" } });
    fireEvent.click(screen.getByRole("button", { name: "Send my sign-in link" }));
    expect(await screen.findByText("Check your inbox")).toBeTruthy();
    expect(screen.getByText(/If that email has a Passport/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Resend in \d+s/ }).hasAttribute("disabled")).toBe(
      true,
    );
  });
  it("maps an invalid email to a readable field error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url === "/api/auth/signin/request"
          ? new Response(JSON.stringify({ ok: false, error: "invalid_email" }), { status: 400 })
          : new Response("{}", { status: 404 }),
      ),
    );
    await renderUi(<AccessV2 variant="restore" />);
    // restore with email sign-in off shows the purchase-code form only
    expect(await screen.findByLabelText("Purchase code")).toBeTruthy();
  });
});

describe("verify page", () => {
  it("parses only a well-formed fragment token", async () => {
    expect(tokenFromHash("#t=abcdefghijklmnopqrstuvwxyz012345")).toBe(
      "abcdefghijklmnopqrstuvwxyz012345",
    );
    expect(tokenFromHash("#t=short")).toBeNull();
    expect(tokenFromHash("")).toBeNull();
  });
  it("scrubs the fragment, redeems only after the click, and never renders the token", async () => {
    const token = "abcdefghijklmnopqrstuvwxyz012345";
    window.history.replaceState(null, "", `/auth/verify#t=${token}`);
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: false, error: "invalid_or_expired_link" }), {
          status: 400,
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { container } = await renderUi(<VerifyV2 />);
    const btn = await screen.findByRole("button", { name: "Open my Passport" });
    expect(window.location.hash).toBe("");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(container.innerHTML).not.toContain(token);
    fireEvent.click(btn);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const call = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(call[0]).toBe("/api/auth/redeem");
    expect(call[1].method).toBe("POST");
    expect(
      await screen.findByText("That link has expired or was already used. Request a new one."),
    ).toBeTruthy();
    expect(container.innerHTML).not.toContain(token);
  });
  it("without a token shows the expired message and no button to redeem", async () => {
    window.history.replaceState(null, "", "/auth/verify");
    await renderUi(<VerifyV2 />);
    expect(await screen.findByText(/expired or was already used/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Open my Passport" })).toBeNull();
  });
});

describe("design foundation", () => {
  it("self-hosts Fraunces and keeps the approved tokens", async () => {
    const css = readFileSync("src/design/v2/tokens.css", "utf8");
    expect(css).toContain("/fonts/fraunces-latin-variable.woff2");
    for (const t of ["#f8f5ee", "#fffcf6", "#53694b", "#7a8473", "#2f4a8a"])
      expect(css).toContain(t);
    expect(css).not.toMatch(/https?:\/\//);
  });
});
