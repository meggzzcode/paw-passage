import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "./collections-fixtures";
import { AccessForm, FAILURE_TEXT, SESSION_LENGTH_TEXT } from "@/components/passport/AccessForms";
import { SESSION_DAYS } from "@/server/passport/config";
import { _resetForTests } from "@/passport/local-store";

vi.mock("@/passport/content", async () => (await import("./collections-fixtures")).contentMock);

const CODE = "TESTCODE-12345678";
const reply = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  window.localStorage.clear();
  _resetForTests();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function submit(kind: "activate" | "restore", code = CODE) {
  await renderUi(<AccessForm kind={kind} />);
  fireEvent.change(screen.getByLabelText("Purchase code"), { target: { value: code } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("access forms", () => {
  it("activates: sends the code only in the POST body, never in the URL, and clears it", async () => {
    fetchMock.mockReturnValue(
      reply(200, { ok: true, reason: "activated", entitled: true, csrf: "c", save: null, rev: 1 }),
    );
    await submit("activate");
    expect(await screen.findByText(/purchase is confirmed/i)).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/access/activate");
    expect(init.method).toBe("POST");
    expect(String(url)).not.toContain(CODE);
    expect(JSON.parse(init.body).code).toBe(CODE);
    expect(screen.queryByLabelText("Purchase code")).toBeNull(); // the form is gone after success
    expect(document.body.innerHTML).not.toContain(CODE); // and the code is nowhere on the page
    expect(JSON.stringify(window.localStorage)).not.toContain(CODE);
  });

  it("restores on a new device with the plain explanation", async () => {
    fetchMock.mockReturnValue(
      reply(200, { ok: true, reason: "restored", entitled: true, csrf: "c", save: null }),
    );
    await renderUi(<AccessForm kind="restore" />);
    expect(screen.getByText(/pick up where you left off/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Purchase code"), { target: { value: CODE } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      await screen.findByText(/signed in again, and your saved progress is back/),
    ).toBeInTheDocument();
    expect(fetchMock.mock.calls[0]![0]).toBe("/api/access/restore");
  });

  const failures: [string, number, unknown, keyof typeof FAILURE_TEXT][] = [
    ["invalid", 403, { ok: false, error: "invalid_code", reason: "invalid_code" }, "invalid_code"],
    ["refunded", 403, { ok: false, error: "refunded", reason: "refunded" }, "refunded"],
    ["disputed", 403, { ok: false, error: "disputed", reason: "disputed" }, "disputed"],
    [
      "unavailable",
      503,
      { ok: false, error: "provider_unavailable", reason: "provider_unavailable" },
      "unavailable",
    ],
    ["rate limited", 429, { ok: false, error: "rate_limited" }, "rate_limited"],
  ];
  for (const [label, status, body, key] of failures)
    it(`shows a truthful message when ${label}`, async () => {
      fetchMock.mockReturnValue(reply(status, body));
      await submit("activate");
      expect(await screen.findByText(FAILURE_TEXT[key])).toBeInTheDocument();
      expect(screen.queryByText(/confirmed|restored/i)).not.toBeInTheDocument();
    });

  it("a wrong code points to Gumroad's license key lookup and the receipt email, with no resend promise and no code in any link", async () => {
    fetchMock.mockReturnValue(
      reply(403, { ok: false, error: "invalid_code", reason: "invalid_code" }),
    );
    await submit("activate");
    const help = await screen.findByTestId("lost-code-help");
    const link = within(help).getByRole("link", { name: /license key lookup/i });
    expect(link).toHaveAttribute("href", "https://gumroad.com/license-key-lookup");
    expect(link.getAttribute("href")).not.toContain(CODE);
    expect(help.textContent).toMatch(/receipt email/);
    expect(help.textContent).not.toMatch(/we('| wi)ll (re)?send|we can resend it/i);
  });

  it("each refusal reads differently and names no other customer's data", () => {
    const texts = Object.values(FAILURE_TEXT);
    // V14: a refunded and a withdrawn code share the one approved "no longer active" message.
    expect(new Set(texts).size).toBe(texts.length - 1);
    expect(FAILURE_TEXT.revoked).toBe(FAILURE_TEXT.refunded);
    for (const t of texts)
      expect(t).not.toMatch(/@|cus_|another customer|linked to (an?|another)/i);
  });

  it("the session length shown to customers matches the server", () => {
    expect(SESSION_LENGTH_TEXT).toBe(`about ${SESSION_DAYS} days`);
  });

  it("reports a network failure separately from a bad code", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    await submit("activate");
    expect(await screen.findByText(FAILURE_TEXT.network)).toBeInTheDocument();
  });

  it("rejects an obviously malformed code without calling the server", async () => {
    await submit("activate", "short");
    expect(await screen.findByText(FAILURE_TEXT.invalid_format)).toBeInTheDocument();
    await waitFor(() => expect(fetchMock).not.toHaveBeenCalled());
  });

  it("retries without the local copy if the server rejects it", async () => {
    fetchMock
      .mockReturnValueOnce(reply(400, { ok: false, error: "bad_local_save" }))
      .mockReturnValueOnce(
        reply(200, { ok: true, reason: "already_active", csrf: "c", save: null }),
      );
    await submit("activate");
    expect(await screen.findByText(/purchase is confirmed on this device/i)).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[1]![1].body)).toEqual({ code: CODE });
  });
});
