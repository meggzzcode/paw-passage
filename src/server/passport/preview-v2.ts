// Stateless server-side preview evaluation (Prompt 09 section 16). Pure: input in, response out. It stores nothing, logs
// nothing, needs no account and never returns premium text. NOT wired into api.ts: the integration step mounts
// `handlePreviewRequest` behind POST /api/discovery/match (contract in docs/PHASE6-ENGINE.md section 7).
// The facts bundle (EngineLibrary) and the public cards are injected by the caller; this module reads neither disk nor network.
import { z } from "zod";
import { copyFor, MAX_QUESTIONS_PER_SCREEN } from "../../passport/v2/clarify.ts";
import type { EngineEdition, EngineLibrary } from "../../passport/v2/library.ts";
import { ProfileSchema, TodaySchema } from "../../passport/v2/profile.ts";
import { recommend } from "../../passport/v2/recommend.ts";
import type { Candidate, RecommendResult } from "../../passport/v2/recommend.ts";
import type { PublicCard } from "../../passport/library/types.ts";

/** The fixed twelve-candidate pool. A20 (Teach Me Something New) replaces A22; A22 and A26 are never customer-facing. */
export const PREVIEW_POOL_V2 = [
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
] as const;
export const PREVIEW_MAX_BODY_CHARS = 4096;

export const PreviewRequestSchema = z
  .object({
    v: z.literal(2),
    profile: ProfileSchema,
    today: TodaySchema.optional(),
    /** "Find another": core ids already shown */
    exclude: z
      .array(
        z
          .string()
          .regex(/^lib-[a-z0-9-]+$/)
          .max(100),
      )
      .max(12)
      .optional(),
    /** clarification screens already shown in this flow (the engine stops asking after two) */
    clarifyScreensShown: z.number().int().min(0).max(10).optional(),
    rotation: z.number().int().min(0).max(1000).optional(),
  })
  .strict();
export type PreviewRequest = z.infer<typeof PreviewRequestSchema>;

export interface PreviewDeps {
  lib: EngineLibrary;
  /** public cards by core id (the public projection: no instructions) */
  cards: ReadonlyMap<string, PublicCard>;
  now: number;
}
export interface PreviewVersion {
  editionId: string;
  label: string;
  setting: string;
  durationMin: [number, number];
  costUsd: [number, number];
  transport: string;
  supervision: string;
}
export type PreviewBody =
  | {
      ok: true;
      state: "match";
      match: {
        coreId: string;
        version: PreviewVersion;
        card: PublicCard;
        reasons: string[];
        conditions: string[];
      };
      alternativesRemaining: number;
    }
  | {
      ok: true;
      state: "needs_clarification";
      match: null;
      ask: { key: string; question: string; options: { value: string; label: string }[] }[];
    }
  | {
      ok: true;
      state: "no_match";
      match: null;
      reason: string;
      relax: string[];
      alternativesRemaining: 0;
    }
  | { ok: false; error: "bad_request" | "too_large" | "previews_unavailable" };
export interface PreviewResponse {
  status: 200 | 400 | 413 | 503;
  body: PreviewBody;
}

const version = (e: EngineEdition): PreviewVersion => ({
  editionId: e.id,
  label: e.name,
  setting: e.setting,
  durationMin: e.durationMin,
  costUsd: e.costUsd,
  transport: e.transport,
  supervision: e.supervision,
});

export function evaluatePreview(req: PreviewRequest, deps: PreviewDeps): PreviewBody {
  const refs = new Set<string>(PREVIEW_POOL_V2);
  // only pool cores that have a public card can be shown
  const lib: EngineLibrary = {
    version: 1,
    cores: deps.lib.cores.filter((c) => refs.has(c.ref) && deps.cards.has(c.id)),
  };
  const r: RecommendResult = recommend(lib, {
    profile: req.profile,
    today: req.today ?? {},
    now: deps.now,
    ...(req.exclude ? { exclude: req.exclude } : {}),
    ...(req.clarifyScreensShown !== undefined
      ? { clarifyScreensShown: req.clarifyScreensShown }
      : {}),
    ...(req.rotation !== undefined ? { rotation: req.rotation } : {}),
    mode: "default",
  });
  if (r.state === "match" && r.match) {
    const c: Candidate = r.match;
    const core = lib.cores.find((x) => x.id === c.coreId)!;
    const e = core.editions.find((x) => x.id === c.editionId)!;
    return {
      ok: true,
      state: "match",
      match: {
        coreId: c.coreId,
        version: version(e),
        card: deps.cards.get(c.coreId)!,
        reasons: c.reasons.map((x) => x.text),
        conditions: c.conditions,
      },
      alternativesRemaining: r.alternativesRemaining,
    };
  }
  if (r.state === "needs_clarification")
    return {
      ok: true,
      state: "needs_clarification",
      match: null,
      ask: r.ask.slice(0, MAX_QUESTIONS_PER_SCREEN).map((key) => ({ key, ...copyFor(key) })),
    };
  // only_repeats cannot happen without history; anything else is the honest no-match
  return {
    ok: true,
    state: "no_match",
    match: null,
    reason: r.reason ?? "none_eligible",
    relax: r.relax,
    alternativesRemaining: 0,
  };
}

/** Whole-request handler: size bound, strict validation, evaluation, generic errors only (no detail, no provider text). */
export function handlePreviewRequest(rawBody: unknown, deps: PreviewDeps): PreviewResponse {
  const size =
    typeof rawBody === "string" ? rawBody.length : JSON.stringify(rawBody ?? null).length;
  if (size > PREVIEW_MAX_BODY_CHARS)
    return { status: 413, body: { ok: false, error: "too_large" } };
  let value: unknown = rawBody;
  if (typeof rawBody === "string") {
    try {
      value = JSON.parse(rawBody);
    } catch {
      return { status: 400, body: { ok: false, error: "bad_request" } };
    }
  }
  const parsed = PreviewRequestSchema.safeParse(value);
  if (!parsed.success) return { status: 400, body: { ok: false, error: "bad_request" } };
  if (deps.lib.cores.length === 0 || deps.cards.size === 0)
    return { status: 503, body: { ok: false, error: "previews_unavailable" } };
  try {
    return { status: 200, body: evaluatePreview(parsed.data, deps) };
  } catch {
    return { status: 503, body: { ok: false, error: "previews_unavailable" } };
  }
}
