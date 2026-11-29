import { collections } from "@/passport/content";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppLink } from "@/components/shell/AppLink";
import { Container } from "@/components/shell/Container";
import { pageHead } from "@/lib/seo";
import { site } from "@/config/site";
import { BRAND, LIBRARY_CLAIM_MIN } from "@/config/brand";
import { PhotoFilterExamples } from "@/components/site/PhotoFilterExamples";
import { HOME_EXAMPLES } from "@/components/site/keepsake-examples";
import { FaqList } from "@/components/site/FaqList";
import { FAQS } from "@/components/site/faq-content";
import { HeroCollage } from "@/components/site/HeroCollage";
import { AccessCheckFailed, HomeSkeleton, ReturningHome } from "@/components/site/ReturningHome";
import { EarlyTesters } from "@/components/site/EarlyTesters";
import { useNavMode } from "@/components/shell/useNavMode";
import { homePromo, KEEP_LINE, libraryLine, ONE_TIME_LINE, price } from "@/config/commercial";
import { unlockLine, usePremiumSummary } from "@/lib/premium-summary";
import { track } from "@/passport/events";
import { PREVIEWS_PATH } from "@/passport/starter";
import { WORLDS } from "@/passport/worlds";
import "@/design/home-v9.css";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead({
      title: `Dog Adventures, Free to Start | ${site.name}`,
      description: `A digital adventure journal for you and your dog: things to do on any day, and ways to remember them. First adventure free; full Passport ${price}.`,
      path: "/",
    }),
  component: Home,
});

/**
 * One home page, two audiences. Server HTML and the first client render are the visitor page (hydration matches and the
 * indexable content stays); a verified customer gets the returning-customer home, and a browser that holds an account
 * flag shows a neutral skeleton until access is known (CSS hides the visitor page from the first frame via data-acct).
 */
function Home() {
  const { mode } = useNavMode();
  if (mode === "paid") return <ReturningHome />;
  if (mode === "error") return <AccessCheckFailed />;
  if (mode === "loading") return <HomeSkeleton />;
  return (
    <div className="pp-home-visitor">
      <SalesHome />
    </div>
  );
}

const HOME_FAQ_IDS = [
  "what-you-buy",
  "subscription",
  "try-first",
  "digital-not-book",
  "puppies",
  "photos-not-uploaded",
];

/** Discover, Experience, Collect: each with a whole, uncropped screen from the free adventure (sample dog, nothing premium). */
const STEPS = [
  {
    h: "Discover",
    p: "Tell us about your dog and what feels right today. We suggest something that fits.",
    shot: {
      src: "/demo/home-1-discover.webp",
      width: 560,
      height: 585,
      alt: "The free first adventure card before it is revealed: a cozy photo of a dog, its title, a one-line teaser and the time, cost and setting.",
    },
  },
  {
    h: "Experience",
    p: "Reveal your adventure, then go and do it together. Clear steps, and stop whenever your dog likes.",
    shot: {
      src: "/demo/home-2-experience.webp",
      width: 560,
      height: 585,
      alt: "The revealed adventure: its title, a short description and the time, cost and supplies at a glance.",
    },
  },
  {
    h: "Collect",
    p: "Finish to earn a stamp for your Passport. Pick up where you left off, any day.",
    shot: {
      src: "/demo/home-3-stamp.webp",
      width: 560,
      height: 393,
      alt: "A red paw-print stamp with the line: Your first stamp is in your passport.",
    },
  },
] as const;

