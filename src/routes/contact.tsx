import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/site/InfoPage";
import { ContactEmail } from "@/components/site/ContactEmail";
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
      title="Contact"
      intro="A question about the Passport, a purchase, or something out of date? We'd like to hear from you."
    >
      <div className="ct-action">
        <ContactEmail subject="Hello from the Paws & Passage site" />
        <p className="ed-meta">
          Email only: there is no phone line, chat or contact form. Please do not send photos of
          your dog; the Passport never needs them.
        </p>
      </div>
      <div className="prose-article ct-guide">
        <h2>Purchases and access</h2>
        <p>
          First try <a href="/restore-access">signing in</a> with your purchase code. If that does
          not work, email us the address you bought with, the date, and which device and browser you
          used. Never send your purchase code. For refunds, see our{" "}
          <a href="/refund-policy">refund policy</a>.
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
