// Public library browsing and collections for unpaid visitors (Prompt 09 section 26, design specification 6.4). PUBLIC projection only:
// title, hook, synopsis, excerpt, practical text and suitability. No instructions, completion or keepsake action exists here, and a
// locked block of empty bars stands where the full adventure would be. A paying customer sees the same cards but they open the real
// adventure. The direct purchase path never needs the quiz.
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { AppLink } from "@/components/shell/AppLink";
import { useNavMode } from "@/components/shell/useNavMode";
import { P2Button, P2LinkButton } from "@/components/ui/v2/Button";
import { P2MetaRow } from "@/components/ui/v2/AdventureCard";
import { P2Notice } from "@/components/ui/v2/Notice";
import { V2Icon } from "@/components/ui/v2/icons";
import { COLLECTIONS } from "@/components/site/v2/home-content";
import { LIBRARY_CLAIM_TEXT } from "@/design/library-claim";
import { price } from "@/config/commercial";
import { adventureImage } from "@/design/v2/adventure-images";
import type { PublicCard } from "@/passport/library/types";
import { loadCard, loadCatalogue, type Catalogue } from "@/passport/v2-ui/api";
import { cardFromItem, collectionTitle, previewSynopsis } from "@/passport/v2-ui/view-model";
import { OFFER } from "@/passport/v2-ui/wording";
import { track } from "@/passport/events";
import { BrowseCard, Page, Pic } from "./shared";

function useCatalogue() {
  const [state, setState] = useState<
    { status: "loading" } | { status: "ok"; data: Catalogue } | { status: "error" }
  >({ status: "loading" });
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ status: "loading" });
    void loadCatalogue().then(
      (r) => live && setState(r.ok ? { status: "ok", data: r.data } : { status: "error" }),
    );
    return () => {
      live = false;
    };
  }, [n]);
  return { state, retry: () => setN((x) => x + 1) };
}

const hrefFor = (paid: boolean, id: string) => (paid ? `/adventures/${id}` : `/previews?id=${id}`);

function Unavailable({ retry }: { retry: () => void }) {
  return (
    <section className="p2-nomatch" aria-labelledby="pb-err">
      <h1 id="pb-err">We can't show the adventures right now.</h1>
      <P2Notice kind="caution">
        <p>This is usually temporary. Please try again in a moment.</p>
      </P2Notice>
      <div className="p2-actions">
        <P2Button onClick={retry}>Try again</P2Button>
        <P2LinkButton to="/contact" variant="secondary">
          Contact support
        </P2LinkButton>
      </div>
    </section>
  );
}

/** /previews: browse by collection; /previews?id=<id>: one public preview. */
export function PreviewsV2({
  id,
  collection,
  onCollection,
}: {
  id?: string | undefined;
  collection?: string | undefined;
  onCollection: (c: string | undefined) => void;
}) {
  if (id) return <PublicDetail id={id} />;
  return <Browse collection={collection} onCollection={onCollection} />;
}

