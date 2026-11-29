import "@/design/journal.css";
import { AppLink } from "@/components/shell/AppLink";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { formatDate } from "@/components/site/ArticleActions";
import { coverFocus } from "@/components/journal/focus";
import { JOURNAL_NAME, articlePath } from "@/lib/journal";
import type { JournalArticle } from "@/lib/journal-schema";
import { collections } from "@/passport/content";

const JOURNAL_H1 = "More than walks. More than fetch. More little adventures.";
const JOURNAL_SUB = "Fresh ideas, everyday inspiration and more ways to enjoy life with your dog.";

export function JournalIndex({ articles }: { articles: JournalArticle[] }) {
  const collectionTitle = (slug: string) => collections.find((c) => c.slug === slug)?.title;
  // Cards show a date only when the articles genuinely differ; a shared date is noise.
  const showDate = new Set(articles.map((a) => a.datePublished)).size > 1;
  return (
    <div className="container-page jn-wrap pg">
      <Breadcrumbs items={[{ label: "Home", to: "/" }, { label: JOURNAL_NAME }]} />
      <header className="jn-head">
        <h1 className="ed-h1">{JOURNAL_H1}</h1>
        <p className="ed-lede">{JOURNAL_SUB}</p>
      </header>
      <ul className="jn-grid jn-index" aria-label="Articles">
        {articles.map((a) => {
          const kicker = collectionTitle(a.collection);
          return (
            <li key={a.slug}>
              <article className="jn-card">
                {a.image ? (
                  <img
                    src={a.image}
                    alt={a.imageAlt ?? ""}
                    width={1280}
                    height={720}
                    loading="lazy"
                    decoding="async"
                    style={{ objectPosition: coverFocus(a.slug) }}
                  />
                ) : (
                  <div className="jn-cover" aria-hidden="true">
                    <small>{JOURNAL_NAME}</small>
                    <span>{kicker ?? JOURNAL_NAME}</span>
                  </div>
                )}
                <div className="jn-card-body">
                  {kicker && a.image && <p className="ed-overline">{kicker}</p>}
                  <h2>
                    <AppLink to={articlePath(a.slug)}>{a.title}</AppLink>
                  </h2>
                  <p>{a.description}</p>
                  {showDate && (
                    <p className="ed-meta">
                      <time dateTime={a.datePublished}>{formatDate(a.datePublished)}</time>
                    </p>
                  )}
                </div>
              </article>
            </li>
          );
        })}
      </ul>
      {articles.length === 0 && <p className="ed-lede">New articles are on their way.</p>}
    </div>
  );
}
