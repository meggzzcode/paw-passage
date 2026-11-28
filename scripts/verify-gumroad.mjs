#!/usr/bin/env node
// Owner-run check of ONE real license key against the real Gumroad verify endpoint (docs/GUMROAD-SETUP.md, test plan).
//   GUMROAD_PRODUCT_ID=<product id from Gumroad> node scripts/verify-gumroad.mjs
// then paste the license key and press Enter (it is read from standard input, hidden when typed; or pipe it in).
// The key is never taken from arguments, never printed, never written anywhere. Output is only the mapped status and a
// few yes/no flags. It sends increment_uses_count=false so it does not use up an activation. Makes no purchase.
import { VERIFY_URL, normalizeLicenseKey, mapResponse } from "./lib/gumroad-map.mjs";

const HINTS = {
  valid: "OK: the site would let this code sign in.",
  invalid:
    "Gumroad does not know this key for this product. Either the key has a typo, or GUMROAD_PRODUCT_ID is NOT this product's id (Gumroad answers the same way for both). Re-copy the product id from the License key block on the product's Content tab.",
  refunded: "Refunded: the site would show 'refunded' and not unlock.",
  disputed: "Chargeback/dispute: the site would pause access.",
  revoked:
    "Disabled or access revoked (Gumroad disables the key itself on a full refund): the site would withdraw access within 24 hours.",
  unavailable:
    "Gumroad did not give a usable answer (network, rate limit, server error, or an unexpected reply). The site would say 'try again in a minute' and change nothing.",
};

export async function run({
  env,
  readKey,
  fetchImpl = fetch,
  out = console.log,
  err = console.error,
}) {
  const productId = (env.GUMROAD_PRODUCT_ID ?? "").trim();
  if (!productId) {
    err(
      "Set GUMROAD_PRODUCT_ID first (the product id from the License key block on the Gumroad product's Content tab).",
    );
    return 2;
  }
  const key = normalizeLicenseKey(await readKey());
  if (!key) {
    err("No license key was provided on standard input.");
    return 2;
  }
  let res;
  try {
    res = await fetchImpl(VERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        product_id: productId,
        license_key: key,
        increment_uses_count: "false",
      }).toString(),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    out("status: unavailable (network error or timeout)");
    return 3;
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  const { status, flags } = mapResponse(res.status, body);
  const yn = (b) => (b ? "yes" : "no");
  out(`status:       ${status}`);
  out(`http:         ${res.status}`);
  out(`refunded:     ${yn(flags.refunded)}`);
  out(`disputed:     ${yn(flags.disputed)}`);
  out(`chargebacked: ${yn(flags.chargebacked)}`);
  out(`disabled:     ${yn(flags.disabled)}`);
  out(HINTS[status]);
  return status === "valid" ? 0 : status === "unavailable" ? 3 : 1;
}

async function readStdinHidden() {
  const stdin = process.stdin;
  if (!stdin.isTTY) {
    let data = "";
    for await (const chunk of stdin) data += chunk;
    return data.split(/\r?\n/)[0] ?? "";
  }
  process.stderr.write("Paste the license key (hidden), then press Enter: ");
  return new Promise((resolve) => {
    let buf = "";
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (c) => {
      for (const ch of c) {
        if (ch === "\r" || ch === "\n" || ch === "\u0004") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stderr.write("\n");
          return resolve(buf);
        }
        if (ch === "\u0003") process.exit(130);
        if (ch === "\u007f") buf = buf.slice(0, -1);
        else buf += ch;
      }
    };
    stdin.on("data", onData);
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = await run({ env: process.env, readKey: readStdinHidden });
}
