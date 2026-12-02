// Environment and deploy-context rules shared by every endpoint.
export type Env = {
  SESSION_SECRET?: string;
  PP_DATA_KEY?: string;
  GUMROAD_PRODUCT_ID?: string;
  PP_ALLOW_TEST_PROVIDER?: string;
  /** Push kill switch: notifications deliver only when this is exactly "true". */
  NOTIFICATIONS_ENABLED?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  /** Email sign-in (Phase 6). All server-side only; see docs/PHASE6-AUTH.md section 7. */
  RESEND_API_KEY?: string; // secret
  AUTH_EMAIL_FROM?: string; // e.g. "Paws & Passage <access@mail.example.com>" (verified sending domain)
  AUTH_EMAIL_REPLY_TO?: string;
  AUTH_EMAIL_ENABLED?: string; // exactly "true" turns real sending on
  AUTH_EMAIL_TRANSPORT?: string; // "mock" (non-production only): in-memory transport, no network
  AUTH_LINK_BASE_URL?: string; // public site origin used in emailed links (never taken from the request)
  /** Tier B (Gumroad Sales API purchase-email lookup). DISABLED until Phase 7 verification. */
  AUTH_PURCHASE_EMAIL_LOOKUP_ENABLED?: string;
  GUMROAD_SALES_API_VERIFIED?: string; // must equal "phase7-verified"
  GUMROAD_SALES_TOKEN?: string; // secret, scope view_sales only
};

export type DeployContext =
  "production" | "deploy-preview" | "branch-deploy" | "dev" | string | undefined;

/** Only a production deploy touches production data; everything else (previews, branch deploys, dev, unknown) is "preview". */
export const storeEnv = (ctx: DeployContext): "production" | "preview" =>
  ctx === "production" ? "production" : "preview";

export const customersStoreName = (ctx: DeployContext) => `customers-${storeEnv(ctx)}`;
export const premiumStoreName = (ctx: DeployContext) => `premium-${storeEnv(ctx)}`;

export const MIN_SECRET_LENGTH = 32;
export const SESSION_DAYS = 30;
export const REVERIFY_MS = 24 * 60 * 60 * 1000;
/** A re-check answering "invalid" revokes only after this many in a row, spanning at least INVALID_REVOKE_SPAN_MS (a wrong product id must not lock customers out at once). */
export const INVALID_REVOKE_COUNT = 3;
export const INVALID_REVOKE_SPAN_MS = 3 * 24 * 60 * 60 * 1000;
export const MAX_BODY_BYTES = 64 * 1024;

/** Netlify contexts that only ever serve synthetic preview content (never the production stores, see storeEnv). */
export const PREVIEW_CONTEXTS = ["branch-deploy", "deploy-preview"];

/**
 * Preview convenience: on a Netlify branch deploy or deploy preview, missing secrets fall back to fixed, PUBLIC,
 * throwaway values and the test provider is switched on, so a preview needs no environment variables.
 * Safe only because those contexts use the separate preview stores and must hold synthetic content only
 * (anyone who finds a preview URL could forge a preview session). Production and dev never use this.
 */
export function withPreviewDefaults(env: Env, ctx: DeployContext): Env {
  if (typeof ctx !== "string" || !PREVIEW_CONTEXTS.includes(ctx)) return env;
  const filler = [
    "pp",
    "preview",
    "only",
    "not",
    "a",
    "secret",
    "synthetic",
    "content",
    "only",
  ].join("-");
  return {
    ...env,
    SESSION_SECRET: env.SESSION_SECRET || `${filler}-session`,
    PP_DATA_KEY: env.PP_DATA_KEY || `${filler}-data`,
    PP_ALLOW_TEST_PROVIDER: env.PP_ALLOW_TEST_PROVIDER || "1",
  };
}
