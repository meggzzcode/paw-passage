// Plain-language answer to "where does my stuff live?". Shared by /unlock and /passport.
export function TrustBlock({
  heading = "Your data and your photos",
  entitled = false,
}: {
  heading?: string;
  /** A paying customer already has sync: never tell them that buying adds it. */
  entitled?: boolean;
}) {
  return (
    <section className="ed-surface ed-stack pv12-trust" aria-labelledby="trust-h">
      <h3 id="trust-h" className="ed-h3">
        {heading}
      </h3>
      <ul className="co-plain">
        <li>
          <strong>Your progress is saved on your device.</strong>
          {entitled ? "" : " No account is needed to use the free Passport."}
        </li>
        <li>
          <strong>Back up my Passport any time, free.</strong> It is a small file you can keep or
          move to another device.
        </li>
        <li>
          <strong>Photos never leave your device.</strong> Personalized keepsakes in the full
          Passport are made in your browser and are never uploaded.
        </li>
        {entitled ? (
          <li>
            <strong>Your progress syncs.</strong> With your Passport, your progress follows you
            across devices, and you can restore it with your purchase code.
          </li>
        ) : (
          <li>
            <strong>The full Passport adds sync.</strong> With it your progress follows you across
            devices, and you can restore it with your purchase code.
          </li>
        )}
      </ul>
    </section>
  );
}
