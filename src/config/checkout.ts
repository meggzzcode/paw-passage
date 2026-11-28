// The PUBLIC checkout link (the Gumroad product page) and its validation. Pure and dependency-free so the content
// schema (build time), the launch gate and the tests all apply the same rules: a typo must fail the build, not ship a dead button.
// The product id and everything else secret live only in Netlify environment variables (docs/GUMROAD-SETUP.md), never here.

/** Hosts a checkout link may point to. Exact host names; "*.gumroad.com" is matched separately. Add a custom domain here (code change) if the owner ever sets one up in Gumroad. */
export const CUSTOM_CHECKOUT_HOSTS: readonly string[] = [];

const PLACEHOLDER_TOKENS = new Set([
  "example",
  "yourname",
  "your",
  "placeholder",
  "changeme",
  "todo",
  "tbd",
  "xxx",
  "test",
  "sample",
  "product",
  "permalink",
]);

/** Returns a plain-language problem, or null when the link is empty (checkout not open yet) or valid. */
export function checkoutUrlProblem(raw: string): string | null {
  const v = raw.trim();
  if (v === "") return null;
  if (/\s/.test(v)) return "must not contain spaces";
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return "must be a full web address such as https://yourname.gumroad.com/l/passport";
  }
  if (u.protocol !== "https:") return "must start with https://";
  if (u.username || u.password) return "must not contain a user name or password";
  if (u.port) return "must not contain a port number";
  if (u.hash) return "must not contain a # part";
  const host = u.hostname.toLowerCase();
  const isGumroad = host === "gumroad.com" || host.endsWith(".gumroad.com");
  const isShort = host === "gum.co";
  if (!isGumroad && !isShort && !CUSTOM_CHECKOUT_HOSTS.includes(host))
    return `host "${host}" is not an allowed checkout host (gumroad.com, a *.gumroad.com store, or gum.co)`;
  if (isGumroad && !/^\/l\/[A-Za-z0-9_-]+\/?$/.test(u.pathname))
    return "must be the product page, like https://yourname.gumroad.com/l/passport (not the store home page)";
  if (isShort && !/^\/[A-Za-z0-9_-]+\/?$/.test(u.pathname))
    return "must look like https://gum.co/passport";
  const tokens = `${host}${u.pathname}`.toLowerCase().split(/[^a-z0-9]+/);
  if (tokens.some((t) => PLACEHOLDER_TOKENS.has(t)))
    return "still looks like a placeholder; paste the real product link from Gumroad";
  return null;
}

/** The link to use, or null when empty or invalid (invalid never renders a live button; the build rejects it first). */
export function validCheckoutUrl(raw: string | undefined | null): string | null {
  const v = (raw ?? "").trim();
  return v !== "" && checkoutUrlProblem(v) === null ? v : null;
}
