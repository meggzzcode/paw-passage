/** Gear hub header: the shared page title, one line of context and two jump links. No photo collage. */
export function GearHero({ tripHeading }: { tripHeading?: string | undefined } = {}) {
  return (
    <section aria-labelledby="gear-hero-title" className="ed-head mt-6 max-w-[var(--ed-col)]">
      <p className="ed-overline">Dog travel essentials</p>
      <h1 id="gear-hero-title" className="ed-h1">
        {tripHeading ?? "Travel essentials for your dog"}
      </h1>
      <p className="ed-lede">Researched gear for road trips and cabin stays with your dog.</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <a href="#trips" className="ed-btn ed-btn-secondary">
          Find gear for your trip
        </a>
        <a href="#categories" className="ed-btn ed-btn-quiet">
          Browse all categories
        </a>
      </div>
    </section>
  );
}
