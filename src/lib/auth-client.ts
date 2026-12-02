// Client for the passwordless sign-in endpoints (docs/PHASE6-AUTH.md section 2). Plain same-origin fetch, JSON only.
// Nothing here logs, stores or reports an email address or a token; the token lives in one function argument.
import { useEffect, useState } from "react";
import { getDeviceOwner, noteSessionOwner } from "@/passport/device-owner";
import { getSave, importJson } from "@/passport/local-store";
import { entitlementGranted } from "@/passport/premium-client";

export type AccessCopy = {
  mode: "email_first" | "purchase_code_first";
  heading: string;
  body: string;
  primaryAction: string;
  secondaryAction: string;
  returningAction: string;
  genericEmailSent: string;
  temporaryIssue: string;
};
export type AuthConfig = {
  emailSignIn: boolean;
  firstAccess: "email" | "purchase_code";
  copy: AccessCopy;
};

/** What the page shows before the server has answered, and if it never does: the truthful purchase-code copy. */
export const DEFAULT_AUTH_CONFIG: AuthConfig = {
  emailSignIn: false,
  firstAccess: "purchase_code",
  copy: {
    mode: "purchase_code_first",
    heading: "Welcome to your Adventure Passport.",
    body: "Enter the purchase code from your Gumroad receipt to open your Passport. You can then set up easy email sign-in for next time.",
    primaryAction: "Activate my Passport",
    secondaryAction: "Sign in with email",
    returningAction: "Sign in with email",
    genericEmailSent:
      "If that email has a Passport, we sent a sign-in link. It expires in 15 minutes.",
    temporaryIssue:
      "We can't confirm your purchase right now. Your progress and memories are safe. Please try again in a little while.",
  },
};

async function json(res: Response): Promise<Record<string, unknown>> {
  try {
    const v = (await res.json()) as unknown;
    return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function getAuthConfig(): Promise<AuthConfig> {
  try {
    const res = await fetch("/api/auth/config", { credentials: "same-origin" });
    const b = await json(res);
    if (!res.ok || b["ok"] !== true || typeof b["copy"] !== "object" || !b["copy"])
      return DEFAULT_AUTH_CONFIG;
    return {
      emailSignIn: b["emailSignIn"] === true,
      firstAccess: b["firstAccess"] === "email" ? "email" : "purchase_code",
      copy: { ...DEFAULT_AUTH_CONFIG.copy, ...(b["copy"] as Partial<AccessCopy>) },
    };
  } catch {
    return DEFAULT_AUTH_CONFIG;
  }
}

/** The server's sign-in capability. Server render and first client render use the default, so hydration matches. */
export function useAuthConfig(): AuthConfig {
  const [cfg, setCfg] = useState<AuthConfig>(DEFAULT_AUTH_CONFIG);
  useEffect(() => {
    let live = true;
    void getAuthConfig().then((c) => live && setCfg(c));
    return () => {
      live = false;
    };
  }, []);
  return cfg;
}

export type SignInRequestResult =
  | { ok: true; retryAfterSeconds: number }
  | {
      ok: false;
      reason: "invalid_email" | "rate_limited" | "unavailable" | "network";
      retryAfterSeconds?: number;
    };

export async function requestSignInLink(email: string): Promise<SignInRequestResult> {
  try {
    const res = await fetch("/api/auth/signin/request", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const b = await json(res);
    if (res.ok && b["ok"] === true)
      return {
        ok: true,
        retryAfterSeconds: typeof b["retryAfterSeconds"] === "number" ? b["retryAfterSeconds"] : 60,
      };
    if (res.status === 400) return { ok: false, reason: "invalid_email" };
    if (res.status === 429) {
      const ra = Number(res.headers.get("retry-after"));
      return {
        ok: false,
        reason: "rate_limited",
        retryAfterSeconds: Number.isFinite(ra) && ra > 0 ? ra : 60,
      };
    }
    return { ok: false, reason: "unavailable" };
  } catch {
    return { ok: false, reason: "network" };
  }
}

export type RedeemResult =
  | { ok: true; redirect: string }
  | {
      ok: false;
      reason:
        | "invalid_or_expired_link"
        | "not_entitled"
        | "verification_unavailable"
        | "unavailable"
        | "conflict"
        | "network";
    };

/** POST /api/auth/redeem. Adds the browser's own local save only when it is not another customer's (same rule as key activation). */
export async function redeemSignInToken(token: string): Promise<RedeemResult> {
  const send = (withSave: boolean) =>
    fetch("/api/auth/redeem", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(withSave ? { token, localSave: getSave() } : { token }),
    });
  try {
    let res = await send(!getDeviceOwner());
    let b = await json(res);
    if (!res.ok && b["error"] === "bad_local_save") {
      res = await send(false);
      b = await json(res);
    }
    if (res.ok && b["ok"] === true) {
      const verdict = noteSessionOwner(typeof b["owner"] === "string" ? b["owner"] : "");
      try {
        if (b["save"] && verdict !== "conflict") importJson(JSON.stringify(b["save"]));
      } catch {
        /* the server copy stays safe */
      }
      void entitlementGranted(typeof b["csrf"] === "string" ? b["csrf"] : "");
      return {
        ok: true,
        redirect: typeof b["redirect"] === "string" ? b["redirect"] : "/passport",
      };
    }
    const error = typeof b["error"] === "string" ? b["error"] : "";
    if (error === "invalid_or_expired_link")
      return { ok: false, reason: "invalid_or_expired_link" };
    if (error === "not_entitled")
      return {
        ok: false,
        reason:
          b["reason"] === "verification_unavailable" ? "verification_unavailable" : "not_entitled",
      };
    if (error === "email_in_use" || error === "email_already_linked")
      return { ok: false, reason: "conflict" };
    return { ok: false, reason: "unavailable" };
  } catch {
    return { ok: false, reason: "network" };
  }
}

/** After a purchase-code activation: ask for the first email link (signed in, CSRF). */
export async function requestEmailLink(
  csrf: string,
  email?: string,
): Promise<
  | {
      ok: true;
      sent: boolean;
      maskedEmail?: string | undefined;
      retryAfterSeconds?: number | undefined;
    }
  | {
      ok: false;
      reason: "email_required" | "invalid_email" | "must_match" | "rate_limited" | "unavailable";
    }
> {
  try {
    const res = await fetch("/api/auth/email/link", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json", "x-pp-csrf": csrf },
      body: JSON.stringify(email ? { email } : {}),
    });
    const b = await json(res);
    if (res.ok && b["ok"] === true)
      return {
        ok: true,
        sent: b["sent"] !== false,
        maskedEmail: typeof b["maskedEmail"] === "string" ? b["maskedEmail"] : undefined,
        retryAfterSeconds:
          typeof b["retryAfterSeconds"] === "number" ? b["retryAfterSeconds"] : undefined,
      };
    const e = typeof b["error"] === "string" ? b["error"] : "";
    if (e === "email_required") return { ok: false, reason: "email_required" };
    if (e === "invalid_email") return { ok: false, reason: "invalid_email" };
    if (e === "email_must_match_purchase") return { ok: false, reason: "must_match" };
    if (res.status === 429) return { ok: false, reason: "rate_limited" };
    return { ok: false, reason: "unavailable" };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
