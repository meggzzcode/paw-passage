import { createFileRoute, Link } from "@tanstack/react-router";
import { AppLink } from "@/components/shell/AppLink";
import { Container } from "@/components/shell/Container";
import { pageHead } from "@/lib/seo";
import { site } from "@/config/site";
import { BRAND } from "@/config/brand";
import { PhotoFilterExamples } from "@/components/site/PhotoFilterExamples";
import { HOME_EXAMPLES } from "@/components/site/keepsake-examples";
import { FaqList } from "@/components/site/FaqList";
import { HOME_FAQ } from "@/components/site/faq-content";
import { HeroCollage } from "@/components/site/HeroCollage";
import {
  AccessCheckFailed,
  HomeSkeleton,
  LapsedHome,
  ReturningHome,
  useLapsed,
} from "@/components/site/ReturningHome";
import { EarlyTesters } from "@/components/site/EarlyTesters";
import { useNavMode } from "@/components/shell/useNavMode";
import {
  homePromo,
  HOME_EXPLAIN,
  HOME_KEEPSAKE_SUB,
  HOME_WORLDS_SUB,
  HOME_WORLD_BLURBS,
  price,
} from "@/config/commercial";
import { OFFER_POINTS } from "@/components/passport/purchase-copy";
import { track } from "@/passport/events";
import { WORLDS } from "@/passport/worlds";
import "@/design/home-v9.css";
import { uiV2 } from "@/design/ui-flag";
import { HomeV2 } from "@/components/site/v2/HomeV2";
import { LIBRARY_CLAIM_TEXT } from "@/design/library-claim";

export const Route = createFileRoute("/")({
  head: () =>
    uiV2("home")
      ? pageHead({
          title: `Dog Adventures to Do Together | ${site.name}`,
          description: `Discover ${LIBRARY_CLAIM_TEXT} fun things to do with your dog. Take a quick quiz for a personalized preview, or get the Adventure Passport for ${price}, one time.`,
          path: "/",
        })
      : pageHead({
          title: `Dog Adventures, Free to Start | ${site.name}`,
          description: `Find something fun to do together, whatever your day looks like. Your first adventure is free; the full Passport is ${price}, one time.`,
          path: "/",
        }),
  component: HomeEntry,
});

/** Cutover guard (docs/PHASE6-UI.md): the approved homepage renders when the home surface is enabled for this build. */
function HomeEntry() {
  return uiV2("home") ? <HomeV2 /> : <Home />;
}

/**
 * One home page, two audiences. Server HTML and the first client render are the visitor page (hydration matches and the
 * indexable content stays); a verified customer gets the returning-customer home, and a browser that holds an account
 * flag shows a neutral skeleton until access is known (CSS hides the visitor page from the first frame via data-acct).
 */
function Home() {
  const { mode } = useNavMode();
  const lapsed = useLapsed();
  if (mode === "paid") return <ReturningHome />;
  if (mode === "error") return <AccessCheckFailed />;
  if (mode === "loading") return <HomeSkeleton />;
  // This device remembers a purchase whose sign-in expired: a way back in, not the free funnel.
  if (mode === "free" && lapsed) return <LapsedHome />;
  return (
    <div className="pp-home-visitor">
      <SalesHome />
    </div>
  );
}

/** Discover, Experience, Collect: each with a whole, uncropped screen from the free adventure (sample dog, nothing premium). */
const STEPS = [
  {
    h: "Discover",
    p: "Tell us about your dog and the kind of day you're having. Find an adventure that feels right for you both.",
    shot: {
      src: "/demo/home-1-discover.webp",
      width: 560,
      height: 585,
      alt: "The free adventure before it is revealed: a cozy photo, a one-line teaser, and its time, cost and setting.",
    },
  },
  {
    h: "Experience",
    p: "Reveal your adventure and enjoy something different together, at your dog's pace.",
    shot: {
      src: "/demo/home-2-experience.webp",
      width: 560,
      height: 585,
      alt: "The revealed adventure: its title, a short description and the time, cost and supplies at a glance.",
    },
  },
  {
    h: "Collect",
    p: "Collect stamps, record your adventures and make memories along the way.",
    shot: {
      src: "/demo/home-3-stamp.webp",
      width: 560,
      height: 585,
      alt: "The finished free adventure: a paw-print stamp and the line Another little memory made.",
    },
  },
] as const;

function SalesHome() {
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
                <AppLink to="/unlock" className="ed-btn ed-btn-grey" onClick={buy("home-hero")}>
                  {homePromo.secondaryCta}
                </AppLink>
              </div>
              <p className="ed-meta">{homePromo.ctaNote}</p>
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
            Three simple steps to your next adventure
          </h2>
          <p className="hm-sub">{HOME_EXPLAIN}</p>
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
          <p className="hm-sub">{HOME_WORLDS_SUB}</p>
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
                  <span className="hm-tile-blurb">{HOME_WORLD_BLURBS[w.id] ?? w.blurb}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="hm-links">
            <AppLink to="/collections" className="ed-btn ed-btn-quiet">
              {homePromo.collectionsCta}
            </AppLink>
          </p>
        </Container>
      </section>

      <section className="pp-section hm-section hm-tint" aria-labelledby="keepsake-h">
        <Container>
          <h2 id="keepsake-h" className="hm-h2">
            {BRAND.keepsakeHeadline}
          </h2>
          <p className="hm-sub">{HOME_KEEPSAKE_SUB}</p>
          <p className="ed-meta">Your photos stay on your device.</p>
          <ul className="hm-value" aria-label="What the full Passport includes">
            {OFFER_POINTS.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <div className="hm-keepsakes">
            <PhotoFilterExamples
              images={HOME_EXAMPLES}
              caption="Real before and after, made with the same tool you would use. Examples, not customer stories."
            />
          </div>
        </Container>
      </section>

      <EarlyTesters framed summary />

      <section className="pp-section hm-section" aria-labelledby="invite-h">
        <Container>
          <h2 id="invite-h" className="hm-h2">
            Your next adventure starts here.
          </h2>
          <p className="hm-sub">
            Try one complete adventure personalized for you and your dog. No account, no payment,
            just something fun to do together.
          </p>
          <div className="hm-actions">
            <AppLink to="/discover" className="ed-btn ed-btn-primary">
              {homePromo.primaryCta}
            </AppLink>
            <AppLink to="/unlock" className="ed-btn ed-btn-grey" onClick={buy("home-invite")}>
              {homePromo.secondaryCta}
            </AppLink>
          </div>
        </Container>
      </section>

      <section className="pp-section hm-section pt-0" aria-labelledby="faq-h">
        <Container>
          <h2 id="faq-h" className="hm-h2">
            Quick answers
          </h2>
          <div className="ed-measure hm-faq">
            <FaqList items={HOME_FAQ} />
          </div>
          <p className="hm-links">
            <AppLink to="/faq" className="ed-btn ed-btn-quiet">
              All questions and answers
            </AppLink>
          </p>
        </Container>
      </section>
    </>
  );
}
