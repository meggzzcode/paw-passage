// Welcome and sign-in screens (docs/PHASE6-AUTH.md sections 2 and 5; design specification 6.6 and 6.17).
// Rules: the copy set comes from GET /api/auth/config; every email request gets the same answer whether or not the address has
// a Passport; no screen reveals who has purchased; a support route is on every state; no technical codes are shown.
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { AppLink } from "@/components/shell/AppLink";
import { P2Button, P2LinkButton } from "@/components/ui/v2/Button";
import { P2Notice } from "@/components/ui/v2/Notice";
import { V2Icon } from "@/components/ui/v2/icons";
import { PURCHASE_CODE_NOTE } from "@/config/commercial";
import { getDeviceOwner, noteSessionOwner } from "@/passport/device-owner";
import { getSave, importJson } from "@/passport/local-store";
import { entitlementGranted } from "@/passport/premium-client";
import { useEntitlement } from "@/passport/useEntitlement";
import { track } from "@/passport/events";
import { submitAccessCode, type AccessFailure } from "@/lib/passport-api";
import {
  requestEmailLink,
  requestSignInLink,
  useAuthConfig,
  type AuthConfig,
} from "@/lib/auth-client";
import "@/design/v2/tokens.css";
import "@/design/v2/components.css";
import "@/design/v2/site.css";

export const CODE_FAILURE: Record<AccessFailure, string> = {
  invalid_format:
    "That doesn't look like a purchase code. Copy it again from your Gumroad receipt.",
  invalid_code:
    "We couldn't open a Passport with that code. Check it and try again, or contact us and we'll help.",
  refunded:
    "We couldn't open a Passport with that code. Contact us if you think this is a mistake.",
  disputed: "Access is paused for now. Contact us if you think this is a mistake.",
  revoked: "We couldn't open a Passport with that code. Contact us if you think this is a mistake.",
  unavailable:
    "We can't confirm your purchase right now. Your progress and memories are safe. Please try again in a little while.",
  rate_limited: "Too many tries just now. Please wait a minute and try again.",
  misconfigured: "Sign-in isn't available just yet. Please try again later.",
  network: "We couldn't reach the site. Check your connection and try again.",
  error: "Something went wrong on our end. Please try again, or contact us.",
};

const EMAIL_FAILURE = {
  invalid_email: "Please enter a valid email address, like name@example.com.",
  rate_limited: "Too many requests just now. Please wait a minute and try again.",
  unavailable: "Email sign-in isn't available right now. You can use your purchase code instead.",
  network: "We couldn't reach the site. Check your connection and try again.",
} as const;

function useCooldown() {
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!until) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [until]);
  const left = until ? Math.max(0, Math.ceil((until - now) / 1000)) : 0;
  return {
    left,
    start: (s: number) => {
      setNow(Date.now());
      setUntil(Date.now() + s * 1000);
    },
  };
}

type EmailStage = { kind: "form" } | { kind: "sent"; email: string };