function Browse({
  collection,
  onCollection,
}: {
  collection?: string | undefined;
  onCollection: (c: string | undefined) => void;
}) {
  const { state, retry } = useCatalogue();
  const { mode } = useNavMode();
  const paid = mode === "paid";
  const [time, setTime] = useState<string>("");
  const [setting, setSetting] = useState<string>("");
  const [free, setFree] = useState(false);
  const items =
    state.status === "ok"
      ? state.data.items.filter((i) => {
          if (collection && i.collection !== collection) return false;
          const st = i.structured;
          if (!st) return !time && !setting && !free;
          if (time) {
            const hi = st.durationMin[1];
            if (
              time === "lt15"
                ? hi > 15
                : time === "15_30"
                  ? hi > 30
                  : time === "30_60"
                    ? hi > 60
                    : hi <= 60
            )
              return false;
          }
          if (setting && st.setting !== setting && st.setting !== "either") return false;
          if (free && st.costUsd[1] > 0) return false;
          return true;
        })
      : [];
  return (
    <Page>
      <header className="p2-greet">
        <h1>Adventures to enjoy together</h1>
        <p className="p2-lead">
          A look at what the Passport holds. Each one is shown the way it is, with what it needs and
          who it suits.
        </p>
      </header>
      <div className="p2-chips" role="group" aria-label="Filter by collection">
        <button
          type="button"
          className="p2-chip"
          aria-pressed={!collection}
          onClick={() => onCollection(undefined)}
        >
          {!collection && <V2Icon name="check" />}All collections
        </button>
        {COLLECTIONS.map((c) => (
          <button
            key={c.slug}
            type="button"
            className="p2-chip"
            aria-pressed={collection === c.slug}
            onClick={() => onCollection(collection === c.slug ? undefined : c.slug)}
          >
            {collection === c.slug && <V2Icon name="check" />}
            {c.title}
          </button>
        ))}
      </div>
      <div className="p2-chips" role="group" aria-label="Filter by time, setting and cost">
        {(
          [
            ["lt15", "Under 15 min"],
            ["15_30", "Up to 30 min"],
            ["30_60", "Up to an hour"],
            ["long", "Longer"],
          ] as const
        ).map(([v, l]) => (
          <button
            key={v}
            type="button"
            className="p2-chip"
            aria-pressed={time === v}
            onClick={() => setTime(time === v ? "" : v)}
          >
            {time === v && <V2Icon name="check" />}
            {l}
          </button>
        ))}
        {(["indoor", "outdoor"] as const).map((v) => (
          <button
            key={v}
            type="button"
            className="p2-chip"
            aria-pressed={setting === v}
            onClick={() => setSetting(setting === v ? "" : v)}
          >
            {setting === v && <V2Icon name="check" />}
            {v === "indoor" ? "Indoors" : "Outdoors"}
          </button>
        ))}
        <button
          type="button"
          className="p2-chip"
          aria-pressed={free}
          onClick={() => setFree(!free)}
        >
          {free && <V2Icon name="check" />}No extra cost
        </button>
      </div>
      {state.status === "loading" && (
        <div className="p2-skel" aria-busy="true" role="status" aria-label="Loading adventures" />
      )}
      {state.status === "error" && <Unavailable retry={retry} />}
      {state.status === "ok" && (
        <>
          <p className="p2-count" role="status" aria-live="polite">
            {items.length} {items.length === 1 ? "adventure" : "adventures"} shown
          </p>
          <div className="p2-grid p2-g3">
            {items.map((i) => (
              <BrowseCard
                key={i.id}
                view={cardFromItem(i)}
                href={hrefFor(paid, i.id)}
                note="Check whether this suits your dog."
              />
            ))}
          </div>
          {!paid && (
            <aside className="p2-panel p2-browse-cta" aria-label="The Passport">
              <h2>Want the whole thing?</h2>
              <p>
                {OFFER.support(LIBRARY_CLAIM_TEXT)} {OFFER.once}
              </p>
              <div className="p2-actions">
                <P2LinkButton
                  to="/unlock"
                  onClick={() => track("purchase_cta_clicked", { where: "browse" })}
                >
                  Get the Passport · {price}
                </P2LinkButton>
                <P2LinkButton to="/discover" variant="secondary">
                  Find our adventure match
                </P2LinkButton>
              </div>
            </aside>
          )}
        </>
      )}
    </Page>
  );
}

