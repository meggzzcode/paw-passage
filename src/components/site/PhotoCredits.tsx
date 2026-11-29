import { FILTER_EXAMPLES } from "./keepsake-examples";

/** Photographer credits for the sample keepsakes (kept off the sales pages; the examples link here from the footer note). */
export function PhotoCredits({ images = FILTER_EXAMPLES }: { images?: typeof FILTER_EXAMPLES }) {
  const credited = images.filter((e) => e.credit);
  if (credited.length === 0) return null;
  return (
    <section id="photo-credits" className="pg-credits" aria-labelledby="photo-credits-h">
      <h2 id="photo-credits-h">Photo credits</h2>
      <p>
        The sample keepsakes on our pages are made from public domain (CC0) photographs from
        Wikimedia Commons.
      </p>
      <ul>
        {credited.map((e) => (
          <li key={e.src}>
            {e.label}: photo by{" "}
            <a href={e.credit!.url} rel="noopener noreferrer" target="_blank">
              {e.credit!.author}
            </a>
            , CC0, via Wikimedia Commons.
          </li>
        ))}
      </ul>
    </section>
  );
}
