import { createFileRoute } from "@tanstack/react-router";
import { Container } from "@/components/shell/Container";
import { WelcomePage } from "@/components/site/WelcomePage";
import { pageHead } from "@/lib/seo";
import { uiV2 } from "@/design/ui-flag";
import { AccessV2 } from "@/components/site/v2/AccessV2";

export const Route = createFileRoute("/welcome")({
  head: () =>
    pageHead({
      title: "Welcome to the full Passport",
      description: "Your purchase is confirmed. Here is what is unlocked and where to go next.",
      path: "/welcome",
      noindex: true,
    }),
  // Cutover guard (docs/PHASE6-UI.md): the approved access screens render when the welcome surface is enabled for this build.
  component: () =>
    uiV2("welcome") ? (
      <AccessV2 variant="welcome" />
    ) : (
      <Container>
        <WelcomePage />
      </Container>
    ),
});
