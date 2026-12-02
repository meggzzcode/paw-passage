// Approved interface, part 2 (W5b): pure logic. Quiz state, draft persistence, wording, version consistency, sitter text, rewards.
import { beforeEach, describe, expect, it } from "vitest";
import { emptyProfile } from "@/passport/v2/profile";
import { validateDraft } from "@/passport/v2/draft";
import {
  answersFromProfile,
  choose,
  compile,
  emptyAnswers,
  skipScreen,
} from "@/passport/v2-ui/quiz-state";
import { applyProfileEdit } from "@/components/v2/ProfileEditorV2";
import {
  _resetDraftForTests,
  clearDraft,
  readDraft,
  updateDraft,
} from "@/passport/v2-ui/draft-store";
import { serializeMatchRequest } from "@/passport/v2-ui/request";
import { parseMatch, parsePremium } from "@/passport/v2-ui/api";
import {
  NO_EXTRA_COST,
  costLabel,
  withDogName,
  INTERNAL_TERMS,
  wordCount,
} from "@/passport/v2-ui/wording";
import { previewSynopsis } from "@/passport/v2-ui/view-model";
import { sitterText } from "@/passport/v2-ui/sitter";
import { versionsFor } from "@/passport/v2-ui/explore";
import { ed, core, lib, ADULT } from "./engine-v2-fixture";
import { applyQuiz } from "@/passport/v2/quiz";
import { NOW } from "./engine-v2-fixture";

beforeEach(() => {
  window.localStorage.clear();
  _resetDraftForTests();
});

describe("quiz state", () => {
  it("exclusive options clear the others and single choices can be un-picked (unknown stays unknown)", () => {
    let a = choose(emptyAnswers(), "concerns", "concerns.dietary");
    a = choose(a, "concerns", "concerns.none");
    expect(a.selections["concerns"]).toEqual(["concerns.none"]);
    a = choose(a, "concerns", "concerns.health");
    expect(a.selections["concerns"]).toEqual(["concerns.health"]);
    let b = choose(emptyAnswers(), "ability", "ability.full");
    b = choose(b, "ability", "ability.full");
    expect(b.selections["ability"]).toBeUndefined();
  });
  it("'None that I'm aware of' never establishes comfort, and uncomfortable is storable", () => {
    let a = choose(emptyAnswers(), "concerns", "concerns.none");
    a = choose(a, "comfort.unfamiliarDogs", "comfort.unfamiliarDogs.uncomfortable");
    const { profile } = compile(a, emptyProfile(), {}, NOW);
    expect(profile.concerns.dietary).toBe("no");
    expect(profile.comfort.unfamiliarPeople).toBe("unknown");
    expect(profile.comfort.unfamiliarDogs).toBe("uncomfortable");
  });
  it("skipping a screen leaves its facts unknown and today's answers stay out of the profile", () => {
    let a = choose(emptyAnswers(), "ability", "ability.gentler");
    a = skipScreen(a, 4);
    a = choose(a, "intention", "intention.quick");
    const { profile, today } = compile(a, emptyProfile(), {}, NOW);
    expect(profile.ability).toBe("unknown");
    expect(today.intention).toBe("quick");
    expect(JSON.stringify(profile)).not.toContain("quick");
  });
  it("round-trips a draft into answers and back", () => {
    const first = applyQuiz(emptyProfile(), {}, ADULT, NOW, "Biscuit");
    const back = compile(
      answersFromProfile(first.profile, first.today),
      first.profile,
      first.today,
      NOW,
    );
    expect(back.profile.lifeStage).toBe(first.profile.lifeStage);
    expect(back.profile.name).toBe("Biscuit");
  });
  it("editing: un-picking a known answer makes it 'not sure' (no stale certainty)", () => {
    const base = compile(
      choose(emptyAnswers(), "lifeStage", "lifeStage.adult"),
      emptyProfile(),
      {},
      NOW,
    ).profile;
    const before = answersFromProfile(base);
    const after = { ...before, selections: { ...before.selections } };
    delete after.selections["lifeStage"];
    expect(applyProfileEdit(base, before, after, NOW + 1).lifeStage).toBe("unknown");
  });
});

