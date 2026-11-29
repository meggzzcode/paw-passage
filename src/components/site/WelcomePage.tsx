// The page after a verified purchase or restore. Everything shown is either verified (the library the server just
// delivered to this browser) or counted on this device. It asks for nothing: one obvious next step, then optional
// extras. The purchase code is never on this page or in its address.
import { useState } from "react";
import { AccessForm, LostCodeHelp } from "@/components/passport/AccessForms";
import { collections as allCollections } from "@/passport/content";
import { AppLink } from "@/components/shell/AppLink";
import { PURCHASE_CODE_NOTE, flags } from "@/config/commercial";
import { InstallCard } from "@/components/site/InstallCard";
import { useInstallEligible } from "@/components/site/useInstallEligibility";
import { hasProfile } from "@/components/passport/ProfileEditor";
import { members } from "@/passport/progress";
import { savedIdCount } from "@/passport/preview-view";
import { useEntitlement } from "@/passport/useEntitlement";
import { usePassport } from "@/passport/usePassport";
import type { Adventure } from "@/passport/schema";

const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Verified totals from the library the server delivered: counts only, nothing about any single adventure. */
export function unlockedTotals(premium: readonly Adventure[]): {
  adventures: number;
  collections: number;
} {
  return {
    adventures: premium.length,
    collections: allCollections.length,
  };
}

export function WelcomePage() {
  const ent = useEntitlement();
  const { ready, save, profile } = usePassport();
  const installEligible = useInstallEligible();
  // The sign-in form keeps the same key and place in the tree in every state, so signing in here (which flips the page
  // to its confirmed state) keeps the confirmation message and the shared-device choice on screen.
  const [submitted, setSubmitted] = useState(false);
  const signIn = (
    <div
      key="activate"
      className="ed-stack"
      data-testid="welcome-signin"
      onSubmitCapture={() => setSubmitted(true)}
    >
      <AccessForm kind="activate" embedded />
    </div>
  );

  if (!submitted && (ent.status === "checking" || (ent.status === "free" && ent.signedIn))) {
    return (
      <div className="pa-page">
        <h1 className="pa-h1">Welcome</h1>
        <p aria-busy="true" role="status">
          Checking your purchase...
        </p>
      </div>
    );
  }

  if (ent.status === "offline") {
    return (
      <div className="pa-page">
        <h1 className="pa-h1">Welcome</h1>
        <p className="pa-sub" role="status">
          We could not reach the site to check your purchase just now. Nothing is wrong with your
          purchase or your progress. Please try again in a while.
        </p>
        <p className="pp-cta-row">
          <AppLink to="/passport" className="pp-btn pp-btn-primary">
            Open my Passport
          </AppLink>
        </p>
      </div>
    );
  }

  if (ent.status !== "entitled") {
    return (
      <div className="pa-page ed-page-col ed-scope pv12-restore">
        <h1 className="ed-h1">Welcome to the Adventure Passport</h1>
        <p className="ed-lede">
          If you have just bought it, thank you. Enter your purchase code below to open the full
          Passport on this device.
        </p>
        <p className="ed-meta ed-read" data-testid="welcome-code-note">
          {PURCHASE_CODE_NOTE}
        </p>
        {signIn}
        <details className="ed-disclosure" data-testid="welcome-steps">
          <summary>Can't find your code?</summary>
          <LostCodeHelp bare />
        </details>
        <p className="ed-meta">
          You only buy once. On a new phone or computer, sign in with the same code; there is
          nothing more to pay. Questions? <AppLink to="/contact">Contact support</AppLink>.
        </p>
        <p className="ed-meta" data-testid="welcome-returning">
          Already signed in before? <AppLink to="/restore-access">Sign in</AppLink>
        </p>
        <p>
          <AppLink to="/unlock" className="ed-btn ed-btn-quiet">
            Not bought yet? See what is included
          </AppLink>
        </p>
      </div>
    );
  }

  const t = unlockedTotals(ent.premium);
  const saved = ready ? savedIdCount(save) : 0;
  const done = ready ? members(save.done).length : 0;
  const haveProfile = ready && hasProfile(profile);
  const next = haveProfile
    ? { to: "/discover", label: "Find my next adventure" }
    : { to: "/passport", label: "Open my Passport" };

  return (
    <div className="pa-page ed-page-col ed-scope pv12-restore">
      <div className="ed-head">
        <p className="ed-overline">Thank you</p>
        <h1 className="ed-h1">Welcome to the full Passport</h1>
        <p className="ed-lede">
          Your purchase is confirmed, and the Passport is yours to keep. Everything you have already
          done together is still here.
        </p>
      </div>
      {submitted && signIn}

      <section className="ed-stack" aria-labelledby="wl-unlocked-h">
        <h2 className="ed-h2" id="wl-unlocked-h">
          What's included
        </h2>
        <ul className="co-plain">
          {t.adventures > 0 ? (
            <li>
              {n(t.adventures, "more adventure", "more adventures")}
              {t.collections > 0 ? ` across ${n(t.collections, "collection", "collections")}` : ""},
              on top of your first adventure
            </li>
          ) : (
            <li>Your full library is loading</li>
          )}
          <li>Personalized picks, mystery reveals, filters and your own collections</li>
          <li>
            Personalized keepsakes from your own photos, and progress that follows you to your other
            devices
          </li>
        </ul>
      </section>

      <section className="ed-stack" aria-labelledby="wl-kept-h">
        <h2 className="ed-h2" id="wl-kept-h">
          Where you left off
        </h2>
        <ul className="co-plain">
          <li>
            {haveProfile
              ? `Your dog's profile is saved in the same passport.`
              : "Tell us about your dog and the picks will fit them."}
          </li>
          {done > 0 && <li>{n(done, "adventure", "adventures")} completed, with your stamps.</li>}
          {saved > 0 && (
            <li>
              You saved {n(saved, "preview", "previews")}, and{" "}
              {saved === 1 ? "its full adventure is" : "their full adventures are"} now open.
            </li>
          )}
        </ul>
      </section>

      <p className="wl-next pp-cta-row">
        <AppLink to={next.to} className="pp-btn pp-btn-primary">
          {next.label}
        </AppLink>
        {next.to === "/discover" && (
          <AppLink to="/passport" className="pp-textlink">
            or open my Passport
          </AppLink>
        )}
      </p>

      {(installEligible || flags.notifications) && <h2 className="ed-h2">Only if you like</h2>}
      <InstallCard />
      {flags.notifications && (
        <p className="ed-meta">
          Reminders are optional. If you ever want one, you can turn it on in My Passport. Nothing
          is switched on for you.
        </p>
      )}
    </div>
  );
}
