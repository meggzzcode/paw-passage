import { Breadcrumbs } from "./Breadcrumbs";
import { Markdown } from "./Markdown";

export function InfoPage({
  title,
  crumb,
  intro,
  body,
  updated,
  lead,
  children,
}: {
  title: string;
  /** Breadcrumb label when the heading is longer than the page's name. */
  crumb?: string;
  intro?: string;
  body?: string;
  updated?: string;
  /** Optional block shown under the intro. */
  lead?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="container-page pg">
      <div className="ed-page">
        <Breadcrumbs items={[{ label: "Home", to: "/" }, { label: crumb ?? title }]} />
        <div className="pg-doc">
          <h1 className="ed-h1">{title}</h1>
          {intro && <p className="ed-lede">{intro}</p>}
          {updated && <p className="ed-meta pg-updated">Last updated {updated}</p>}
          {lead}
          {body && <Markdown source={body} className="pg-doc-body" />}
          {children}
        </div>
      </div>
    </div>
  );
}
