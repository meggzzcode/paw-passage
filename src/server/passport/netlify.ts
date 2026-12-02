// Wires the handler to Netlify Blobs and the real environment. Kept separate so tests never import @netlify/blobs.
import { getStore } from "@netlify/blobs";
import { bundledLibrary } from "./bundled-library";
import { createApi, type ApiDeps } from "./api";
import { customersStoreName, premiumStoreName, withPreviewDefaults, type Env } from "./config";
import { BlobsKV, type BlobStoreLike } from "./kv";
import { createRateLimiter } from "./limits";
import { selectProvider } from "./provider";
import { selectEmailTransport } from "./email-resend";
import { createGumroadSalesLookup } from "./purchase-email-lookup";
import { syntheticPreviewsEnabled } from "./synthetic-previews";
import { libraryV2Cached } from "./library-v2";
import { resolveFlags } from "../../passport/flag-guard";
import { tolerantCodec, v3Codec, type SaveCodec } from "./save-codec";

// Module-level so counters survive between requests handled by the same function instance.
const accessLimiter = createRateLimiter({ windowMs: 60_000, max: 12 });
const generalLimiter = createRateLimiter({ windowMs: 60_000, max: 120 });

/**
 * Save codec for this deploy. DEFAULT: the tolerant reader (N-1 release; v3 is read and carried through, never created). v3 writes are
 * decided by the single flag guard (src/passport/flag-guard.ts): the new library on together with the new UI, the runtime file, a valid
 * PP_RELEASE_CUTOVER_AT and PP_SAVE_V3_WRITES=on. Anything else stays tolerant. Rollback: unset the flag; v3 records stay readable.
 */
export function selectSaveCodec(
  env: Record<string, string | undefined>,
  lib: ReturnType<typeof libraryV2Cached>,
): SaveCodec {
  const f = resolveFlags(env, { runtimePresent: lib !== null });
  if (!f.v3Writes || !lib) return tolerantCodec();
  return v3Codec({ cores: lib.rewardCores, cutoverAt: Number(env["PP_RELEASE_CUTOVER_AT"]) });
}

export type NetlifyContextLike = { ip?: string; deploy?: { context?: string } };

export function handleNetlify(req: Request, context: NetlifyContextLike): Promise<Response> {
  const ctx = context.deploy?.context ?? process.env["CONTEXT"];
  const env = withPreviewDefaults(process.env as Env, ctx);
  const strong = (name: string) =>
    new BlobsKV(getStore({ name, consistency: "strong" }) as unknown as BlobStoreLike);
  const email = selectEmailTransport(env, ctx);
  // Single guard: new UI + new library together, v3 only with everything it needs; anything inconsistent behaves as fully off.
  const wantV2 = resolveFlags(process.env, { runtimePresent: true }).libraryEndpoints;
  // The runtime file (about 1 MB) is read only when a flag needs it, once per function instance.
  const lib = wantV2 || process.env["PP_SAVE_V3_WRITES"] === "on" ? libraryV2Cached() : null;
  const decision = resolveFlags(process.env, { runtimePresent: lib !== null });
  const deps: ApiDeps = {
    saveCodec: selectSaveCodec(process.env, lib),
    // The new library is served only when the single cutover flag is on (default off: current behaviour).
    libraryV2: decision.libraryEndpoints ? lib : null,
    emailTransport: email.transport,
    purchaseLookup: createGumroadSalesLookup({ env }),
    linkBase: env.AUTH_LINK_BASE_URL || process.env["URL"] || "",
    customers: strong(customersStoreName(ctx)),
    premium: strong(premiumStoreName(ctx)),
    bundled: bundledLibrary(),
    provider: selectProvider(env, ctx),
    secret: env.SESSION_SECRET,
    dataKey: env.PP_DATA_KEY,
    notifEnv: {
      NOTIFICATIONS_ENABLED: env.NOTIFICATIONS_ENABLED,
      VAPID_PUBLIC_KEY: env.VAPID_PUBLIC_KEY,
      VAPID_PRIVATE_KEY: env.VAPID_PRIVATE_KEY,
      VAPID_SUBJECT: env.VAPID_SUBJECT,
    },
    ip: context.ip ?? req.headers.get("x-nf-client-connection-ip") ?? undefined,
    syntheticPreviews: syntheticPreviewsEnabled(ctx),
    accessLimiter,
    generalLimiter,
  };
  return createApi(deps).handle(req);
}