function EmailSignIn({
  cfg,
  onUseCode,
  buttonLabel,
}: {
  cfg: AuthConfig;
  onUseCode: () => void;
  buttonLabel: string;
}) {
  const [email, setEmail] = useState("");
  const [stage, setStage] = useState<EmailStage>({ kind: "form" });
  const [error, setError] = useState<keyof typeof EMAIL_FAILURE | null>(null);
  const [busy, setBusy] = useState(false);
  const cooldown = useCooldown();
  const input = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [announce, setAnnounce] = useState("");

  async function send(address: string) {
    setBusy(true);
    setError(null);
    const r = await requestSignInLink(address.trim());
    setBusy(false);
    if (!r.ok) {
      setError(r.reason);
      if (r.reason === "rate_limited") cooldown.start(r.retryAfterSeconds ?? 60);
      if (r.reason === "invalid_email") queueMicrotask(() => input.current?.focus());
      return;
    }
    cooldown.start(r.retryAfterSeconds);
    setStage({ kind: "sent", email: address.trim() });
    queueMicrotask(() => heading.current?.focus());
  }
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(email);
  };

  if (stage.kind === "sent")
    return (
      <div className="p2-stack" data-testid="email-sent">
        <h2 ref={heading} tabIndex={-1} style={{ outline: "none" }}>
          Check your inbox
        </h2>
        <P2Notice>{cfg.copy.genericEmailSent}</P2Notice>
        <p className="p2-meta">
          Can't find it? Look in your spam or promotions folder. The link works once and opens your
          Passport.
        </p>
        <div className="p2-actions">
          <P2Button
            variant="secondary"
            disabled={cooldown.left > 0 || busy}
            loading={busy}
            onClick={() => {
              setAnnounce("");
              void send(stage.email).then(() =>
                setAnnounce("We sent another link if that email has a Passport."),
              );
            }}
          >
            {cooldown.left > 0 ? `Resend in ${cooldown.left}s` : "Resend link"}
          </P2Button>
          <button type="button" className="p2-link" onClick={() => setStage({ kind: "form" })}>
            Change email
          </button>
        </div>
        <p role="status" className="p2-sr">
          {announce}
        </p>
        {error && <P2Notice kind="error">{EMAIL_FAILURE[error]}</P2Notice>}
        <ul className="p2-quiet-list">
          <li>
            <button type="button" className="p2-link" onClick={onUseCode}>
              Use your purchase code
            </button>
          </li>
          <li>
            <AppLink to="/contact" className="p2-link">
              Contact support
            </AppLink>
          </li>
        </ul>
      </div>
    );

  return (
    <form onSubmit={submit} noValidate aria-label="Sign in with email">
      <label className="p2-label" htmlFor="p2-email">
        Email address
      </label>
      <input
        ref={input}
        id="p2-email"
        className="p2-input"
        type="email"
        name="email"
        autoComplete="email"
        inputMode="email"
        value={email}
        aria-invalid={error === "invalid_email" || undefined}
        aria-describedby={error ? "p2-email-err" : "p2-email-help"}
        onChange={(e) => {
          setEmail(e.target.value);
          setError(null);
        }}
      />
      {error ? (
        <p id="p2-email-err" className="p2-field-error" role="alert">
          <V2Icon name="alert" />
          {EMAIL_FAILURE[error]}
        </p>
      ) : (
        <p id="p2-email-help" className="p2-help">
          We'll email a secure link that works once and expires in 15 minutes.
        </p>
      )}
      <div style={{ marginTop: "1rem" }}>
        <P2Button
          type="submit"
          large
          block
          loading={busy}
          disabled={cooldown.left > 0 && error === "rate_limited"}
        >
          {buttonLabel}
        </P2Button>
      </div>
      {error === "unavailable" && (
        <p style={{ marginTop: "0.75rem" }}>
          <button type="button" className="p2-link" onClick={onUseCode}>
            Use your purchase code
          </button>
        </p>
      )}
    </form>
  );
}

type Done = { csrf: string; reason: string } | null;