function PublicDetail({ id }: { id: string }) {
  const [card, setCard] = useState<PublicCard | null | undefined>(undefined);
  const { mode } = useNavMode();
  useEffect(() => {
    let live = true;
    setCard(undefined);
    void loadCard(id).then((c) => live && setCard(c));
    track("preview_viewed", { where: "public-detail" });
    return () => {
      live = false;
    };
  }, [id]);
  if (card === undefined)
    return (
      <Page>
        <div className="p2-skel" aria-busy="true" role="status" aria-label="Loading" />
      </Page>
    );
  if (card === null)
    return (
      <Page>
        <section className="p2-nomatch" aria-labelledby="pd-nf">
          <h1 id="pd-nf">We couldn't find that adventure.</h1>
          <P2LinkButton to="/previews">Browse adventures</P2LinkButton>
        </section>
      </Page>
    );
  const image = adventureImage(card.id);
  return (
    <Page>
      <p className="p2-back">
        <AppLink to="/previews" className="p2-link">
          <ArrowLeft className="p2-icon" aria-hidden="true" size={16} /> All adventures
        </AppLink>
      </p>
      <article className="p2-pv" aria-labelledby="pd-h">
        <p className="p2-eyebrow p2-pv-label">{collectionTitle(card.collection)}</p>
        <h1 id="pd-h" className="p2-pv-title">
          {card.title}
        </h1>
        <Pic
          image={image}
          collectionTitle={collectionTitle(card.collection)}
          className="p2-pv-img"
          eager
        />
        <p className="p2-pv-syn">{previewSynopsis(card.synopsis)}</p>
        <div className="p2-pv-meta">
          <P2MetaRow
            practical={{
              duration: card.duration,
              setting: card.setting,
              cost: card.cost,
              preparation: card.preparation,
            }}
          />
        </div>
        {card.requiredEquipment && (
          <p className="p2-pv-need">
            <b>What you'll need:</b> {card.requiredEquipment}
          </p>
        )}
        <div className="p2-pv-suit">
          <P2Notice kind="caution">
            <p>
              <b>Check whether this suits your dog.</b>
            </p>
            <p>{card.essentialSuitability}</p>
          </P2Notice>
        </div>
        <div className="p2-pv-offer">
          {mode === "paid" ? (
            <P2LinkButton to={`/adventures/${card.id}`} large block>
              Open this adventure
            </P2LinkButton>
          ) : (
            <>
              <P2LinkButton
                to="/unlock"
                large
                block
                onClick={() => track("purchase_cta_clicked", { where: "public-detail" })}
              >
                {OFFER.cta(price)}
              </P2LinkButton>
              <p className="p2-once">{OFFER.once}</p>
            </>
          )}
        </div>
        <section className="p2-pv-taste" aria-labelledby="pd-taste">
          <h2 id="pd-taste">A taste of the full adventure</h2>
          <p>{card.excerpt}</p>
        </section>
        <section className="p2-locked p2-pv-locked" aria-labelledby="pd-lock">
          <div className="p2-bars" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </div>
          <h2 id="pd-lock">There's more to discover.</h2>
          <p>
            The complete step-by-step plan and the version suited to your dog open in the full
            Passport.
          </p>
        </section>
      </article>
    </Page>
  );
}

export function CollectionsIndexV2() {
  return (
    <Page>
      <header className="p2-greet">
        <h1>Our collections</h1>
        <p className="p2-lead">Seven ways to spend time together.</p>
      </header>
      <ul className="p2-xcollgrid">
        {COLLECTIONS.map((c) => (
          <li key={c.slug}>
            <AppLink className="p2-coll-link" to={`/collections/${c.slug}`}>
              <img src={c.img} alt="" width={320} height={213} loading="lazy" />
              <span>{c.title}</span>
              <small>{c.line}</small>
            </AppLink>
          </li>
        ))}
      </ul>
    </Page>
  );
}

export function CollectionPageV2({ slug }: { slug: string }) {
  const { state, retry } = useCatalogue();
  const { mode } = useNavMode();
  const paid = mode === "paid";
  const meta = COLLECTIONS.find((c) => c.slug === slug);
  const items = useMemo(
    () => (state.status === "ok" ? state.data.items.filter((i) => i.collection === slug) : []),
    [state, slug],
  );
  if (!meta)
    return (
      <Page>
        <section className="p2-nomatch" aria-labelledby="cn-h">
          <h1 id="cn-h">We couldn't find that collection.</h1>
          <P2LinkButton to="/collections">All collections</P2LinkButton>
        </section>
      </Page>
    );
  return (
    <Page>
      <p className="p2-back">
        <AppLink to="/collections" className="p2-link">
          <ArrowLeft className="p2-icon" aria-hidden="true" size={16} /> All collections
        </AppLink>
      </p>
      <header className="p2-greet">
        <h1>{meta.title}</h1>
        <p className="p2-lead">{meta.line}</p>
      </header>
      {state.status === "loading" && (
        <div className="p2-skel" aria-busy="true" role="status" aria-label="Loading adventures" />
      )}
      {state.status === "error" && <Unavailable retry={retry} />}
      {state.status === "ok" && (
        <div className="p2-grid p2-g3">
          {items.map((i) => (
            <BrowseCard
              key={i.id}
              view={cardFromItem(i)}
              href={hrefFor(paid, i.id)}
              note={paid ? undefined : "Check whether this suits your dog."}
            />
          ))}
        </div>
      )}
      {!paid && (
        <p className="p2-meta">
          {OFFER.once}{" "}
          <AppLink to="/unlock" className="p2-link">
            Get the Passport · {price}
          </AppLink>
        </p>
      )}
    </Page>
  );
}
