// The single guard over the coordinated cutover flags (docs/PHASE6-INTEGRATION.md section 2). Pure, no imports with side effects: used
// by the function at run time (netlify.ts), by `scripts/check-flags.mjs` before the build, and by the tests (truth table).
// FAIL CLOSED: a partial or inconsistent combination never turns anything on. Defaults (nothing set) are exactly today's behaviour.
//   VITE_UI_V2          build time (client): off | all (1, true, all) | a surface list = PARTIAL
//   VITE_LIBRARY_V2     build time (client content ladder) AND run time (function): on | off
//   PP_SAVE_V3_WRITES   run time (function): "on" asks the server to write Save v3
//   PP_RELEASE_CUTOVER_AT run time: epoch ms of the release (needed for v3)
//   runtime file        run time: the server-only library file must be present
// Rules: the new UI and the new library go together (both or neither; a surface list is partial and counts as inconsistent);
// v3 writes need the new library on, the runtime file and a valid cutover time (the tolerant reader is always present in this release);
// email sign-in and Tier B only ever fall back to OFF (the key path is unaffected in every row).
import { libraryV2On } from "./library-cutover.ts";

export type Env = Record<string, string | undefined>;
export type UiState = "off" | "all" | "partial";

export function uiState(value: unknown): UiState {
  const v = String(value ?? "")
    .trim()
    .toLowerCase();
  if (!v || v === "0" || v === "off" || v === "false") return "off";
  if (v === "1" || v === "all" || v === "true") return "all";
  return "partial";
}

export interface FlagDecision {
  /** Serve /api/discovery/match, /api/library/* and use the new library everywhere. */
  libraryEndpoints: boolean;
  /** The server may write Save v3 (otherwise the tolerant reader: v3 read and carried, never created). */
  v3Writes: boolean;
  /** Email sign-in may send for real (otherwise the key path only). */
  emailSignIn: boolean;
  /** Tier B purchase-email lookup. */
  tierB: boolean;
  /** True when every requested flag took effect; false means something was refused (see reasons). */
  consistent: boolean;
  reasons: string[];
}

export function resolveFlags(env: Env, o: { runtimePresent: boolean }): FlagDecision {
  const reasons: string[] = [];
  const ui = uiState(env["VITE_UI_V2"]);
  const lib = libraryV2On(env["VITE_LIBRARY_V2"]);
  const v3Asked = env["PP_SAVE_V3_WRITES"] === "on";
  const cutoverAt = Number(env["PP_RELEASE_CUTOVER_AT"]);
  const cutoverOk = Number.isFinite(cutoverAt) && cutoverAt > 0;

  let both = false;
  if (ui === "partial") reasons.push("ui_partial");
  else if ((ui === "all") !== lib) reasons.push(lib ? "library_without_ui" : "ui_without_library");
  else both = lib; // all/on, or off/off
  const runtime = both && o.runtimePresent;
  if (both && !o.runtimePresent) reasons.push("library_runtime_missing");

  let v3 = false;
  if (v3Asked) {
    if (!runtime) reasons.push("v3_without_library");
    else if (!cutoverOk) reasons.push("v3_without_cutover_time");
    else v3 = true;
  } else if (env["PP_RELEASE_CUTOVER_AT"] && !both) reasons.push("cutover_time_without_library");

  const emailAsked = env["AUTH_EMAIL_ENABLED"] === "true";
  const emailOk = !!env["RESEND_API_KEY"] && !!env["AUTH_EMAIL_FROM"];
  if (emailAsked && !emailOk) reasons.push("email_incomplete");
  const tierAsked = env["AUTH_PURCHASE_EMAIL_LOOKUP_ENABLED"] === "true";
  const tierOk =
    env["GUMROAD_SALES_API_VERIFIED"] === "phase7-verified" && !!env["GUMROAD_SALES_TOKEN"];
  if (tierAsked && !tierOk) reasons.push("tier_b_unverified");

  return {
    libraryEndpoints: runtime,
    v3Writes: v3,
    emailSignIn: emailAsked && emailOk,
    tierB: tierAsked && tierOk,
    consistent: reasons.length === 0,
    reasons,
  };
}

/** Build-time check (no runtime file known): the inconsistent combinations that must stop a build. Returns the reasons, empty when fine. */
export function buildFlagProblems(env: Env): string[] {
  return resolveFlags(env, { runtimePresent: true }).reasons.filter(
    (r) => !["email_incomplete", "tier_b_unverified"].includes(r),
  );
}
