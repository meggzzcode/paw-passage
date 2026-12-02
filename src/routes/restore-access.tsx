import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import type { AccessFailure } from "@/lib/passport-api";
import { AppLink } from "@/components/shell/AppLink";
import { Container } from "@/components/shell/Container";
import { AccessForm, LostCodeHelp } from "@/components/passport/AccessForms";
import { useEntitlement } from "@/passport/useEntitlement";
import { pageHead } from "@/lib/seo";
import { uiV2 } from "@/design/ui-flag";
import { AccessV2 } from "@/components/site/v2/AccessV2";

export const Route = createFileRoute("/restore-access")({
  head: () =>
    pageHead({
      title: "Sign in",
      description:
        "Already have the Adventure Passport? Sign in with your purchase code to restore access on a new device.",
      path: "/restore-access",
      noindex: true,
    }),
  component: RestoreEntry,
});

/** Cutover guard (docs/PHASE6-UI.md). */
function RestoreEntry() {
  return uiV2("welcome") ? <AccessV2 variant="restore" /> : <RestoreAccess />;
}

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
          <p className="ed-lede">Enter your purchase code to pick up where you left off.</p>
        )}
        <AccessForm kind="restore" embedded onState={setState} />
        {error && (
          <p className="ed-meta ed-read" data-testid="restore-scope">
            Signing in restores your access and any progress you had synced. Anything saved only on
            another device doesn't transfer, so use Back up my Passport there first.
          </p>
        )}
        {!done && (
          <>
            {!error && <LostCodeHelp />}
            {!ent.signedIn && (
              <p className="ed-meta" data-testid="restore-new-buyer">
                New to the Adventure Passport?{" "}
                <AppLink to="/unlock">Explore what's included</AppLink>.
              </p>
            )}
          </>
        )}
      </div>
    </Container>
  );
}