function SalesHome() {
  const summary = usePremiumSummary();
  // Public counts: the verified summary count when it is at least the approved claim, else the claim itself (never a smaller number).
  const variety = summary
    ? unlockLine(summary)
    : libraryLine(LIBRARY_CLAIM_MIN, collections.length);
  const buy = (where: string) => () => track("purchase_cta_clicked", { where });
  return (
    <>
      <section className="pp-hero hm-hero" aria-labelledby="home-h1">
        <Container>
          <div className="pp-hero-grid">
            <div>
              <p className="ed-overline">{homePromo.eyebrow}</p>
              <h1 id="home-h1" className="pp-h1">
                {homePromo.titleLead} <em>{homePromo.titleEm}</em> {homePromo.titleTail}
              </h1>
              <p className="pp-lede">{homePromo.lede}</p>
              <div className="hm-actions">
                <AppLink to="/discover" className="ed-btn ed-btn-primary">
                  {homePromo.primaryCta}
                </AppLink>
                <AppLink
                  to="/unlock"
                  className="ed-btn ed-btn-secondary"
                  onClick={buy("home-hero")}
                >
                  Get the full Adventure Passport — {price}
                </AppLink>
              </div>
              <p className="ed-meta hm-offer">
                {homePromo.ctaNote} {ONE_TIME_LINE} {KEEP_LINE}
              </p>
            </div>
            <div>
              <HeroCollage />
            </div>
          </div>
        </Container>
      </section>

      <section className="pp-section hm-section" aria-labelledby="steps-h">
        <Container>
          <h2 id="steps-h" className="hm-h2">
            How it works
          </h2>
          <p className="hm-sub">
            Paw &amp; Passage is a personalized digital adventure journal: enjoyable things to do
            with your dog, and beautiful ways to remember them. It runs in your browser, so there is
            nothing to ship or install.
          </p>
          <ol className="hm-steps" aria-label="How it works">
            {STEPS.map((s, i) => (
              <li key={s.h}>
                <figure className="hm-shot">
                  <img
                    src={s.shot.src}
                    alt={s.shot.alt}
                    width={s.shot.width}
                    height={s.shot.height}
                    loading="lazy"
                    decoding="async"
                  />
                </figure>
                <h3>
                  <span aria-hidden="true">{i + 1}. </span>
                  {s.h}
                </h3>
                <p>{s.p}</p>
              </li>
            ))}
          </ol>
          <p className="ed-meta">Screens from the free adventure, shown with a sample dog.</p>
        </Container>
      </section>

      <section className="pp-section hm-section" aria-labelledby="variety-h">
        <Container>
          <h2 id="variety-h" className="hm-h2">
            Something for every kind of day
          </h2>
          <p className="hm-sub">
            Rainy afternoons, ordinary walks, quick activities, days when you would rather not spend
            anything, and quiet moments with an older dog. {variety}
          </p>
          <ul className="hm-tiles" aria-label="Collections">
            {WORLDS.map((w) => (
              <li key={w.id}>
                <Link
                  to="/collections"
                  search={{ tab: "curated", world: w.slug } as never}
                  className="ed-tile ed-tile-photo"
                >
                  <img
                    src={w.image}
                    alt=""
                    loading="lazy"
                    width={640}
                    height={420}
                    style={{ objectPosition: w.imagePosition }}
                  />
                  <span className="hm-tile-title">{w.title}</span>
                  <span className="hm-tile-blurb">{w.blurb}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="hm-links">
            <AppLink to="/collections" className="ed-btn ed-btn-quiet">
              {homePromo.collectionsCta}
            </AppLink>
            <AppLink to={PREVIEWS_PATH} className="ed-btn ed-btn-quiet">
              {homePromo.secondaryCta}
            </AppLink>
          </p>
          <p className="ed-meta">
            Previews show a few selected adventure cards, without the steps.
          </p>
        </Container>
      </section>

      <section className="pp-section hm-section hm-tint" aria-labelledby="keepsake-h">
        <Container>
          <h2 id="keepsake-h" className="hm-h2">
            {BRAND.keepsakeHeadline}
          </h2>
          <p className="hm-sub">
            Every adventure earns a stamp for your Passport. The full Passport adds keepsakes made
            from your own dog's photo: a postcard, magazine cover or trading card. Your photo stays
            on your device.
          </p>
          <div className="hm-keepsakes">
            <PhotoFilterExamples
              images={HOME_EXAMPLES}
              caption="Sample keepsakes made with the same tool you would use. Examples, not customer stories. Photos are CC0 (public domain) from Wikimedia Commons."
            />
          </div>
        </Container>
      </section>

      <EarlyTesters framed summary />

      <section className="pp-section hm-section" aria-labelledby="invite-h">
        <Container>
          <h2 id="invite-h" className="hm-h2">
            Start with a free adventure
          </h2>
          <p className="hm-sub">
            One complete adventure picked for your dog, with a stamp. No account or card needed.
          </p>
          <div className="hm-actions">
            <AppLink to="/discover" className="ed-btn ed-btn-primary">
              {homePromo.primaryCta}
            </AppLink>
            <AppLink to="/unlock" className="ed-btn ed-btn-secondary" onClick={buy("home-invite")}>
              Get the full Adventure Passport — {price}
            </AppLink>
          </div>
          <p className="ed-meta hm-offer">
            The full Passport adds the whole library, personalized picks, mystery adventures,
            keepsakes and your own lists.
          </p>
          <ul className="hm-reassure">
            <li>Your photos stay private, on your device.</li>
            <li>
              Lost access?{" "}
              <AppLink to="/restore-access" className="pp-textlink">
                Restore it with your purchase code
              </AppLink>
              .
            </li>
            <li>
              14-day money-back guarantee:{" "}
              <AppLink to="/refund-policy" className="pp-textlink">
                read the refund terms
              </AppLink>
              .
            </li>
            <li>
              Questions?{" "}
              <AppLink to="/contact" className="pp-textlink">
                Contact support
              </AppLink>
              .
            </li>
          </ul>
        </Container>
      </section>

      <section className="pp-section hm-section pt-0" aria-labelledby="faq-h">
        <Container>
          <h2 id="faq-h" className="hm-h2">
            Quick answers
          </h2>
          <div className="mt-4 ed-measure">
            <FaqList items={FAQS.filter((f) => HOME_FAQ_IDS.includes(f.id))} />
          </div>
          <p className="mt-4">
            <AppLink to="/faq" className="ed-btn ed-btn-quiet">
              All questions and answers
            </AppLink>
          </p>
        </Container>
      </section>
    </>
  );
}
