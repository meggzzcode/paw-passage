import { offer } from "@/config/site";
import { AppLink } from "@/components/shell/AppLink";
import "@/design/guide-article.css";

export interface PassportNoteLink {
  label: string;
  to: string;
  onClick?: () => void;
}

/**
 * One calm Passport block, shared by guides, gear and journal articles. It sits once, at the end of the page, so the
 * Passport is the brand identity without a second call to action competing with the page's own. `primary` makes the
 * button the page's cherry action (journal articles, which have no purchase button); otherwise it is the quiet tint.
 */
export function PassportNote({
  heading = "Find something fun to do together",
  children = `Whatever your day looks like. Your first adventure is free; the full Passport is ${offer.price}, one time.`,
  cta = { label: "Find your first adventure", href: "/discover" },
  primary = false,
  links = [],
  note,
}: {
  heading?: string;
  children?: string;
  cta?: { label: string; href: string; onClick?: () => void };
  primary?: boolean;
  links?: PassportNoteLink[];
  /** Optional small line under the buttons. */
  note?: string;
}) {
  return (
    <aside className="passport-note no-print" aria-labelledby="passport-note-h">
      <h2 id="passport-note-h">{heading}</h2>
      <p>{children}</p>
      <div className="passport-note-actions">
        <a
          className={`ed-btn ${primary ? "ed-btn-primary" : "ed-btn-secondary"}`}
          href={cta.href}
          onClick={cta.onClick}
        >
          {cta.label}
        </a>
        {links.map((l) => (
          <AppLink key={l.to} to={l.to} className="passport-note-link" onClick={l.onClick}>
            {l.label}
          </AppLink>
        ))}
      </div>
      {note && <p className="passport-note-fine">{note}</p>}
    </aside>
  );
}