function CodeActivation({ cfg, heading }: { cfg: AuthConfig; heading?: string }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<AccessFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done>(null);
  const [conflict, setConflict] = useState(false);
  const [needEmail, setNeedEmail] = useState(false);
  const [email, setEmail] = useState("");
  const [linkState, setLinkState] = useState<"idle" | "busy" | "sent" | "failed">("idle");
  const [linkMsg, setLinkMsg] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await submitAccessCode("activate", code, getDeviceOwner() ? undefined : getSave());
    setBusy(false);
    if (!r.ok) return setError(r.reason);
    setCode("");
    const verdict = noteSessionOwner(r.owner);
    setConflict(verdict === "conflict");
    try {
      if (r.save && verdict !== "conflict") importJson(JSON.stringify(r.save));
    } catch {
      /* the server copy stays safe */
    }
    void entitlementGranted(r.csrf);
    track(r.reason === "activated" ? "purchase_confirmed" : "access_restored", {
      reason: r.reason,
    });
    setDone({ csrf: r.csrf, reason: r.reason });
  }

  async function link(e?: FormEvent) {
    e?.preventDefault();
    if (!done) return;
    setLinkState("busy");
    const r = await requestEmailLink(done.csrf, needEmail ? email.trim() : undefined);
    if (r.ok) {
      setLinkState("sent");
      setLinkMsg(
        r.sent ? cfg.copy.genericEmailSent : "Email sign-in is already set up for this Passport.",
      );
      return;
    }
    if (r.reason === "email_required") {
      setNeedEmail(true);
      setLinkState("idle");
      return;
    }
    setLinkState("failed");
    setLinkMsg(
      r.reason === "must_match"
        ? "That isn't the email address on your purchase. Please use the address you bought with."
        : r.reason === "invalid_email"
          ? EMAIL_FAILURE.invalid_email
          : r.reason === "rate_limited"
            ? EMAIL_FAILURE.rate_limited
            : EMAIL_FAILURE.unavailable,
    );
  }

  if (done)
    return (
      <div className="p2-stack" data-testid="code-done">
        <P2Notice>
          {conflict
            ? "You're signed in. This device still has someone else's saved progress, so nothing has been merged yet."
            : done.reason === "activated"
              ? "Your purchase is confirmed and your progress is now linked to it."
              : "You're signed in, and your saved progress is back."}
        </P2Notice>
        <div className="p2-actions">
          <P2LinkButton to="/discover" large>
            Explore adventures
          </P2LinkButton>
          <P2LinkButton to="/passport" variant="secondary" large>
            Open my Passport
          </P2LinkButton>
        </div>
        {linkState !== "sent" && (
          <form onSubmit={link} aria-label="Set up email sign-in">
            <h2 style={{ fontSize: "1.375rem" }}>Set up easy sign-in for next time</h2>
            <p className="p2-help" style={{ marginTop: 0 }}>
              We'll email a sign-in link, so you won't need your code again.
            </p>
            {needEmail && (
              <>
                <label className="p2-label" htmlFor="p2-link-email">
                  Email address
                </label>
                <input
                  id="p2-link-email"
                  className="p2-input"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </>
            )}
            <div style={{ marginTop: "0.75rem" }}>
              <P2Button type="submit" variant="secondary" loading={linkState === "busy"}>
                Email me a sign-in link
              </P2Button>
            </div>
          </form>
        )}
        {linkState === "sent" && <P2Notice>{linkMsg}</P2Notice>}
        {linkState === "failed" && <P2Notice kind="error">{linkMsg}</P2Notice>}
      </div>
    );

  return (
    <form onSubmit={submit} noValidate aria-label="Enter your purchase code" id="p2-code-form">
      {heading && <h2 style={{ fontSize: "1.375rem" }}>{heading}</h2>}
      <label className="p2-label" htmlFor="p2-code">
        Purchase code
      </label>
      <input
        id="p2-code"
        className="p2-input"
        type="text"
        name="purchase-code"
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        value={code}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "p2-code-err" : "p2-code-help"}
        onChange={(e) => {
          setCode(e.target.value);
          setError(null);
        }}
      />
      {error ? (
        <p id="p2-code-err" className="p2-field-error" role="alert">
          <V2Icon name="alert" />
          {CODE_FAILURE[error]}
        </p>
      ) : (
        <p id="p2-code-help" className="p2-help">
          It's in your Gumroad receipt. {PURCHASE_CODE_NOTE}
        </p>
      )}
      <div style={{ marginTop: "1rem" }}>
        <P2Button type="submit" large block loading={busy}>
          {cfg.copy.primaryAction}
        </P2Button>
      </div>
      <p style={{ marginTop: "0.75rem" }}>
        <AppLink to="/contact" className="p2-link">
          Can't find your code? Contact support
        </AppLink>
      </p>
    </form>
  );
}

