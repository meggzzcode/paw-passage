import type { ReactNode } from "react";
import { AppLink } from "@/components/shell/AppLink";
import { LogoMark } from "@/components/shell/Logo";
import { V2Icon } from "./icons";
import type { PublicAdventureView } from "./adventure-projection";

/** Time, setting, cost and preparation, each with an icon and words (spec component 9). */
export function P2MetaRow({ practical }: { practical: PublicAdventureView["practical"] }) {
  return (
    <ul className="p2-metarow" aria-label="Practical details">
      <li>
        <V2Icon name="clock" />
        {practical.duration}
      </li>
      <li>
        <V2Icon name="pin" />
        {practical.setting}
      </li>
      <li>
        <V2Icon name="coin" />
        {practical.cost}
      </li>
      {practical.preparation && (
        <li>
          <V2Icon name="bag" />
          {practical.preparation}
        </li>
      )}
    </ul>
  );
}

/** Image, or the neutral "Illustration to come" tile when the activity has no suitable picture yet. */
export function P2AdventureImage({
  image,
  className,
  loading = "lazy",
}: {
  image: PublicAdventureView["image"];
  className: string;
  loading?: "lazy" | "eager";
}) {
  if (!image)
    return (
      <div className="p2-card-gap" role="img" aria-label="Illustration to come">
        <LogoMark size={28} />
        <span>Illustration to come</span>
      </div>
    );
  return (
    <img
      className={className}
      src={image.src}
      alt={image.alt}
      width={640}
      height={480}
      loading={loading}
      decoding="async"
    />
  );
}

/**
 * Adventure card (spec component 6). One tab stop: the title is a stretched link when `adventure.href` is set.
 * Public projection only: there is nowhere to put instructions.
 */
export function P2AdventureCard({
  adventure,
  badges,
  note,
  headingLevel = 3,
  compact,
}: {
  adventure: PublicAdventureView;
  badges?: ReactNode;
  /** One short line under the details, for example "Check whether this suits your dog." */
  note?: ReactNode;
  headingLevel?: 2 | 3 | 4;
  compact?: boolean;
}) {
  const H = `h${headingLevel}` as "h2" | "h3" | "h4";
  return (
    <article className="p2-card">
      <P2AdventureImage image={adventure.image} className="p2-card-img" />
      <div className="p2-card-body">
        {badges && <div className="p2-pills">{badges}</div>}
        <H>
          {adventure.href ? (
            <AppLink to={adventure.href} className="p2-stretch">
              {adventure.title}
            </AppLink>
          ) : (
            adventure.title
          )}
        </H>
        {!compact && <p className="p2-hook">{adventure.hook}</p>}
        <P2MetaRow practical={adventure.practical} />
        {note && <p className="p2-card-note">{note}</p>}
      </div>
    </article>
  );
}
