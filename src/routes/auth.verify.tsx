import { createFileRoute } from "@tanstack/react-router";
import { VerifyV2 } from "@/components/site/v2/VerifyV2";
import { pageHead } from "@/lib/seo";

// New route: only the new sign-in emails link here, so it needs no cutover guard. The token travels in the URL fragment.
export const Route = createFileRoute("/auth/verify")({
  head: () => ({
    ...pageHead({
      title: "Open your Passport",
      description: "Open your Adventure Passport with your secure sign-in link.",
      path: "/auth/verify",
      noindex: true,
    }),
  }),
  component: VerifyV2,
});
