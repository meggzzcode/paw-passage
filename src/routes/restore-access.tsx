import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import type { AccessFailure } from "@/lib/passport-api";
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
  const [state, setState] = useState<{ done: boolean; error: AccessFailure | null }>({
    done: false,
    error: null,
  });
  const { done, error } = state;
  return (
    <Container>
      <div className="pa-page ed-page-col ed-scope pv12-restore">
        <h1 className="ed-h1">{done ? "You're signed in" : "Sign in to your Passport"}</h1>
        {!done && (
          <p className="ed-lede">
            You only need this on a new device, or when a sign-in expires, about every 30 days.
          </p>
        )}
        <AccessForm kind="restore" embedded onState={setState} />
        {error && (
          <p className="ed-meta ed-read" data-testid="restore-scope">
            Signing in restores your access and any progress you had synced. Anything saved only on
            another device doesn't transfer, so use Download my data there first.
          </p>
        )}
        {!done && (
          <>
            {!error && (
              <details className="ed-disclosure">
                <summary>Can't find your code?</summary>
                <LostCodeHelp bare />
              </details>
            )}
            <p className="ed-meta">
              Have a backup file instead? Open My Passport, then Account and privacy, then Restore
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
          </>
        )}
      </div>
    </Container>
  );
}
