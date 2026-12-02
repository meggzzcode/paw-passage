import { useMemo } from "react";
import { AppLink } from "@/components/shell/AppLink";
import { useNavMode } from "@/components/shell/useNavMode";
import { P2LinkButton } from "@/components/ui/v2/Button";
import { P2AdventureCard } from "@/components/ui/v2/AdventureCard";
import { P2Accordion } from "@/components/ui/v2/Accordion";
import { P2Notice } from "@/components/ui/v2/Notice";
import { V2Icon } from "@/components/ui/v2/icons";
import { price } from "@/config/commercial";
import { TESTIMONIALS, publishable } from "@/config/testimonials";
import { FILTER_EXAMPLES } from "@/components/site/keepsake-examples";
import { track } from "@/passport/events";
import { useAuthConfig } from "@/lib/auth-client";
import {
  AccessCheckFailed,
  HomeSkeleton,
  LapsedHome,
  ReturningHome,
  useLapsed,
} from "@/components/site/ReturningHome";
import "@/design/v2/tokens.css";
import "@/design/v2/components.css";
import "@/design/v2/site.css";
import {
  COLLECTIONS,
  EXAMPLE_ADVENTURES,
  FOUNDER,
  HERO_IMAGE,
  HERO_LEAD,
  HOME_TESTIMONIAL_IDS,
  OFFER_FEATURES,
  PERSONALIZATION,
  STEPS,
  homeFaqs,
} from "./home-content";

/** Same access gating as the existing home page; only the visitor page changes. Paid customers keep the returning home until Explore ships. */
export function HomeV2() {
  const { mode } = useNavMode();
  const lapsed = useLapsed();
  if (mode === "paid") return <ReturningHome />;
  if (mode === "error") return <AccessCheckFailed />;
  if (mode === "loading") return <HomeSkeleton />;
  if (mode === "free" && lapsed) return <LapsedHome />;
  return <SalesHomeV2 />;
}

function Head({ title, lead, id }: { title: string; lead?: string; id: string }) {
  return (
    <div className="p2-head">
      <h2 id={id}>{title}</h2>
      {lead && <p className="p2-lead p2-mid">{lead}</p>}
    </div>
  );
}

