// Shared harness for the Phase 6 authentication tests (not a test file itself).
import { createApi } from "../server/passport/api";
import { MockTransport, type EmailTransport } from "../server/passport/email-resend";
import { MemoryKV } from "../server/passport/kv";
import { createRateLimiter } from "../server/passport/limits";
import { TestProvider } from "../server/passport/provider";
import type { PurchaseEmailLookup } from "../server/passport/purchase-email-lookup";

export const ORIGIN = "https://pawsandpassage.test";
export const SECRET = "s".repeat(48);
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

export function world(
  o: {
    customers?: MemoryKV;
    clock?: { t: number };
    transport?: EmailTransport | null;
    lookup?: PurchaseEmailLookup;
    ip?: string;
  } = {},
) {
  const customers = o.customers ?? new MemoryKV();
  const premium = new MemoryKV();
  const provider = new TestProvider({ PP_ALLOW_TEST_PROVIDER: "1" }, "dev");
  const clock = o.clock ?? { t: 1_800_000_000_000 };
  const mail = new MockTransport();
  const logs: string[] = [];
  const sleeps: number[] = [];
  const api = createApi({
    customers,
    premium,
    provider,
    secret: SECRET,
    now: () => clock.t,
    ip: o.ip ?? "9.9.9.9",
    accessLimiter: createRateLimiter({ windowMs: 60_000, max: 10_000 }),
    generalLimiter: createRateLimiter({ windowMs: 60_000, max: 10_000 }),
    log: (e, f) => logs.push(JSON.stringify({ e, ...f })),
    emailTransport: o.transport === undefined ? mail : o.transport,
    ...(o.lookup ? { purchaseLookup: o.lookup } : {}),
    linkBase: ORIGIN,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
  });
  return { api, customers, provider, clock, mail, logs, sleeps };
}
export type W = ReturnType<typeof world>;

export async function call(
  w: Pick<W, "api">,
  method: string,
  path: string,
  o: { cookie?: string; csrf?: string; body?: unknown } = {},
) {
  const headers: Record<string, string> = { "content-type": "application/json", origin: ORIGIN };
  if (o.cookie) headers["cookie"] = o.cookie;
  if (o.csrf) headers["x-pp-csrf"] = o.csrf;
  const init: RequestInit = { method, headers };
  if (method !== "GET") init.body = JSON.stringify(o.body ?? {});
  const res = await w.api.handle(new Request(`${ORIGIN}${path}`, init));
  const text = await res.text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { res, status: res.status, json: (text ? JSON.parse(text) : {}) as Record<string, any> };
}

export const tokenFrom = (text: string): string => /#t=([A-Za-z0-9_-]{43})/.exec(text)![1]!;
export const decode = (setCookie: string) =>
  JSON.parse(Buffer.from(setCookie.split("=")[1]!.split(".")[0]!, "base64url").toString()) as {
    cus: string;
    sid: string;
    exp: number;
  };
