import { Breadcrumbs } from "./Breadcrumbs";
import { Markdown } from "./Markdown";

export function InfoPage({
  title,
  intro,
  body,
  updated,
  lead,
  children,
}: {
  title: string;
  intro?: string;
  body?: string;
  updated?: string;
  /** Optional decorative strip shown under the intro (the story pages use it for a pair of polaroids). */
  lead?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="container-page pg pt-10">
      <Breadcrumbs items={[{ label: "Home", to: "/" }, { label: title }]} />
      <div className="ws-paper pg-doc mx-auto mt-6">
        <h1 className="ed-h1">{title}</h1>
        {intro && <p className="ws-lead ed-lede mt-4">{intro}</p>}
        {updated && <p className="mt-3 text-sm text-muted-foreground">Last updated {updated}</p>}
        {lead}
        {body && <Markdown source={body} className="mt-8" />}
        {children}
      </div>
    </div>
  );
}
