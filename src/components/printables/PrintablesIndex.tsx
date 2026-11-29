// /printables: the list. Two free samples for everyone; the whole set for paying customers.
import "@/design/print.css";
import { AppLink } from "@/components/shell/AppLink";
import { Container } from "@/components/shell/Container";
import { Breadcrumbs } from "@/components/site/Breadcrumbs";
import { useEntitlement } from "@/passport/useEntitlement";
import { PRINTABLES } from "./data";

function Row({ p, open }: { p: (typeof PRINTABLES)[number]; open: boolean }) {
  return (
    <li>
      <div>
        <h3 className="ed-h3">{p.title}</h3>
        <p className="ed-meta">{p.teaser}</p>
      </div>
      {open && (
        <AppLink
          to="/printables/$slug"
          params={{ slug: p.slug } as never}
          className="ed-btn ed-btn-secondary"
        >
          Open and print
          <span className="sr-only"> {p.title}</span>
        </AppLink>
      )}
    </li>
  );
}

export function PrintablesIndex() {
  const { status } = useEntitlement();
  const entitled = status === "entitled";
  const free = PRINTABLES.filter((p) => p.sample);
  const full = PRINTABLES.filter((p) => !p.sample);
  return (
    <Container>
      <div className="ed-page pg">
        <Breadcrumbs items={[{ label: "Home", to: "/" }, { label: "Printables" }]} />
        <div className="ed-page-col ed-scope ed-stack-lg">
          <header className="ed-head">
            <h1 className="ed-h1">Printable pages for dog adventures</h1>
            <p className="ed-lede">
              Print them at home or save them as a PDF from your browser. They work with any
              printer.
            </p>
          </header>
          <section className="ed-stack" aria-labelledby="pr-free-h">
            <h2 id="pr-free-h" className="ed-h2">
              {entitled ? "Your printables" : "Free to try"}
            </h2>
            <ul className="ed-rows">
              {(entitled ? PRINTABLES : free).map((p) => (
                <Row key={p.slug} p={p} open />
              ))}
            </ul>
          </section>
          {!entitled && (
            <section className="ed-stack" aria-labelledby="pr-full-h">
              <h2 id="pr-full-h" className="ed-h2">
                Included with the full Passport
              </h2>
              <ul className="ed-rows">
                {full.map((p) => (
                  <Row key={p.slug} p={p} open={false} />
                ))}
              </ul>
              <p>
                <AppLink to="/unlock" className="ed-btn ed-btn-primary">
                  See the full Passport
                </AppLink>
              </p>
            </section>
          )}
        </div>
      </div>
    </Container>
  );
}

/** A small card for My Passport: one link to the printables. */
export function PrintablesCard() {
  return (
    <section className="pv12-group" aria-labelledby="pr-card-h">
      <h2 className="ed-h3" id="pr-card-h">
        Printables
      </h2>
      <p className="ed-meta">
        A list of adventures, two bingo cards, a weekend planner, a certificate and a family
        checklist.
      </p>
      <p>
        <AppLink to="/printables" className="ed-btn ed-btn-secondary">
          Open printables
        </AppLink>
      </p>
    </section>
  );
}
