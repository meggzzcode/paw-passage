// Cache rules for private responses. Authenticated API responses and private HTML routes must never be stored by a shared cache or the
// browser's back/forward cache without revalidation.
export const PRIVATE_CACHE_CONTROL = "no-store";
export const privateHeaders = (extra: Record<string, string> = {}): Record<string, string> => ({
  "cache-control": PRIVATE_CACHE_CONTROL,
  vary: "cookie",
  ...extra,
});
/** Private HTML routes (route headers for the host config): the signed-in views. */
export const PRIVATE_ROUTES = ["/passport", "/memories", "/collections/mine", "/discover"] as const;
/** True when a response is safe to hand to a shared cache. */
export const isPubliclyCacheable = (cacheControl: string | null): boolean =>
  !!cacheControl &&
  /(^|,)\s*(public|s-maxage)/i.test(cacheControl) &&
  !/no-store|private/i.test(cacheControl);
