// The home page for a verified customer: the product title, one calm line, and the Discover controls directly. No price,
// purchase action, free pitch, marketing collage or restore link (a customer already has all of it). The visitor home
// stays in routes/index.tsx.
import { useEffect, useState, useSyncExternalStore } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Container } from "@/components/shell/Container";
import { AppLink } from "@/components/shell/AppLink";
import { useNavMode } from "@/components/shell/useNavMode";
import { DiscoverToday, TodayHead } from "@/components/passport/DiscoverToday";
import { hasLapsedSession, subscribeLapsed } from "@/passport/premium-client";
import { readToday, writeToday, type TodayState } from "@/passport/context";
import { usePassport } from "@/passport/usePassport";

export function ReturningHome() {
  const { ready } = usePassport();
  const navigate = useNavigate();
  // Today's choices are temporary (this tab only) and never touch the saved profile; Discover reads the same state.
  const [today, setToday] = useState<TodayState>(() => readToday());
  useEffect(() => writeToday(today), [today]);
  return (
    <Container>
      <div className="ed-page ed-page-col">
        <TodayHead id="home-h1" />
        {ready ? (
          <DiscoverToday
            state={today}
            onChange={setToday}
            onSeeMore={() => void navigate({ to: "/discover", search: { mode: "browse" } })}
          />
        ) : (
          <div aria-busy="true" />
        )}
      </div>
    </Container>
  );
}

/** True when this device remembers a purchase sign-in that has expired (the notice under the header says so). */
export function useLapsed(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const lapsed = useSyncExternalStore(subscribeLapsed, hasLapsedSession, () => false);
  return mounted && lapsed;
}

/**
 * What sits under the expired-sign-in notice for a device that remembers a purchase: a way back in, and none of the free
 * funnel (no "first adventure is free", no "no account needed", no quiz). The notice above carries the explanation.
 */
export function LapsedHome({ title = "Your Passport is waiting" }: { title?: string }) {
  return (
    <Container>
      <div className="ed-page ed-page-col" data-testid="lapsed-home">
        <header className="ed-head">
          <h1 id="home-h1" className="ed-home-h1">
            {title}
          </h1>
          <p className="ed-lede">Sign in with your purchase code to pick up where you left off.</p>
        </header>
        <div className="ed-actions">
          <AppLink to="/restore-access" className="ed-btn ed-btn-secondary">
            Sign in
          </AppLink>
        </div>
      </div>
    </Container>
  );
}

/** Shown while a returning browser's access is being confirmed: same footprint, no content to flash or contradict. */
export function HomeSkeleton() {
  return (
    <section
      className="pp-hero pp-hero-returning pp-home-skeleton"
      aria-busy="true"
      aria-label="Checking your access"
    >
      <Container>
        <p className="pp-fine ws-state" role="status">
          Checking your access...
        </p>
      </Container>
    </section>
  );
}

/**
 * Entitlement could not be verified (API error or offline) for a browser that holds an account flag. Calm and neutral:
 * it never shows the confirmed customer welcome, and offers no purchase, restore push or price. Retry re-checks access.
 */
export function AccessCheckFailed() {
  const { retry } = useNavMode();
  return (
    <Container>
      <div className="ed-page ed-page-col" data-testid="access-check-failed">
        <header className="ed-head">
          <h1 id="home-h1" className="ed-h1">
            We couldn't open your Passport. Try again, your progress is safe.
          </h1>
        </header>
        <div className="ed-actions">
          <button type="button" className="ed-btn ed-btn-primary" onClick={retry}>
            Retry
          </button>
        </div>
        <p className="ed-meta">
          Still stuck?{" "}
          <AppLink to="/contact" className="pp-textlink">
            Contact support
          </AppLink>
        </p>
      </div>
    </Container>
  );
}
