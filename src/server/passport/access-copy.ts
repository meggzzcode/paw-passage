// Which welcome / sign-in copy set applies, as plain data for the UI. Pure (no server imports) so a client can import it.
// Rule (section 20): email-first copy only when purchase-email activation is BOTH enabled and verified against the real
// Gumroad account (Phase 7). Until then the purchase-code copy is used and no email-only first access is promised.
export type AccessCopy = {
  mode: "email_first" | "purchase_code_first";
  heading: string;
  body: string;
  primaryAction: string;
  secondaryAction: string;
  /** Returning customers who already linked an email (shown in both modes). */
  returningAction: string;
  /** Shown after any email request, identical for known and unknown addresses. */
  genericEmailSent: string;
  /** Shown while access verification is temporarily unavailable. */
  temporaryIssue: string;
};

const COMMON = {
  heading: "Welcome to your Adventure Passport.",
  returningAction: "Sign in with email",
  genericEmailSent:
    "If that email has a Passport, we sent a sign-in link. It expires in 15 minutes.",
  temporaryIssue:
    "We can't confirm your purchase right now. Your progress and memories are safe. Please try again in a little while.",
};

export function accessCopyFor(o: {
  purchaseEmailEnabled: boolean;
  purchaseEmailVerified: boolean;
}): AccessCopy {
  if (o.purchaseEmailEnabled && o.purchaseEmailVerified)
    return {
      mode: "email_first",
      ...COMMON,
      body: "Enter the email address you used to purchase your Passport.",
      primaryAction: "Send my sign-in link",
      secondaryAction: "Have a purchase code instead?",
    };
  return {
    mode: "purchase_code_first",
    ...COMMON,
    body: "Enter the purchase code from your Gumroad receipt to open your Passport. You can then set up easy email sign-in for next time.",
    primaryAction: "Activate my Passport",
    secondaryAction: "Sign in with email",
  };
}