function Stars({ n }: { n: number }) {
  return (
    <span className="p2-stars" role="img" aria-label={`${n} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <V2Icon key={i} name="star" fill={i <= n ? "currentColor" : "none"} />
      ))}
    </span>
  );
}

export function SalesHomeV2() {
  const buy = (where: string) => () => track("purchase_cta_clicked", { where });
  const cfg = useAuthConfig();
  const faqs = useMemo(() => homeFaqs(cfg.copy.mode), [cfg.copy.mode]);
  const tests = useMemo(() => {
    const pool = publishable(TESTIMONIALS);
    return HOME_TESTIMONIAL_IDS.map((id) => pool.find((t) => t.id === id)).filter(
      (t): t is NonNullable<typeof t> => !!t,
    );
  }, []);
  const keepsake = FILTER_EXAMPLES.find((e) => e.src === "/examples/birthday.webp");
  const strip = FILTER_EXAMPLES.filter((e) =>
    [
      "/examples/postcard.webp",
      "/examples/trading-card.webp",
      "/examples/certificate.webp",
      "/examples/magazine.webp",
    ].includes(e.src),
  );
  return (
    <div className="pp2 p2-page p2-home">
      <div className="p2-wrap">
        <section className="p2-hero" aria-labelledby="home-h1">
          <div>
            <p className="p2-eyebrow">More than your usual walk</p>
            <h1 id="home-h1">Life with your dog is an adventure.</h1>
            <p className="p2-hero-lead">{HERO_LEAD}</p>
            <div className="p2-actions" style={{ margin: "1.5rem 0 0.875rem" }}>
              <P2LinkButton to="/discover" large>
                Find our adventure match
              </P2LinkButton>
              <P2LinkButton to="/unlock" variant="secondary" large onClick={buy("home-hero")}>
                Get the Passport · {price}
              </P2LinkButton>
            </div>
            <p style={{ margin: "0 0 0.25rem", fontWeight: 600 }}>One payment. No subscription.</p>
            <p className="p2-meta" style={{ margin: 0 }}>
              Take a quick quiz and see your personalized preview. No sign-up needed.
            </p>
          </div>
          <div className="p2-hero-photo">
            <img
              className="p2-hero-main"
              src={HERO_IMAGE.src}
              alt={HERO_IMAGE.alt}
              width={800}
              height={1000}
              fetchPriority="high"
            />
            <div className="p2-hero-float" role="group" aria-label="Example adventure card">
              <img src="/examples/detective-photo.webp" alt="" width={400} height={225} />
              <div>
                <p className="p2-ex-label">Example adventure</p>
                <b>Park Play Day</b>
                <div className="p2-meta">20-45 min · Outdoors · Free</div>
              </div>
            </div>
            <p className="p2-cap">Illustrative image.</p>
          </div>
        </section>
      </div>

      <section className="p2-sect" style={{ paddingTop: 0 }} aria-labelledby="ex-h">
        <div className="p2-wrap">
          <Head
            id="ex-h"
            title="So many ways to spend time together."
            lead="From quick indoor games to little weekend getaways, find something that feels right for both of you."
          />
          <div className="p2-grid p2-g4">
            {EXAMPLE_ADVENTURES.map((a) => (
              <P2AdventureCard key={a.id} adventure={a} headingLevel={3} />
            ))}
          </div>
          <p className="p2-meta p2-center" style={{ marginTop: "0.75rem" }}>
            Example adventures. Each one lists who it suits and what to check first.
          </p>
          <p className="p2-center">
            <P2LinkButton to="/previews" variant="secondary">
              Explore all adventures
            </P2LinkButton>
          </p>
        </div>
      </section>

      <section className="p2-sect p2-tint" id="how" aria-labelledby="how-h">
        <div className="p2-wrap">
          <Head id="how-h" title="Your next adventure starts here." />
          <ol
            className="p2-grid p2-g3 p2-g1m"
            style={{ gap: "2rem", listStyle: "none", padding: 0, margin: 0 }}
          >
            {STEPS.map((s, i) => (
              <li key={s.h} className="p2-steps-col">
                <div className="p2-step">
                  <span className="p2-num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <div>
                    <h3 style={{ marginBottom: "0.25rem" }}>
                      <span className="p2-sr">Step {i + 1}: </span>
                      {s.h}
                    </h3>
                    <p style={{ margin: 0, color: "var(--text-2)" }}>{s.p}</p>
                  </div>
                </div>
                <img
                  className="p2-shot"
                  src={s.src}
                  alt={s.alt}
                  loading="lazy"
                  width={560}
                  height={560}
                />
              </li>
            ))}
          </ol>
          <p className="p2-meta p2-center" style={{ marginTop: "1rem" }}>
            Example screens with sample data.
          </p>
          <p className="p2-center">
            <P2LinkButton to="/discover" large>
              Find our adventure match
            </P2LinkButton>
          </p>
        </div>
      </section>

      <section className="p2-sect" aria-labelledby="diff-h">
        <div className="p2-wrap">
          <Head
            id="diff-h"
            title="Different dogs. Different adventures."
            lead="A curious nose, a playful pup or a dog who loves taking things slowly. Find experiences that fit the dog you know and love."
          />
          <div className="p2-grid p2-g2" style={{ gap: "1.5rem" }}>
            {PERSONALIZATION.map((x) => (
              <article key={x.tag} className="p2-card p2-card-flat">
                <div className="p2-card-body" style={{ padding: "1.375rem", gap: "0.75rem" }}>
                  <p className="p2-ex-label">Example match {x.tag} · not your result</p>
                  <div className="p2-match-head">
                    <img src={x.img} alt="" width={96} height={96} loading="lazy" />
                    <div>
                      <b>{x.who}</b>
                      <div className="p2-meta">{x.likes}</div>
                    </div>
                  </div>
                  <P2Notice>
                    <b>Recommended: {x.pick}</b>
                    <br />
                    {x.text}
                  </P2Notice>
                </div>
              </article>
            ))}
          </div>
          <p className="p2-center" style={{ marginTop: "1.75rem" }}>
            <P2LinkButton to="/discover" variant="secondary" large>
              See what suits your dog
            </P2LinkButton>
          </p>
        </div>
      </section>

      <section className="p2-sect p2-tint" aria-labelledby="coll-h">
        <div className="p2-wrap">
          <Head id="coll-h" title="Something for every kind of day." />
          <ul className="p2-collgrid" aria-label="Collections">
            {COLLECTIONS.map((c) => (
              <li key={c.slug}>
                <article className="p2-card p2-coll">
                  <img
                    className="p2-card-img"
                    src={c.img}
                    alt={c.alt}
                    loading="lazy"
                    width={600}
                    height={400}
                  />
                  <div className="p2-card-body">
                    <h3>
                      <AppLink
                        to="/previews"
                        search={{ collection: c.slug } as never}
                        className="p2-stretch"
                      >
                        {c.title}
                      </AppLink>
                    </h3>
                    <p className="p2-hook">{c.line}</p>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="p2-sect" aria-labelledby="demo-h">
        <div className="p2-wrap">
          <div className="p2-two">
            <div>
              <h2 id="demo-h">Your adventures. Your own little world.</h2>
              <p className="p2-lead">
                Save the things you want to try, find activities suited to your dog and collect
                little reminders of everything you've enjoyed together.
              </p>
              <ul className="p2-ticks">
                {[
                  "Personalized recommendations",
                  "Saved adventure ideas",
                  "Progress, kept quietly in the background",
                  "Collectible stamps",
                ].map((t) => (
                  <li key={t}>
                    <V2Icon name="check" />
                    {t}
                  </li>
                ))}
              </ul>
              <p className="p2-meta">Example screens with sample data.</p>
            </div>
            <div className="p2-demo-shots">
              <img
                src="/v2/ui/explore.png"
                alt="Example screen of the Explore page with a picked-for-you adventure"
                loading="lazy"
                width={560}
                height={700}
              />
              <img
                src="/v2/ui/passport.png"
                alt="Example screen of My Passport with stamps"
                loading="lazy"
                width={560}
                height={700}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="p2-sect p2-tint" aria-labelledby="keep-h">
        <div className="p2-wrap">
          <div className="p2-two" style={{ alignItems: "center" }}>
            <div className="p2-ba">
              <figure>
                <img
                  src="/examples/birthday-photo.webp"
                  alt="Before: the original photo of a smiling dog"
                  loading="lazy"
                  width={360}
                  height={640}
                />
                <figcaption>Your photo</figcaption>
              </figure>
              <figure>
                <img
                  src="/examples/birthday.webp"
                  alt={
                    keepsake?.alt ?? "After: the same photo turned into a birthday keepsake card"
                  }
                  loading="lazy"
                  width={540}
                  height={960}
                />
                <figcaption>Your keepsake</figcaption>
              </figure>
            </div>
            <div>
              <h2 id="keep-h">Keep the moments that make it yours.</h2>
              <p className="p2-lead">
                Turn a favorite adventure photo into a personalized keepsake, write down the little
                things you want to remember and build your own collection of memories.
              </p>
              <P2Notice>Download your photo keepsakes to keep them.</P2Notice>
              <p className="p2-cap">
                Example made with the keepsake editor from a freely licensed (CC0) dog photograph by
                Samantha Scholl. Examples, not customer stories.
              </p>
            </div>
          </div>
          {strip.length > 0 && (
            <ul
              className="p2-grid p2-g4"
              style={{ listStyle: "none", padding: 0, margin: "2rem 0 0" }}
              aria-label="More keepsake examples"
            >
              {strip.map((e) => (
                <li key={e.src}>
                  <img
                    src={e.src}
                    alt={e.alt}
                    loading="lazy"
                    width={270}
                    height={480}
                    style={{
                      borderRadius: "0.75rem",
                      border: "1px solid var(--border)",
                      width: "100%",
                      height: "auto",
                    }}
                  />
                  <p className="p2-cap">{e.label}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="p2-sect" aria-labelledby="story-h">
        <div className="p2-wrap">
          <div className="p2-read p2-mid p2-founder">
            <h2 id="story-h">Made for the little adventures in everyday life.</h2>
            {FOUNDER.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>
        </div>
      </section>

      {tests.length > 0 && (
        <section className="p2-sect p2-tint" aria-labelledby="love-h">
          <div className="p2-wrap">
            <Head id="love-h" title="Lovely words from dog lovers." />
            <div className="p2-grid p2-g3 p2-g1m">
              {tests.map((t) => (
                <figure key={t.id} className="p2-quote">
                  {typeof t.rating === "number" && <Stars n={t.rating} />}
                  <blockquote>
                    <p>“{t.text}”</p>
                  </blockquote>
                  <figcaption>{t.displayName}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="p2-sect" aria-labelledby="offer-h">
        <div className="p2-wrap">
          <div className="p2-panel p2-center p2-mid" style={{ maxWidth: "47.5rem" }}>
            <h2 id="offer-h">Ready for your next adventure?</h2>
            <div className="p2-price">{price}</div>
            <p style={{ fontWeight: 600, margin: "0.5rem 0 1.25rem" }}>
              One-time purchase. No subscription.
            </p>
            <ul
              className="p2-ticks"
              style={{ textAlign: "left", maxWidth: "27.5rem", margin: "0 auto 1.5rem" }}
              aria-label="What is included"
            >
              {OFFER_FEATURES.map((x) => (
                <li key={x}>
                  <V2Icon name="check" />
                  <span>{x}</span>
                </li>
              ))}
            </ul>
            <P2LinkButton to="/unlock" large onClick={buy("home-offer")}>
              Get my Adventure Passport
            </P2LinkButton>
            <p style={{ margin: "0.75rem 0 0" }}>
              <AppLink to="/discover" className="p2-link">
                Find our adventure match first
              </AppLink>
            </p>
            <p className="p2-meta" style={{ margin: "0.5rem 0 0" }}>
              14-day money-back guarantee. Contact us within 14 days of purchase.{" "}
              <AppLink to="/refund-policy">Refund policy</AppLink>
            </p>
          </div>
        </div>
      </section>

      <section className="p2-sect" style={{ paddingTop: 0 }} id="faq" aria-labelledby="faq-h">
        <div className="p2-wrap">
          <div className="p2-read p2-mid">
            <h2 id="faq-h" className="p2-center">
              Questions, answered.
            </h2>
            {faqs.map((f) => (
              <P2Accordion key={f.q} question={f.q}>
                <p>{f.a}</p>
              </P2Accordion>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
