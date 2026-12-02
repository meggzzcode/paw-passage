// The body of POST /api/discovery/match. Built from the visitor's draft only: profile facts, today's circumstances, shown ids.
// No name is needed by the server, so it is left out; no entitlement, email or identifier can be added (strict schema).
import { z } from "zod";
import { DRAFT_MAX_CHARS } from "@/passport/v2/draft";
import { ProfileSchema, TodaySchema, type ProfileV2, type TodayV2 } from "@/passport/v2/profile";

const Req = z
  .object({
    v: z.literal(2),
    profile: ProfileSchema,
    today: TodaySchema.optional(),
    exclude: z
      .array(
        z
          .string()
          .regex(/^lib-[a-z0-9-]+$/)
          .max(100),
      )
      .max(12)
      .optional(),
    clarifyScreensShown: z.number().int().min(0).max(10).optional(),
    rotation: z.number().int().min(0).max(1000).optional(),
  })
  .strict();

export type MatchRequest = {
  profile: ProfileV2;
  today?: TodayV2;
  exclude?: string[];
  clarifyScreensShown?: number;
  rotation?: number;
};

/** JSON text for the request, or null when it does not satisfy the strict schema or the 4096-character cap. */
export function serializeMatchRequest(r: unknown): string | null {
  const input = r as MatchRequest;
  const { name: _name, ...profile } = input.profile ?? ({} as ProfileV2);
  const parsed = Req.safeParse({ ...(input as object), v: 2, profile });
  if (!parsed.success) return null;
  const text = JSON.stringify(parsed.data);
  return text.length <= DRAFT_MAX_CHARS ? text : null;
}
