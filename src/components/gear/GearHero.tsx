import { images } from "@/lib/images";

/** Three existing editorial photographs (Unsplash License, see docs/IMAGE-CREDITS.md). Alt text describes each photo. */
function HeroPhotos() {
  const shots = [
    { key: "gear-car-safety", cls: "left-0 top-0 h-44 w-64", pos: "object-[50%_40%]" },
    { key: "gear-portable-fence", cls: "right-0 top-24 h-44 w-60", pos: "object-[50%_35%]" },
    { key: "gear-first-aid", cls: "bottom-0 left-16 h-36 w-56", pos: "object-center" },
  ] as const;
  return (
    <div className="relative hidden h-[21rem] w-full max-w-md justify-self-end lg:block">
      {shots.map(({ key, cls, pos }) => {
        const img = images[key];
        return (
          <img
            key={key}
            src={img.card ?? img.src}
            alt={img.alt}
            width={960}
            height={640}
            loading="eager"
            decoding="async"
            className={`absolute ${cls} rounded-2xl border border-border/70 object-cover shadow-card ${pos}`}
          />
        );
      })}
    </div>
  );
}

export function GearHero({ tripHeading }: { tripHeading?: string | undefined } = {}) {
  return (
    <section
      aria-labelledby="gear-hero-title"
      className="mt-5 grid items-center gap-8 overflow-hidden rounded-3xl bg-muted/60 px-5 py-6 sm:px-8 md:py-12 lg:grid-cols-[1.1fr_1fr] lg:px-12"
    >
      <div className="max-w-xl">
        <p className="eyebrow">Dog travel essentials</p>
        <h1 id="gear-hero-title" className="mt-3 text-4xl leading-tight md:text-5xl">
          {tripHeading ?? "Good gear. Better getaways."}
        </h1>
        <p className="mt-3 text-base text-muted-foreground md:text-lg">
          Thoughtful essentials for easier road trips, cozy cabin stays, and adventures with your
          dog.
        </p>
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <a
            href="#trips"
            className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-6 font-medium text-primary-foreground transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Find gear for your trip
          </a>
          <a
            href="#categories"
            className="inline-flex h-11 items-center justify-center rounded-full border border-border bg-background px-6 font-medium transition hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Browse all categories
          </a>
        </div>
      </div>
      <HeroPhotos />
    </section>
  );
}
