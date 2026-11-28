import { createFileRoute } from "@tanstack/react-router";
import { AppLink } from "@/components/shell/AppLink";
import { Container } from "@/components/shell/Container";
import { AccessForm, LostCodeHelp } from "@/components/passport/AccessForms";
import { useEntitlement } from "@/passport/useEntitlement";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/restore-access")({
  head: () =>
    pageHead({
      title: "Sign in or activate",
      description: "Already have the Adventure Passport? Restore access on a new device.",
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
        <h1 className="ed-h1">Sign in or activate</h1>
        <p className="ed-lede">
          Bought the Passport already? Enter your purchase code to get back in. Each device stays
          signed in for about 30 days.
        </p>
        <AccessForm kind="restore" />
        <p className="ed-meta ed-read" data-testid="restore-scope">
          Signing in brings back your access and the progress that was synced to your account.
          Progress that only exists on another device and never synced, and private records kept
          only on that device, do not transfer automatically. Your first adventure works without any
          code.
        </p>
        <p className="ed-meta ed-read">
          Have a backup file instead? That is a separate step: open My Passport, then Account and
          privacy, then Restore data from a backup.
        </p>
        <LostCodeHelp />
        <p className="ed-meta">
          Still stuck?{" "}
          <AppLink to="/contact" className="pa-linkbtn">
            Contact support
          </AppLink>{" "}
          with the email you bought with (never your code).
        </p>
        {!ent.signedIn && (
          <p className="ed-meta">
            Haven't bought it? Your first adventure works without any code, and needs no account.{" "}
            <AppLink to="/unlock" className="pa-linkbtn">
              See the Passport
            </AppLink>
            .
          </p>
        )}
      </div>
    </Container>
  );
}
