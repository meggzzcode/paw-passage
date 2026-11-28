// /printables: the list. Two free samples for everyone; the whole set for paying customers.
import "@/design/print.css";
import { AppLink } from "@/components/shell/AppLink";
import { Container } from "@/components/shell/Container";
import { useEntitlement } from "@/passport/useEntitlement";
import { PRINTABLES } from "./data";

export function PrintablesIndex() {
  const { status } = useEntitlement();
  const entitled = status === "entitled";
  return (
    <Container>
      <div className="pa-page ed-page-col ed-scope">
        <header className="ed-head">
          <h1 className="ed-h1">Printable pages for dog adventures</h1>
          <p className="ed-lede">
            Print them at home or save them as a PDF from your browser. They work with any printer.{" "}
            {entitled
              ? "They come with your full Passport."
              : "Two are free to try. The full set comes with the full Passport."}
          </p>
        </header>
        <ul className="ed-rows">
          {PRINTABLES.map((p) => {
            const open = p.sample || entitled;
            return (
              <li key={p.slug}>
                <div>
                  <h2 className="ed-h3">{p.title}</h2>
                  <p className="ed-meta">
                    {p.teaser}
                    {p.sample && !entitled ? " Free to try." : ""}
                  </p>
                </div>
                {open ? (
                  <AppLink
                    to="/printables/$slug"
                    params={{ slug: p.slug } as never}
                    className="ed-btn ed-btn-secondary"
                  >
                    Open and print
                    <span className="sr-only"> {p.title}</span>
                  </AppLink>
                ) : (
                  <p className="ed-meta">Included with the full Passport</p>
                )}
              </li>
            );
          })}
        </ul>
        {!entitled && (
          <p>
            <AppLink to="/unlock" className="ed-btn ed-btn-quiet">
              See the full Passport
            </AppLink>
          </p>
        )}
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
