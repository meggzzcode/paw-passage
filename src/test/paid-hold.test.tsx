// Premium Discover hold: with an unanswered profile, adventures involving other dogs, strangers, crowds or noise are not
// offered as confirmed suitable. One plain question comes first (the same activityConfirm the free starter uses).
// Synthetic cards only (never real premium text).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { adventureSchema, type Adventure } from "../passport/schema";
import { eligibility } from "../passport/engine";
import { holdAnswers, holdQuestion } from "../passport/hold";
import { EMPTY_TODAY } from "../passport/context";
import { _resetForTests, getSave, setProfile } from "@/passport/local-store";
import { TodayMatches, QuickSurprise } from "@/components/passport/PaidDiscover";

const data = vi.hoisted(() => ({ dog: {} as Record<string, string>, library: [] as unknown[] }));
vi.mock("@/components/passport/discover-data", () => ({
  useDiscoverData: () => ({
    dog: data.dog,
    library: data.library,
    ctx: { dog: data.dog, owner: {}, unlocked: true },
    history: { done: new Set(), favorites: new Set(), skipped: new Set(), feedback: {} },
    save: getSave(),
  }),
}));
vi.mock("@/components/shell/AppLink", () => ({
  AppLink: ({ to, children }: { to: string; children?: unknown }) => (
    <a href={to}>{children as never}</a>
  ),
}));

const base = {
  schema: 2,
  clue: "A synthetic clue.",
  reveal: "A synthetic intro.",
  objective: "A synthetic objective.",
  instructions: ["Step one.", "Step two.", "Step three."],
  twist: "A synthetic twist.",
  completion: "When done.",
  memoryPrompt: "What happened?",
  minutesMin: 10,
  minutesMax: 20,
  costMin: 0,
  costMax: 0,
  prep: "none",
  transport: "none",
  setting: "indoor",
  homes: ["apartment", "house-no-yard", "house-with-yard"],
  space: "none",
  places: ["home"],
  lifeStages: ["puppy", "adult", "senior"],
  energy: "gentle",
  dogMobility: "low",
  ownerMobility: "seated",
  stepFree: true,
  crowd: "none",
  strangers: false,
  otherDogs: false,
  noise: "quiet",
  food: false,
  water: "none",
  safety: ["Stop if your dog loses interest."],
  activityTypes: ["play-and-games"],
  collections: ["home"],
  keepsake: { family: "certificate", theme: "fixture", headline: "FIXTURE" },
  access: "premium",
  status: "published",
};
const mk = (id: string, title: string, o: Record<string, unknown> = {}): Adventure =>
  adventureSchema.parse({ ...base, id, title, ...o });

const CALM = mk("adv-hold01", "Calm Fixture");
const DOGS = mk("adv-hold02", "Dogs Fixture", { otherDogs: true });
const PEOPLE = mk("adv-hold03", "People Fixture", { strangers: true });
const CROWD = mk("adv-hold04", "Crowd Fixture", { crowd: "some" });
const NOISE = mk("adv-hold05", "Noise Fixture", { noise: "some" });

beforeEach(() => {
  _resetForTests();
  data.dog = {};
  data.library = [CALM, DOGS, PEOPLE, CROWD, NOISE];
});
afterEach(cleanup);

describe("holdQuestion", () => {
  it("asks one question for each unknown an adventure involves, and none for a calm one", () => {
    expect(holdQuestion(CALM, {})).toBeNull();
    expect(holdQuestion(DOGS, {})?.field).toBe("dogs");
    expect(holdQuestion(PEOPLE, {})?.field).toBe("people");
    expect(holdQuestion(CROWD, {})?.field).toBe("crowds");
    expect(holdQuestion(NOISE, {})?.field).toBe("noiseSensitive");
  });
  it("treats 'unknown' as unanswered and stops asking once answered", () => {
    expect(holdQuestion(DOGS, { dogs: "unknown" })).not.toBeNull();
    expect(holdQuestion(DOGS, { dogs: "comfortable" })).toBeNull();
    expect(holdQuestion(NOISE, { noiseSensitive: "no" })).toBeNull();
  });
  it("does not relax safety: the engine still rules out a 'nervous' answer", () => {
    const ctx = { dog: { dogs: "nervous" as const }, owner: {}, unlocked: true };
    expect(eligibility(DOGS, ctx).eligible).toBe(false);
    expect(holdAnswers(holdQuestion(DOGS, {})!)).toEqual({
      fine: "comfortable",
      notFine: "nervous",
    });
    expect(holdAnswers(holdQuestion(NOISE, {})!)).toEqual({ fine: "no", notFine: "yes" });
  });
});

describe("paid Discover with an empty profile", () => {
  it("shows the question instead of 'Let's do this one' for held adventures only", () => {
    for (const held of [DOGS, PEOPLE, CROWD, NOISE]) {
      cleanup();
      data.library = [CALM, held];
      render(
        <TodayMatches state={EMPTY_TODAY} seed={1} onSeeMore={() => {}} onNoMatch={() => null} />,
      );
      const cards = screen.getAllByRole("article");
      const byTitle = (t: string) => cards.find((c) => within(c).queryByText(t))!;
      const calm = byTitle("Calm Fixture");
      expect(within(calm).getByRole("button", { name: "Let's do this one" })).toBeTruthy();
      const c = byTitle(held.title);
      expect(within(c).queryByRole("button", { name: "Let's do this one" })).toBeNull();
      expect(within(c).getByTestId("hold-question")).toBeTruthy();
    }
  });
  it("'No, show another' saves the answer and removes the card; the engine keeps matching", () => {
    render(
      <TodayMatches state={EMPTY_TODAY} seed={1} onSeeMore={() => {}} onNoMatch={() => null} />,
    );
    const c = screen.getAllByRole("article").find((x) => within(x).queryByText("Dogs Fixture"))!;
    fireEvent.click(within(c).getByRole("button", { name: "No, show another" }));
    expect(getSave().profile.data.dogs).toBe("nervous");
    expect(screen.queryByText("Dogs Fixture")).toBeNull();
    expect(screen.queryByText("Calm Fixture")).not.toBeNull();
  });
  it("'Not sure' removes the card without saving anything", () => {
    render(
      <TodayMatches state={EMPTY_TODAY} seed={1} onSeeMore={() => {}} onNoMatch={() => null} />,
    );
    const c = screen.getAllByRole("article").find((x) => within(x).queryByText("Noise Fixture"))!;
    fireEvent.click(within(c).getByRole("button", { name: "Not sure, show another" }));
    expect(getSave().profile.data.noiseSensitive).toBeUndefined();
    expect(screen.queryByText("Noise Fixture")).toBeNull();
  });
  it("a surprise for a held adventure asks first and never offers the reveal", () => {
    data.library = [DOGS];
    render(<QuickSurprise state={EMPTY_TODAY} />);
    expect(screen.getByTestId("hold-question")).toBeTruthy();
    expect(screen.queryByText(/Scratch or tap/i)).toBeNull();
  });
  it("an answered profile skips the question", () => {
    setProfile({ dogs: "comfortable" });
    data.dog = { dogs: "comfortable" };
    render(
      <TodayMatches state={EMPTY_TODAY} seed={1} onSeeMore={() => {}} onNoMatch={() => null} />,
    );
    const c = screen.getAllByRole("article").find((x) => within(x).queryByText("Dogs Fixture"))!;
    expect(within(c).getByRole("button", { name: "Let's do this one" })).toBeTruthy();
  });
});
