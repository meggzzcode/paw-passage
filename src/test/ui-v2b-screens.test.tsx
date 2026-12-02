// Approved interface, part 2 (W5b): rendered screens against MOCKED data (no real provider; synthetic card text).
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "./collections-fixtures";
import { uiV2 } from "@/design/ui-flag";
import { PreviewV2, NoMatchV2 } from "@/components/v2/PreviewV2";
import { ClarifyScreen, QuizScreen } from "@/components/v2/QuizV2";
import { emptyAnswers } from "@/passport/v2-ui/quiz-state";
import type { MatchOutcome } from "@/passport/v2-ui/api";
import { INTERNAL_TERMS } from "@/passport/v2-ui/wording";

vi.mock("@/passport/content", async () => (await import("./collections-fixtures")).contentMock);
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const match = (alt = 1): Extract<MatchOutcome, { kind: "match" }> => ({
  kind: "match",
  coreId: "lib-synthetic-walk",
  version: {
    editionId: "lib-synthetic-walk-V-a",
    label: "Short version",
    setting: "outdoor",
    durationMin: [10, 20],
    costUsd: [0, 0],
    transport: "none",
    supervision: "together",
  },
  card: {
    id: "lib-synthetic-walk",
    title: "Synthetic Walk",
    collection: "cozy-days-in",
    hook: "hook",
    synopsis: "A synthetic synopsis for tests only.",
    excerpt: "SYNTHETIC EXCERPT.",
    duration: "10-20 min",
    preparation: "5 minutes",
    cost: "Free",
    setting: "Outdoors",
    requiredEquipment: "A leash",
    additionalEquipmentCost: "None",
    supervision: "together",
    essentialSuitability: "Not for dogs who dislike new places.",
    structured: {
      setting: "outdoor",
      durationMin: [10, 20],
      prepMin: 5,
      costUsd: [0, 0],
      transport: "none",
    },
    previewCandidate: true,
  },
  reasons: ["You asked for a quick activity."],
  conditions: [],
  alternativesRemaining: alt,
});

describe("flag", () => {
  it("part 2 surfaces are off by default and switch per surface", () => {
    for (const s of ["discover", "previews", "adventure", "passport", "memories"] as const)
      expect(uiV2(s)).toBe(false);
    vi.stubEnv("VITE_UI_V2", "discover,memories");
    expect(uiV2("discover")).toBe(true);
    expect(uiV2("passport")).toBe(false);
  });
});

describe("personalized preview", () => {
  it("follows the mandatory sequence and the binding wording", async () => {
    const { container } = await renderUi(
      <PreviewV2
        match={match()}
        dogName="Juno"
        personalized
        onFindAnother={() => {}}
        onEdit={() => {}}
      />,
    );
    const text = container.textContent ?? "";
    const order = [
      "Your adventure match",
      "Synthetic Walk",
      "A synthetic synopsis",
      "No extra cost",
      "Why we picked this for you",
      "What you'll need",
      "Check whether this suits your dog.",
      "Unlock my Passport · $19.99",
      "A taste of the full adventure",
      "There's more to discover.",
      "What the Passport includes",
    ];
    let at = -1;
    for (const o of order) {
      const i = text.indexOf(o);
      expect(i, o).toBeGreaterThan(at);
      at = i;
    }
    expect(screen.getAllByText("One payment. No subscription.").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByRole("link", { name: "Unlock my Passport · $19.99" }).length).toBe(2); // first and second opportunity (no bar yet)
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Synthetic Walk");
    for (const re of INTERNAL_TERMS) expect(re.test(text)).toBe(false);
  });
  it("renders locked bars as empty decorative elements (no hidden text)", async () => {
    const { container } = await renderUi(
      <PreviewV2 match={match()} personalized onFindAnother={() => {}} onEdit={() => {}} />,
    );
    const bars = container.querySelector(".p2-bars")!;
    expect(bars.getAttribute("aria-hidden")).toBe("true");
    expect(bars.textContent).toBe("");
  });
  it("does not show the purchase bar before the suitability block was encountered", async () => {
    const { container } = await renderUi(
      <PreviewV2 match={match()} personalized onFindAnother={() => {}} onEdit={() => {}} />,
    );
    expect(container.querySelector(".p2-pbar")).toBeNull();
  });
  it("Find another is disabled with a reason when no alternative exists, and works otherwise", async () => {
    const fn = vi.fn();
    await renderUi(
      <PreviewV2 match={match(0)} personalized onFindAnother={fn} onEdit={() => {}} />,
    );
    const b = screen.getByRole("button", { name: "Find another" }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(screen.getByText(/No other match fits/)).toBeTruthy();
    cleanup();
    await renderUi(
      <PreviewV2 match={match(2)} personalized onFindAnother={fn} onEdit={() => {}} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Find another" }));
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it("says so when every question was skipped and no reasons exist", async () => {
    const m = { ...match(), reasons: [] };
    await renderUi(
      <PreviewV2 match={m} personalized={false} onFindAnother={() => {}} onEdit={() => {}} />,
    );
    expect(screen.getByText(/You skipped the questions/)).toBeTruthy();
  });
  it("no-match shows no adventure and offers edit and browse", async () => {
    await renderUi(<NoMatchV2 reason="none_eligible" onEdit={() => {}} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Let's find something that fits.",
    );
    expect(screen.getByRole("button", { name: "Edit our answers" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Browse adventure previews" })).toBeTruthy();
  });
});

describe("quiz screens", () => {
  it("screen 4 is one compact comfort grid with three states per dimension, plus skip and browse", async () => {
    const { container } = await renderUi(
      <QuizScreen
        step={4}
        answers={emptyAnswers()}
        onChange={() => {}}
        onBack={() => {}}
        onNext={() => {}}
        onSkip={() => {}}
      />,
    );
    expect(container.querySelectorAll(".p2-crow").length).toBe(5);
    expect(container.querySelectorAll(".p2-crow input[type=radio]").length).toBe(15);
    expect(screen.getAllByText("Uncomfortable").length).toBe(5);
    expect(screen.getAllByText("Not sure").length).toBeGreaterThanOrEqual(5);
    expect(screen.getByText("None that I'm aware of")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Skip for now" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Browse adventures instead" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Step 4 of 5" })).toBeTruthy();
  });
  it("the last screen's button is 'Find our adventure' and nothing is required", async () => {
    const next = vi.fn();
    await renderUi(
      <QuizScreen
        step={5}
        answers={emptyAnswers()}
        onChange={() => {}}
        onBack={() => {}}
        onNext={next}
        onSkip={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Find our adventure" }));
    expect(next).toHaveBeenCalled();
  });
  it("a clarification screen shows at most two questions", async () => {
    const ask = [1, 2, 3].map((n) => ({
      key: `k${n}`,
      question: `Q${n}?`,
      options: [
        { value: "compatible", label: "Yes" },
        { value: "not_sure", label: "Not sure" },
      ],
    }));
    await renderUi(<ClarifyScreen ask={ask} onAnswer={() => {}} onBack={() => {}} />);
    expect(screen.getAllByRole("group").length).toBe(2);
  });
});
