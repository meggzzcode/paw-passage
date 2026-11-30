// The Adventure Journal's article format (content/journal/<slug>.md). Used by the build step (plugins/content.ts) and tests.
import { z } from "zod";

export const CTA_CONTEXTS = [
  "at-home",
  "rainy-day",
  "weekend",
  "doggy-date",
  "no-spend",
  "bond",
  "puppy",
  "senior",
  "family",
  "high-energy",
] as const;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use the form YYYY-MM-DD");
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "lowercase words joined by hyphens");

export const journalFrontmatterSchema = z.object({
  title: z.string().min(5).max(90),
  slug,
  // Optional: the <title> and og:title when it should differ from the visible H1 (`title`).
  seoTitle: z.string().min(5).max(70).optional(),
  description: z.string().min(40).max(155),
  datePublished: day,
  dateModified: day,
  // Optional: position among articles published on the same day in the Journal index (1 = first).
  indexOrder: z.number().int().min(1).optional(),
  primaryQuery: z.string().min(3),
  secondaryQueries: z.array(z.string()).default([]),
  intent: z.string().default(""),
  collection: slug,
  ctaLabel: z.string().min(3).max(60),
  ctaContext: z.enum(CTA_CONTEXTS),
  related: z.array(slug).max(3).default([]),
  // Optional: articles without approved photography show a type-only header.
  image: z
    .string()
    .regex(/^\/journal\/[a-z0-9-]+\.(webp|jpg|png)$/, "a path like /journal/<slug>.webp")
    .optional(),
  imageAlt: z.string().min(10).max(260).optional(),
  // Optional: the 1200x630 share image (og:image / twitter:image), a path like /journal/<slug>-share.jpg. Falls back to `image`.
  shareImage: z
    .string()
    .regex(/^\/journal\/[a-z0-9-]+-share\.(jpg|png|webp)$/, "a path like /journal/<slug>-share.jpg")
    .optional(),
  // Optional: article-specific call-to-action copy for the closing Passport block (heading, text, primary button address,
  // secondary links, small line under the buttons). Without it the shared Passport note is used.
  cta: z
    .object({
      heading: z.string().min(3).max(80),
      text: z.string().min(10).max(400),
      href: z
        .string()
        .regex(/^\/[a-z0-9/-]*$/)
        .optional(),
      links: z
        .array(
          z.object({ label: z.string().min(3).max(80), to: z.string().regex(/^\/[a-z0-9/-]*$/) }),
        )
        .default([]),
      note: z.string().max(120).optional(),
    })
    .optional(),
  sources: z.array(z.object({ label: z.string(), url: z.string().url() })).default([]),
});

export type JournalFrontmatter = z.infer<typeof journalFrontmatterSchema>;
export type JournalArticle = JournalFrontmatter & { body: string; words: number };

export const countWords = (md: string) => (md.match(/[\p{L}\p{N}'’-]+/gu) ?? []).length;
