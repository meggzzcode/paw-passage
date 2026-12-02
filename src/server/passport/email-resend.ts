// Transactional access-email delivery. Everything behind the EmailTransport interface:
//  - MockTransport: in-memory outbox, no network, no account. Used by tests and local dev.
//  - ResendTransport: the real adapter (POST https://api.resend.com/emails). Reads RESEND_API_KEY / AUTH_EMAIL_FROM only
//    on the server and is never constructed unless explicitly enabled. NOT exercised against the real service in Phase 6.
// Authentication messages only: no marketing, no tracking. Resend's open/click tracking is a per-DOMAIN dashboard
// setting (the send API has no per-message switch), so it MUST be off for the sending domain (Phase 7 checklist), and
// the link in the message is a plain URL with no redirect wrapper. Tokens are never logged here.
import type { DeployContext, Env } from "./config";

export type AccessEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Stable per message so a retried request cannot send twice (Resend Idempotency-Key). */
  idempotencyKey: string;
};
export type SendResult = { ok: true } | { ok: false; retryable: boolean };
export interface EmailTransport {
  readonly name: "resend" | "mock";
  send(msg: AccessEmail): Promise<SendResult>;
}

export class MockTransport implements EmailTransport {
  readonly name = "mock" as const;
  outbox: AccessEmail[] = [];
  /** Test hook: make the next send(s) fail. */
  failWith: SendResult | null = null;
  async send(msg: AccessEmail): Promise<SendResult> {
    await Promise.resolve();
    if (this.failWith) return this.failWith;
    this.outbox.push(msg);
    return { ok: true };
  }
}

export const RESEND_URL = "https://api.resend.com/emails";

export function createResendTransport(opts: {
  apiKey: string;
  from: string;
  replyTo?: string | undefined;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): EmailTransport {
  const doFetch = opts.fetchImpl ?? fetch;
  return {
    name: "resend",
    async send(m) {
      try {
        const res = await doFetch(RESEND_URL, {
          method: "POST",
          headers: {
            authorization: `Bearer ${opts.apiKey}`,
            "content-type": "application/json",
            "idempotency-key": m.idempotencyKey,
          },
          body: JSON.stringify({
            from: opts.from,
            to: [m.to],
            subject: m.subject,
            text: m.text,
            html: m.html,
            ...(opts.replyTo ? { reply_to: opts.replyTo } : {}),
          }),
          signal: AbortSignal.timeout(opts.timeoutMs ?? 6000),
        });
        if (res.ok) return { ok: true };
        return { ok: false, retryable: res.status >= 500 || res.status === 429 };
      } catch {
        return { ok: false, retryable: true };
      }
    },
  };
}

export type EmailSetup = { transport: EmailTransport | null; mode: "resend" | "mock" | "off" };

/**
 * Chooses delivery from the environment.
 *  - AUTH_EMAIL_TRANSPORT=mock (non-production contexts only): the mock.
 *  - AUTH_EMAIL_ENABLED=true plus RESEND_API_KEY and AUTH_EMAIL_FROM: the real adapter.
 *  - Anything else: off (email sign-in answers 503 and the purchase-code path keeps working).
 */
export function selectEmailTransport(
  env: Env,
  ctx: DeployContext,
  fetchImpl?: typeof fetch,
): EmailSetup {
  if (env.AUTH_EMAIL_TRANSPORT === "mock" && ctx !== "production" && ctx !== undefined)
    return { transport: new MockTransport(), mode: "mock" };
  if (env.AUTH_EMAIL_ENABLED === "true" && env.RESEND_API_KEY && env.AUTH_EMAIL_FROM)
    return {
      transport: createResendTransport({
        apiKey: env.RESEND_API_KEY,
        from: env.AUTH_EMAIL_FROM,
        replyTo: env.AUTH_EMAIL_REPLY_TO,
        ...(fetchImpl ? { fetchImpl } : {}),
      }),
      mode: "resend",
    };
  return { transport: null, mode: "off" };
}

const COPY = {
  signin: {
    subject: "Your Paws & Passage sign-in link",
    lead: "Use this link to sign in to your Adventure Passport.",
  },
  link: {
    subject: "Confirm your email for Paws & Passage",
    lead: "Use this link to confirm this email address for your Adventure Passport.",
  },
  first_access: {
    subject: "Open your Adventure Passport",
    lead: "Use this link to open your Adventure Passport.",
  },
} as const;

/** The link goes to a page that reads the token from the URL fragment and asks for one explicit click before redeeming. */
export const verifyUrl = (base: string, token: string): string =>
  `${base.replace(/\/+$/, "")}/auth/verify#t=${token}`;

export function buildAccessEmail(
  purpose: keyof typeof COPY,
  base: string,
  token: string,
  to: string,
  idempotencyKey: string,
): AccessEmail {
  const c = COPY[purpose];
  const url = verifyUrl(base, token);
  const text = `${c.lead}\n\n${url}\n\nThis link works once and expires in 15 minutes. If you didn't ask for it, you can ignore this email.`;
  const html = `<p>${c.lead}</p><p><a href="${url}">Open my Passport</a></p><p>This link works once and expires in 15 minutes. If you didn't ask for it, you can ignore this email.</p>`;
  return { to, subject: c.subject, text, html, idempotencyKey };
}
