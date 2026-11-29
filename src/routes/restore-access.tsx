import { createFileRoute } from "@tanstack/react-router";
import { AppLink } from "@/components/shell/AppLink";
import { Container } from "@/components/shell/Container";
import { AccessForm, LostCodeHelp } from "@/components/passport/AccessForms";
import { useEntitlement } from "@/passport/useEntitlement";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/restore-access")({
  head: () =>
    pageHead({
      title: "Sign in",
      description:
        "Already have the Adventure Passport? Sign in with your purchase code to restore access on a new device.",
      path: "/restore-access",
      noindex: true,
    }),
  component: RestoreAccess,
});

function RestoreAccess() {
  const ent = useEntitlement();
  return (
    <Container>
      <div className="pa-page ed-page-col ed-scope pv12-restore">
        <h1 className="ed-h1">Sign in to your Passport</h1>
        <p className="ed-lede">
          You only need to do this on a new device, or after a device's sign-in expires. Each device
          stays signed in for about 30 days.
        </p>
        <AccessForm kind="restore" embedded />
        <p className="ed-meta ed-read" data-testid="restore-scope">
          Signing in brings back your access and the progress that was synced to your account.
          Progress that only exists on another device and never synced, and private records kept
          only on that device, do not transfer automatically. Your first adventure works without any
          code.
        </p>
        <details className="ed-disclosure">
          <summary>Can't find your code?</summary>
          <LostCodeHelp bare />
        </details>
        <p className="ed-meta">
          Have a backup file instead? Open My Passport, then Account and privacy, then Restore data
          from a backup. Still stuck? <AppLink to="/contact">Contact support</AppLink> with the
          email you bought with (never your code).
        </p>
        {!ent.signedIn && (
          <p className="ed-meta">
            Haven't bought it? <AppLink to="/unlock">See the Passport</AppLink>.
          </p>
        )}
        {!ent.signedIn && (
          <p className="ed-meta" data-testid="restore-new-buyer">
            Just bought it? <AppLink to="/welcome">Start here</AppLink>.
          </p>
        )}
      </div>
    </Container>
  );
}
