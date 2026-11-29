import { Breadcrumbs } from "./Breadcrumbs";

export function ToolShell({
  title,
  intro,
  children,
  eyebrow = "Free tool",
  crumb,
  note,
}: {
  title: string;
  intro: string;
  /** Small label above the title. */
  eyebrow?: string;
  /** Breadcrumb label when it should be shorter than the title. */
  crumb?: string;
  /** One short line under the intro. */
  note?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="container-page pg">
      <div className="ed-page ed-page-col">
        <Breadcrumbs items={[{ label: "Home", to: "/" }, { label: crumb ?? title }]} />
        <header className="ed-head">
          <p className="ed-overline">{eyebrow}</p>
          <h1 className="ed-h1">{title}</h1>
          <p className="ed-lede">{intro}</p>
          {note && <p className="ed-meta">{note}</p>}
        </header>
        <div className="ed-group">{children}</div>
      </div>
    </div>
  );
}
