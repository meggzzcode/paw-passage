import { describe, expect, it } from "vitest";
import {
  DRAFT_MAX_CHARS,
  emptyProfile,
  mergeDraft,
  newDraft,
  resolveConflict,
  validateDraft,
} from "../passport/v2/index";
import {
  PREVIEW_POOL_V2,
  PreviewRequestSchema,
  handlePreviewRequest,
} from "../server/passport/preview-v2";
import type { PublicCard } from "../passport/library/types";
import { ADULT, NOW, core, lib, profile } from "./engine-v2-fixture";

describe("anonymous draft", () => {
  const anon = profile({ ...ADULT, enjoy: ["enjoy.sniffing"] }, { intention: "quick" }).profile;
  const draft = newDraft(anon, NOW, { intention: "quick" });
  const raw = {
    ...draft,
    selection: { coreId: "lib-x", shownAt: NOW },
    ref: { partner: "p1", campaign: "spring" },
  };
  it("is bounded and strict: no entitlement, email or unknown keys; expired and oversized drafts are dropped", () => {
    expect(validateDraft(raw, NOW).ok).toBe(true);
    for (const extra of [
      { entitlement: true },
      { premium: "x" },
      { email: "a@b.c" },
      { token: "t" },
    ])
      expect(validateDraft({ ...raw, ...extra }, NOW).ok).toBe(false);
    expect(validateDraft({ ...raw, ref: { partner: "p", sale: "1" } }, NOW).ok).toBe(false);
    expect(validateDraft("x".repeat(DRAFT_MAX_CHARS + 1), NOW)).toEqual({
      ok: false,
      error: "too_large",
    });
    expect(validateDraft("{not json", NOW).ok).toBe(false);
    expect(validateDraft(raw, NOW + 31 * 86_400_000)).toEqual({ ok: false, error: "expired" });
    expect(validateDraft({ ...raw, consumedAt: NOW }, NOW)).toEqual({
      ok: false,
      error: "consumed",
    });
  });
  it("never merges into an unrelated or unverified account", () => {
    for (const relation of ["unrelated", "unknown"] as const)
      expect(mergeDraft(emptyProfile(), raw, { now: NOW, relation })).toEqual({
        status: "refused",
        reason: "account_not_linked",
      });
  });
  it("adopts into an empty profile and consumes once (idempotent)", () => {
    const r = mergeDraft(emptyProfile(), raw, { now: NOW, relation: "same_account" });
    expect(r.status).toBe("adopted");
    if (r.status !== "adopted") return;
    expect(r.consumed.consumedAt).toBe(NOW);
    expect(r.today).toEqual({ intention: "quick" });
    expect(r.selection?.coreId).toBe("lib-x");
    expect(r.profile.enjoy).toEqual(["sniffing"]);
    expect(mergeDraft(r.profile, r.consumed, { now: NOW + 1, relation: "same_account" })).toEqual({
      status: "already_consumed",
    });
  });
  it("fills only unknown fields; a materially different established profile is a conflict, never overwritten", () => {
    const account = profile({
      lifeStage: ["lifeStage.adult"],
      concerns: ["concerns.guarding"],
    }).profile;
    const c = mergeDraft(account, raw, { now: NOW, relation: "same_account" });
    expect(c.status).toBe("conflict");
    if (c.status !== "conflict") return;
    expect(c.profile).toEqual(account); // unchanged
    expect(
      c.conflicts.some(
        (x) => x.field === "concerns.guarding" && x.account === "yes" && x.draft === "no",
      ),
    ).toBe(true);
    const keep = resolveConflict(account, c.draft, {}, NOW); // default: keep the saved profile
    expect(keep.profile.concerns.guarding).toBe("yes");
    expect(keep.profile.ability).toBe("full"); // unknown account field filled
    expect(keep.consumed.consumedAt).toBe(NOW);
    const use = resolveConflict(account, c.draft, { concerns: "use" }, NOW);
    expect(use.profile.concerns.guarding).toBe("no");
    const compatible = profile({ lifeStage: ["lifeStage.adult"] }).profile;
    const m = mergeDraft(compatible, raw, { now: NOW, relation: "same_account" });
    expect(m.status).toBe("merged");
    if (m.status === "merged") expect(m.filled).toContain("concerns.guarding");
  });
});

