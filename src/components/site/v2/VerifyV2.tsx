// /auth/verify: the emailed link is <origin>/auth/verify#t=<token> (docs/PHASE6-AUTH.md, verify page contract).
// The token is read from the URL fragment once, the fragment is scrubbed at once, and nothing happens until the customer clicks
// "Open my Passport" (a scanner that only loads this page consumes nothing). The token is held in a ref only: never in
// state that renders, storage, analytics, a query string or a log.
import { useEffect, useRef, useState } from "react";
import { AppLink } from "@/components/shell/AppLink";
import { P2Button, P2LinkButton } from "@/components/ui/v2/Button";
import { P2Notice } from "@/components/ui/v2/Notice";
import { redeemSignInToken, type RedeemResult } from "@/lib/auth-client";
import "@/design/v2/tokens.css";
import "@/design/v2/components.css";
import "@/design/v2/site.css";

/** Pulls `t` out of a location hash such as "#t=abc". Pure, for tests. */
export function tokenFromHash(hash: string): string | null {
  const m = /^#?(?:.*&)?t=([A-Za-z0-9_-]{16,256})(?:&.*)?$/.exec(hash);
  return m ? m[1]! : null;
}

type Phase = "reading" | "ready" | "missing" | "working" | "error";
const MESSAGE: Record<Extract<RedeemResult, { ok: false }>["reason"], string> = {
  invalid_or_expired_link: "That link has expired or was already used. Request a new one.",
  not_entitled:
    "We couldn't open a Passport with this link. Contact us if you think this is a mistake.",
  verification_unavailable:
    "We can't confirm your purchase right now. Your progress and memories are safe. Please try again in a little while.",
  unavailable: "We couldn't check your purchase just now. Please try again in a minute.",
  conflict: "This email can't be linked to this Passport. Contact us and we'll help.",
  network: "We couldn't reach the site. Check your connection and try again.",
};

export function VerifyV2() {
  const token = useRef<string | null>(null);
  const [phase, setPhase] = useState<Phase>("reading");
  const [error, setError] = useState<string>("");
  const [retryable, setRetryable] = useState(false);

  useEffect(() => {
    token.current = tokenFromHash(window.location.hash);
    // scrub the fragment immediately, whether or not a token was found
    try {
      window.history.replaceState(null, "", window.location.pathname);
    } catch {
      /* some embedded browsers refuse; the token is still never rendered or stored */
    }
    setPhase(token.current ? "ready" : "missing");
  }, []);

  async function open() {
    const t = token.current;
    if (!t) return setPhase("missing");
    setPhase("working");
    const r = await redeemSignInToken(t);
    if (r.ok) {
      token.current = null;
      window.location.assign(r.redirect);
      return;
    }
    // only a transient failure keeps the token for another try; a used or expired link never will work
    const transient =
      r.reason === "network" ||
      r.reason === "unavailable" ||
      r.reason === "verification_unavailable";
    if (!transient) token.current = null;
    setRetryable(transient);
    setError(MESSAGE[r.reason]);
    setPhase("error");
  }

  return (
    <div className="pp2 p2-page">
      <meta name="referrer" content="no-referrer" />
      <div className="p2-wrap">
        <div className="p2-auth">
          <h1>Open your Passport</h1>
          <div className="p2-auth-card p2-stack" aria-live="polite">
            {(phase === "ready" || phase === "working") && (
              <>
                <p>
                  Your sign-in link is ready. Tap the button to open your Passport on this device.
                </p>
                <P2Button large block loading={phase === "working"} onClick={() => void open()}>
                  Open my Passport
                </P2Button>
              </>
            )}
            {phase === "reading" && <p role="status">One moment...</p>}
            {phase === "missing" && (
              <>
                <P2Notice kind="error">
                  That link has expired or was already used. Request a new one.
                </P2Notice>
                <P2LinkButton to="/welcome" large>
                  Request a new link
                </P2LinkButton>
              </>
            )}
            {phase === "error" && (
              <>
                <P2Notice kind="error">{error}</P2Notice>
                {retryable && token.current ? (
                  <P2Button large block onClick={() => void open()}>
                    Try again
                  </P2Button>
                ) : (
                  <P2LinkButton to="/welcome" large>
                    Request a new link
                  </P2LinkButton>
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
          </ul>
        </div>
      </div>
    </div>
  );
}
