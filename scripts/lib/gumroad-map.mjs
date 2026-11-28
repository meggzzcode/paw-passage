// Pure Gumroad license-verify helpers shared by scripts/verify-gumroad.mjs. A test keeps this in step with
// src/server/passport/provider.ts (the real adapter): same normalisation, same status mapping.
export const VERIFY_URL = "https://api.gumroad.com/v2/licenses/verify";

export function normalizeLicenseKey(raw) {
  const cleaned = raw
    .replace(/[\s​-‏⁠﻿]+/g, "")
    .replace(/^["'`‘’“”<([{]+|["'`‘’“”>)\]}.,;:]+$/g, "")
    .replace(/[‐-―−]/g, "-");
  const m = /^([0-9a-f]{8})-?([0-9a-f]{8})-?([0-9a-f]{8})-?([0-9a-f]{8})$/i.exec(cleaned);
  return m ? m.slice(1).join("-").toUpperCase() : cleaned;
}

/** Maps a Gumroad HTTP status and parsed JSON body to { status, flags } exactly like the site's adapter. */
export function mapResponse(httpStatus, body) {
  const flags = { refunded: false, disputed: false, chargebacked: false, disabled: false };
  if (httpStatus >= 500 || httpStatus === 429) return { status: "unavailable", flags };
  if (!body || typeof body !== "object") return { status: "unavailable", flags };
  if (body.success !== true) {
    if (httpStatus !== 404) return { status: "unavailable", flags };
    const msg = typeof body.message === "string" ? body.message : "";
    if (/disabled/i.test(msg) || /access to the purchase.*expired/i.test(msg)) {
      flags.disabled = true;
      return { status: "revoked", flags };
    }
    return { status: "invalid", flags };
  }
  const p = body.purchase && typeof body.purchase === "object" ? body.purchase : {};
  flags.refunded = p.refunded === true;
  flags.chargebacked = p.chargebacked === true;
  flags.disputed = p.disputed === true;
  flags.disabled = p.license_disabled === true;
  if (flags.refunded) return { status: "refunded", flags };
  if (p.chargebacked === true || (p.disputed === true && p.dispute_won !== true))
    return { status: "disputed", flags };
  if (flags.disabled) return { status: "revoked", flags };
  return { status: "valid", flags };
}