describe("preview-v2 (stateless)", () => {
  const card = (id: string): PublicCard => ({
    id,
    title: id,
    collection: "cozy-days-in",
    hook: "h",
    synopsis: "s",
    excerpt: "e",
    duration: "d",
    preparation: "p",
    cost: "c",
    setting: "s",
    requiredEquipment: "r",
    additionalEquipmentCost: "a",
    supervision: "s",
    essentialSuitability: "e",
    structured: {
      setting: "indoor",
      durationMin: [10, 20],
      prepMin: 5,
      costUsd: [0, 0],
      transport: "none",
    },
    previewCandidate: true,
  });
  const l = lib(
    core("one", "A01", [{}]),
    core("two", "A19", [{}]),
    core("out", "A22", [{}]),
    core("nine", "A09", [{}]),
  );
  const deps = {
    lib: l,
    cards: new Map(l.cores.map((c) => [c.id, card(c.id)] as const)),
    now: NOW,
  };
  const req = (p = profile(ADULT), extra: object = {}) => ({
    v: 2,
    profile: p.profile,
    today: p.today,
    ...extra,
  });

  it("fixed pool: twelve refs, A20 replaces A22", () => {
    expect([...PREVIEW_POOL_V2]).toEqual([
      "A01",
      "A07",
      "A11",
      "A17",
      "A18",
      "A19",
      "A20",
      "A29",
      "A37",
      "A39",
      "A44",
      "A50",
    ]);
    expect(PREVIEW_POOL_V2).not.toContain("A22" as never);
  });
  it("returns a genuine match from the pool only, with public data and no premium keys", () => {
    const r = handlePreviewRequest(req(), deps);
    expect(r.status).toBe(200);
    if (!r.body.ok || r.body.state !== "match") throw new Error("expected match");
    expect(["lib-one", "lib-two"]).toContain(r.body.match.coreId); // A09 and A22 are outside the pool
    expect(r.body.alternativesRemaining).toBe(1);
    const json = JSON.stringify(r.body);
    for (const k of [
      "instructions",
      "steps",
      "ending",
      "pause",
      "capture",
      "safety",
      "specifics",
      "memoryPrompt",
    ])
      expect(json).not.toContain(`"${k}"`);
  });
  it("find another excludes the shown core; with none left it says no_match, not an invented alternative", () => {
    const first = handlePreviewRequest(req(), deps);
    if (!first.body.ok || first.body.state !== "match") throw new Error();
    const second = handlePreviewRequest(
      req(profile(ADULT), { exclude: [first.body.match.coreId] }),
      deps,
    );
    if (!second.body.ok || second.body.state !== "match") throw new Error();
    expect(second.body.match.coreId).not.toBe(first.body.match.coreId);
    expect(second.body.alternativesRemaining).toBe(0);
    const third = handlePreviewRequest(
      req(profile(ADULT), { exclude: ["lib-one", "lib-two"] }),
      deps,
    );
    expect(third.body).toMatchObject({ ok: true, state: "no_match", reason: "no_alternative" });
  });
  it("a skipped quiz gets at most two clarification questions, not a recommendation of unknowns", () => {
    const l2 = lib(core("dep", "A01", [{ lifeStages: ["adult", "senior"] }]));
    const r = handlePreviewRequest(req(profile({})), {
      lib: l2,
      cards: new Map([[l2.cores[0]!.id, card("x")]]),
      now: NOW,
    });
    expect(r.body).toMatchObject({ ok: true, state: "needs_clarification" });
    if (r.body.ok && r.body.state === "needs_clarification") {
      expect(r.body.ask.length).toBeLessThanOrEqual(2);
      expect(r.body.ask[0]?.key).toBe("life_stage");
    }
  });
  it("strict validation and bounds with generic errors only", () => {
    expect(handlePreviewRequest({ ...req(), entitlement: true }, deps).status).toBe(400);
    expect(handlePreviewRequest("{bad", deps).status).toBe(400);
    expect(handlePreviewRequest("x".repeat(5000), deps).status).toBe(413);
    expect(handlePreviewRequest(req(), { ...deps, cards: new Map() }).status).toBe(503);
    expect(
      PreviewRequestSchema.safeParse(req(profile(ADULT), { exclude: Array(13).fill("lib-a") }))
        .success,
    ).toBe(false);
    expect(JSON.stringify(handlePreviewRequest({ v: 1 }, deps).body)).toBe(
      '{"ok":false,"error":"bad_request"}',
    );
  });
});
