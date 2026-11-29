import { createFileRoute } from "@tanstack/react-router";
import { InfoPage } from "@/components/site/InfoPage";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/refund-policy")({
  head: () =>
    pageHead({
      title: "Refund policy",
      description:
        "How refunds work for the full Adventure Passport: how to ask, what happens to your access and your progress, and where to get help.",
      path: "/refund-policy",
    }),
  component: () => (
    <InfoPage
      title="Refund policy"
      updated="2026-11-28"
      body={`The full Adventure Passport is a one-time purchase, sold through our checkout provider, Gumroad, with a **14-day money-back guarantee**.

## The 14-day money-back guarantee

If the Passport is not for you, request a refund within 14 days of purchase and it is refunded to your original payment method through our checkout provider. This is the guarantee configured on the Gumroad product, and it is shown on the checkout page before you pay.

This does not affect any statutory rights you may have under consumer law, such as withdrawal rights in the EU and UK.

## How to ask

Email [hello@pawsandpassage.com](mailto:hello@pawsandpassage.com) or use the link on your Gumroad receipt, and tell us the email address you used to buy and the date of the purchase. Do not send your purchase code. The refund is issued through Gumroad, to your original payment method. Gumroad's own timing applies to when the money reaches you. You can also [contact us](/contact).

## What happens to your access

When a purchase is refunded, access to the full Passport for that purchase is switched off. Our server re-checks purchases at most once a day, when you use the Passport, so this can take up to about a day after the refund. You can keep using the free Passport.

## What happens to your progress

Your progress is yours. It stays on your device, and your synced copy is kept unless you delete it. Adventures you completed from the full library stay in your history. Keepsake images you already saved are yours and stay on your device. You can download or delete your data any time from your Passport page. See our [privacy policy](/privacy).

## If something went wrong

If you were charged but cannot unlock the Passport, try [signing in](/restore-access) first, with the purchase code from your purchase email, then [contact us](/contact). A payment dispute or chargeback with your bank also switches access off, so please contact us first.`}
    />
  ),
});