/** /welcome (first access after purchase) and /restore-access (returning sign-in) share this one panel. */
export function AccessV2({ variant }: { variant: "welcome" | "restore" }) {
  const cfg = useAuthConfig();
  const ent = useEntitlement();
  const [showCode, setShowCode] = useState(false);
  const [showEmail, setShowEmail] = useState(false);
  const emailFirst = cfg.copy.mode === "email_first" || variant === "restore";
  const emailOk = cfg.emailSignIn;
  const paused = ent.status === "offline";

  const wrap = (children: React.ReactNode) => (
    <div className="pp2 p2-page">
      <div className="p2-wrap">
        <div className="p2-auth">{children}</div>
      </div>
    </div>
  );

  if (ent.status === "entitled" && ent.signedIn)
    return wrap(
      <div className="p2-auth-card p2-stack">
        <h1>You're signed in</h1>
        <p className="p2-lead">Your Passport is open on this device.</p>
        <div className="p2-actions">
          <P2LinkButton to="/discover" large>
            Explore adventures
          </P2LinkButton>
          <P2LinkButton to="/passport" variant="secondary" large>
            My Passport
          </P2LinkButton>
        </div>
      </div>,
    );

  const heading = variant === "welcome" ? cfg.copy.heading : "Sign in to your Passport";
  const body =
    variant === "welcome"
      ? cfg.copy.body
      : emailOk
        ? "Enter the email address linked to your Passport and we'll send a secure sign-in link."
        : "Enter your purchase code to pick up where you left off.";

  return wrap(
    <>
      <h1>{heading}</h1>
      <p className="p2-lead">{body}</p>
      {paused && <P2Notice kind="caution">{cfg.copy.temporaryIssue}</P2Notice>}
      <div className="p2-auth-card p2-stack" style={{ marginTop: "1rem" }}>
        {emailFirst && emailOk ? (
          <>
            <EmailSignIn
              cfg={cfg}
              onUseCode={() => setShowCode(true)}
              buttonLabel={variant === "welcome" ? cfg.copy.primaryAction : "Send my sign-in link"}
            />
            {!showCode && (
              <p style={{ margin: 0 }}>
                <button
                  type="button"
                  className="p2-link"
                  aria-expanded={false}
                  onClick={() => setShowCode(true)}
                >
                  {cfg.copy.mode === "email_first"
                    ? cfg.copy.secondaryAction
                    : "Use your purchase code instead"}
                </button>
              </p>
            )}
            {showCode && <CodeActivation cfg={cfg} heading="Use your purchase code" />}
          </>
        ) : (
          <>
            <CodeActivation cfg={cfg} />
            {emailOk && (
              <div>
                {!showEmail ? (
                  <button
                    type="button"
                    className="p2-link"
                    aria-expanded={false}
                    onClick={() => setShowEmail(true)}
                  >
                    {cfg.copy.returningAction}
                  </button>
                ) : (
                  <div className="p2-stack">
                    <h2 style={{ fontSize: "1.375rem" }}>{cfg.copy.returningAction}</h2>
                    <p className="p2-help" style={{ marginTop: 0 }}>
                      For customers who have already set up email sign-in.
                    </p>
                    <EmailSignIn
                      cfg={cfg}
                      onUseCode={() => setShowEmail(false)}
                      buttonLabel="Send my sign-in link"
                    />
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
      <ul className="p2-quiet-list">
        <li>
          <AppLink to="/contact" className="p2-link">
            Contact support
          </AppLink>
        </li>
        {variant === "welcome" ? (
          <li>
            <AppLink to="/unlock" className="p2-link">
              New here? See what's included
            </AppLink>
          </li>
        ) : (
          <li>
            <a
              className="p2-link"
              href="https://gumroad.com/license-key-lookup"
              rel="noopener noreferrer"
            >
              Find your purchase code (Gumroad)
            </a>
          </li>
        )}
      </ul>
    </>,
  );
}
