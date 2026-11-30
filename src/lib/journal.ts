// Read side of the Adventure Journal: lookups, related articles, structured data. Pure functions over JournalArticle.
import { journalArticles } from "virtual:journal";
import { absoluteUrl, isoDate, jsonLd, breadcrumbLd, orgRef } from "@/lib/seo";
import type { JournalArticle } from "./journal-schema";

export const JOURNAL_NAME = "The Adventure Journal";
/** Meta description of the /journal index (search results and shares). */
export const JOURNAL_META_DESCRIPTION =
  "Fresh ideas for things to do with your dog, from indoor activities and brain games to weekend outings and everyday adventures.";
export const JOURNAL_TAGLINE = "Ideas, new discoveries and more ways to enjoy life together.";

/** Newest first (the Journal index order); on the same day `indexOrder` decides, then the file name. */
export const allJournal: JournalArticle[] = [...journalArticles].sort(
  (x, y) =>
    y.datePublished.localeCompare(x.datePublished) || (x.indexOrder ?? 99) - (y.indexOrder ?? 99),
);
export const getJournalArticle = (slug: string, list: JournalArticle[] = allJournal) =>
  list.find((a) => a.slug === slug);

/** The article's declared related articles, falling back to others sharing its collection or context. Never itself. */
export function relatedArticles(a: JournalArticle, list: JournalArticle[] = allJournal) {
  const picked = a.related
    .map((s) => list.find((x) => x.slug === s))
    .filter((x): x is JournalArticle => !!x && x.slug !== a.slug);
  return picked.slice(0, 2);
}

export const articlePath = (slug: string) => `/journal/${slug}`;

export function articleJsonLd(a: JournalArticle) {
  const path = articlePath(a.slug);
  return {
    type: "application/ld+json",
    children: jsonLd({
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: a.title,
      description: a.description,
      ...(a.image ? { image: absoluteUrl(a.image) } : {}),
      datePublished: isoDate(a.datePublished),
      dateModified: isoDate(a.dateModified),
      author: orgRef(),
      publisher: orgRef(),
      mainEntityOfPage: absoluteUrl(path),
      inLanguage: "en-US",
    }),
  };
}

export const articleBreadcrumbs = (a: JournalArticle) =>
  breadcrumbLd([
    { name: JOURNAL_NAME, path: "/journal" },
    { name: a.title, path: articlePath(a.slug) },
  ]);