describe("anonymous draft", () => {
  it("persists under the engine schema with no entitlement and a 4096 cap", () => {
    const p = compile(
      choose(emptyAnswers(), "lifeStage", "lifeStage.adult"),
      emptyProfile(),
      {},
      NOW,
    ).profile;
    const d = updateDraft({
      profile: p,
      selection: { coreId: "lib-a-b", editionId: "lib-a-b-V-c" },
    });
    expect(readDraft()?.selection?.coreId).toBe("lib-a-b");
    const raw = window.localStorage.getItem("pp.draft.v2")!;
    expect(raw.length).toBeLessThanOrEqual(4096);
    expect(/entitle|premium|email|token/i.test(raw)).toBe(false);
    expect(validateDraft(raw, Date.now()).ok).toBe(true);
    expect(d.v).toBe(1);
    clearDraft();
    expect(readDraft()).toBeNull();
  });
  it("drops an unknown shape instead of trusting it", () => {
    window.localStorage.setItem("pp.draft.v2", JSON.stringify({ v: 1, entitled: true }));
    expect(readDraft()).toBeNull();
  });
  it("the match request never carries the dog's name", () => {
    const p = compile(emptyAnswers(), emptyProfile(), {}, NOW).profile;
    const text = serializeMatchRequest({ profile: { ...p, name: "Secret" } })!;
    expect(text).not.toContain("Secret");
    expect(JSON.parse(text).v).toBe(2);
  });
});

describe("response parsing fails closed", () => {
  it("a malformed match is unavailable, never a recommendation", () => {
    expect(parseMatch(200, { ok: true, state: "match", match: {} }).kind).toBe("unavailable");
    expect(parseMatch(503, { ok: false }).kind).toBe("unavailable");
    expect(
      parseMatch(200, { ok: true, state: "no_match", reason: "none_eligible", relax: [] }).kind,
    ).toBe("no_match");
  });
  it("premium parsing keeps only well-formed cores and tolerates optional fields", () => {
    const out = parsePremium([
      { id: "bad" },
      { id: "lib-x", title: "X", editions: [{ id: "lib-x-V-a", instructions: null }] },
    ]);
    expect(out.map((c) => c.id)).toEqual(["lib-x"]);
  });
});

describe("wording", () => {
  it("uses 'No extra cost' for zero additional spending and names real extras", () => {
    expect(costLabel([0, 0])).toBe(NO_EXTRA_COST);
    expect(costLabel([5, 15])).toBe("$5-$15 extra");
  });
  it("fills the dog token and keeps only the applicable alternative", () => {
    expect(
      withDogName(`{dog}'s own meal (or "your dog's meal") so {owner} can sit`, "Biscuit"),
    ).toBe("Biscuit's own meal so you can sit");
    expect(withDogName(`{dog}'s own meal (or "your dog's meal") so {owner} can sit`)).toBe(
      "your dog's meal so you can sit",
    );
  });
  it("cuts a long synopsis at a sentence boundary and keeps a short one", () => {
    const long = Array.from(
      { length: 5 },
      (_, i) => `Sentence ${i} has exactly eight words in it here.`,
    ).join(" ");
    const cut = previewSynopsis(long);
    expect(wordCount(cut)).toBeLessThanOrEqual(40);
    expect(cut.endsWith(".")).toBe(true);
    expect(previewSynopsis("Short one.")).toBe("Short one.");
  });
  it("internal terms are not in the customer wording constants", () => {
    const text = [NO_EXTRA_COST, costLabel([1, 2])].join(" ");
    for (const re of INTERNAL_TERMS) expect(re.test(text)).toBe(false);
  });
});

describe("one resolved version", () => {
  const c = core("c1", "Test", [
    ed("a", "lib-c1", { durationMin: [10, 15], costUsd: [0, 0] }),
    ed("b", "lib-c1", { durationMin: [20, 30], costUsd: [3, 6], setting: "outdoor" }),
  ]);
  it("lists both compatible versions with their own practical details", () => {
    expect(lib(c).cores.length).toBe(1);
    const p = compile(emptyAnswers(), emptyProfile(), {}, NOW).profile;
    const full = {
      ...p,
      lifeStage: "adult" as const,
      ability: "full" as const,
      recentlyWelcomed: "not_recent" as const,
    };
    const v = versionsFor(c, full, {}, NOW);
    const facts = v.options.map((o) => o.facts.duration + "|" + o.facts.cost);
    expect(new Set(facts).size).toBe(v.options.length);
  });
});

describe("sitter text is copy-only and scoped", () => {
  it("contains the version's steps and stopping conditions and nothing about the account", () => {
    const t = sitterText({
      title: "Quiet Day",
      edition: {
        id: "e",
        name: "Gentle",
        materials: ["a mat"],
        clarify: [],
        instructions: {
          form: "numbered",
          steps: [{ n: 1, heading: "Start", body: "Sit with {dog}." }],
          specifics: null,
          safety: null,
          pause: [],
          ending: "Rest.",
          capture: "",
        },
      },
      dogName: "Biscuit",
      rewards: ["time together"],
      supervision: "Together",
      restrictions: [],
      pause: ["Stop if tired"],
    });
    expect(t).toContain("Sit with Biscuit.");
    expect(t).toContain("Stop if tired");
    expect(/email|memor|account|purchase/i.test(t)).toBe(false);
  });
});
