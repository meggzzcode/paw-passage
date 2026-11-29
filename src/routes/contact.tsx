import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/site/InfoPage";
import { ContactEmail } from "@/components/site/ContactEmail";
import { site } from "@/config/site";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/contact")({
  head: () =>
    pageHead({
      title: "Contact Paws & Passage",
      description:
        "Contact Paws & Passage about the Adventure Passport, a purchase or refund, a correction to a guide, or press.",
      path: "/contact",
    }),
  component: () => (
    <InfoPage
      title="We're here to help."
      crumb="Contact"
      intro="Have a question about your Adventure Passport, purchase or adventures? We'd love to hear from you."
    >
      <div className="ct-action">
        <ContactEmail subject="Hello from the Paws & Passage site" label="Email us" />
        <p className="ed-meta">
          {site.contactEmail}. Never send your purchase code, and please do not send photos of your
          dog.
        </p>
      </div>
      <div className="prose-article ct-guide">
        <h2>Need help signing in?</h2>
        <p>
          Find your purchase code or visit our <a href="/restore-access">Sign in</a> page.
        </p>
        <h2>Questions about a refund?</h2>
        <p>
          Read our <a href="/refund-policy">14-day refund policy</a>.
        </p>
        <h2>Your data</h2>
        <p>
          Once you are signed in, download or delete your synced Passport copy with the buttons on
          your Passport page. If you cannot sign in, or have a privacy question, email us. See our{" "}
          <a href="/privacy">privacy policy</a>.
        </p>
        <h2>Corrections and press</h2>
        <p>
          If a rule or detail in one of our guides has changed, tell us the page and what changed;
          see the <a href="/corrections">corrections log</a>. Press and business enquiries use the
          same address.
        </p>
      </div>
    </InfoPage>
  ),
});
