/** Where the subject sits in a cover photo, so a crop keeps it (the default is centred). */
export const COVER_FOCUS: Record<string, string> = {
  "doggy-date-ideas": "78% 100%",
};
export const coverFocus = (slug: string) => COVER_FOCUS[slug] ?? "50% 50%";
