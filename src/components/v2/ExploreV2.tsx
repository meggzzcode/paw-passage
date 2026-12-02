// Paid Explore (Prompt 09 section 30, design specification 6.7): a compact greeting, ONE primary recommendation with its action in the
// first viewport (1440x900: title and actions beside the image; 390x844: title and primary action above the fold), today's mood
// chips, the seven collections, saved adventures and resume. No stats dashboard, streaks, leaderboard or second dog portrait.
// Today's mood lives in component state only; it is never written to the profile.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppLink } from "@/components/shell/AppLink";
import { P2Button, P2LinkButton } from "@/components/ui/v2/Button";
import { P2Notice } from "@/components/ui/v2/Notice";
import { V2Icon } from "@/components/ui/v2/icons";
import { COLLECTIONS } from "@/components/site/v2/home-content";
import { adventureImage } from "@/design/v2/adventure-images";
import type { PublicCard } from "@/passport/library/types";
import { has, members } from "@/passport/progress";
import { usePassport } from "@/passport/usePassport";
import type { TodayV2 } from "@/passport/v2/profile";
import { loadCard, loadCatalogue, type Catalogue } from "@/passport/v2-ui/api";
import { MOODS, pickForToday, versionsFor } from "@/passport/v2-ui/explore";
import { useProfileV2, writeProfile } from "@/passport/v2-ui/profile-store";
import { readResume } from "@/passport/v2-ui/resume";
import { earnedFor } from "@/passport/v2-ui/rewards-ui";
import { isSaved, toggleSaved } from "@/passport/v2-ui/save-actions";
import { cardFromItem, collectionTitle, previewSynopsis } from "@/passport/v2-ui/view-model";
import {
  costLabel,
  minutesLabel,
  prepLabel,
  settingLabel,
  withDogName,
} from "@/passport/v2-ui/wording";
import { DraftMergeV2, type DraftCarry } from "./DraftMergeV2";
import { LibraryV2 } from "./LibraryV2";
import { BrowseCard, FeaturedV2, Page, Status, useEntitledData } from "./shared";

export function ExploreV2({
  view,
  onView,
}: {
  view: string | undefined;
  onView: (v: string | undefined) => void;
}) {
  const ent = useEntitledData(true);
  const { save, ready } = usePassport();
  const { profile, ready: pReady } = useProfileV2();
  const [carry, setCarry] = useState<DraftCarry>({});
  const onCarry = useCallback((c: DraftCarry) => setCarry(c), []);
  const onProfile = useCallback((p: typeof profile) => void writeProfile(p), []);

  if (ent.status === "loading" || !ready || !pReady)
    return (
      <Page>
        <div
          className="p2-skel"
          aria-busy="true"
          aria-label="Opening your Passport"
          role="status"
        />
      </Page>
    );
  if (ent.status !== "ready")
    return (
      <Page>
        <section className="p2-nomatch" aria-labelledby="ex-err">
          <h1 id="ex-err">
            {ent.status === "paused"
              ? "We can't confirm your access just now."
              : "We couldn't open your adventures."}
          </h1>
          <P2Notice kind="caution">
            <p>
              {ent.status === "paused"
                ? "Our access check is unavailable for a moment. Your progress is safe and nothing was deleted."
                : "This is usually temporary. Nothing has been deleted."}
            </p>
          </P2Notice>
          <div className="p2-actions">
            <P2Button onClick={ent.retry}>Try again</P2Button>
            <P2LinkButton to="/contact" variant="secondary">
              Contact support
            </P2LinkButton>
          </div>
        </section>
      </Page>
    );
  const { premium, engine } = ent.data;
  const merge = (
    <DraftMergeV2 profile={profile} ready={pReady} onProfile={onProfile} onCarry={onCarry} />
  );
  if (view === "all" || view === "saved" || view === "picked")
    return (
      <Page>
        {merge}
        <LibraryV2
          view={view}
          onView={(v) => onView(v)}
          premium={premium}
          engine={engine}
          save={save}
          profile={profile}
        />
      </Page>
    );
  return (
    <Page>
      {merge}
      <ExploreHome
        premium={premium}
        engine={engine}
        save={save}
        profile={profile}
        carry={carry}
        onView={onView}
      />
    </Page>
  );
}

type Props = Pick<
  React.ComponentProps<typeof LibraryV2>,
  "premium" | "engine" | "save" | "profile"
>;

function ExploreHome({
  premium,
  engine,
  save,
  profile,
  carry,
  onView,
}: Props & { carry: DraftCarry; onView: (v: string | undefined) => void }) {
  const [mood, setMood] = useState<TodayV2["intention"] | undefined>(carry.today?.intention);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [rotation, setRotation] = useState(0);
  const [status, setStatus] = useState("");
  const [cat, setCat] = useState<Catalogue | null>(null);
  const [card, setCard] = useState<PublicCard | null>(null);
  const today: TodayV2 = useMemo(
    () => ({ ...(carry.today ?? {}), ...(mood ? { intention: mood } : {}) }),
    [carry.today, mood],
  );
  const dog = profile.name?.trim() || undefined;

  useEffect(() => {
    void loadCatalogue().then((r) => r.ok && setCat(r.data));
  }, []);

  const rec = useMemo(
    () =>
      engine ? pickForToday(engine, profile, today, save, { exclude: excluded, rotation }) : null,
    [engine, profile, today, save, excluded, rotation],
  );
  const pick = rec?.match ?? null;
  useEffect(() => {
    setCard(null);
    if (pick) void loadCard(pick.coreId).then(setCard);
  }, [pick?.coreId]); // eslint-disable-line react-hooks/exhaustive-deps

  const earned = useMemo(() => earnedFor(save, premium), [save, premium]);
  const savedIds = [...new Set([...members(save.saved), ...members(save.favorites)])];
  const savedItems = (cat?.items ?? []).filter(
    (i) => savedIds.includes(i.id) && !has(save.done, i.id),
  );
  const resume = readResume();
  const resumeItem =
    resume && !has(save.done, resume.id) ? cat?.items.find((i) => i.id === resume.id) : undefined;
  const pickEdition =
    pick &&
    engine?.cores.find((c) => c.id === pick.coreId)?.editions.find((e) => e.id === pick.editionId);
  const saved = pick ? isSaved(pick.coreId) : false;

  return (
    <>
      <header className="p2-greet">
        <h1>Ready for a little adventure?</h1>
        <p className="p2-lead">What shall you and {dog ?? "your dog"} do together today?</p>
      </header>

      {pick && card && pickEdition ? (
        <FeaturedV2
          id={pick.coreId}
          kicker="Picked for you"
          collectionTitle={collectionTitle(card.collection)}
          title={card.title}
          synopsis={withDogName(previewSynopsis(card.synopsis), dog)}
          image={adventureImage(pick.coreId)}
          practical={{
            duration: minutesLabel(pickEdition.durationMin),
            setting: settingLabel(pickEdition.setting),
            cost: costLabel(pickEdition.costUsd),
            preparation: prepLabel(pickEdition.prepMin),
          }}
          reasons={pick.reasons.map((r) => r.text)}
          need={card.requiredEquipment || undefined}
          actions={
            <>
              <P2LinkButton
                to={`/adventures/${pick.coreId}`}
                search={{ v: pick.editionId } as never}
                large
              >
                Let's do this
              </P2LinkButton>
              <P2Button
                variant="secondary"
                aria-pressed={saved}
                onClick={() => {
                  const on = toggleSaved(pick.coreId);
                  setStatus(on ? "Saved for later." : "Removed from saved.");
                }}
              >
                {saved ? "Saved" : "Save for later"}
              </P2Button>
              <P2Button
                variant="secondary"
                disabled={rec!.alternativesRemaining <= 0}
                onClick={() => {
                  setExcluded([...excluded, pick.coreId]);
                  setRotation(rotation + 1);
                  setStatus("Here is another idea.");
                }}
              >
                Find another
              </P2Button>
            </>
          }
        />
      ) : !engine ? (
        <P2Notice kind="caution">
          <p>
            Today's pick isn't available right now. You can still browse everything in the library.
          </p>
        </P2Notice>
      ) : rec && !pick ? (
        <section className="p2-panel" aria-labelledby="ex-none">
          <h2 id="ex-none">
            {rec.state === "needs_clarification"
              ? "Let's get to know your dog."
              : "Nothing fits every detail today."}
          </h2>
          <p>
            {rec.state === "needs_clarification"
              ? "A few answers in your profile will help us pick well. It only takes a minute."
              : "We would rather show nothing than something that doesn't suit your dog. Try a different mood, or browse the library."}
          </p>
          <div className="p2-actions">
            <P2LinkButton to="/passport" search={{ edit: "profile" } as never}>
              Update our profile
            </P2LinkButton>
            <P2Button variant="secondary" onClick={() => onView("all")}>
              Browse the library
            </P2Button>
          </div>
        </section>
      ) : (
        <div
          className="p2-skel p2-skel-feat"
          aria-busy="true"
          role="status"
          aria-label="Finding today's pick"
        />
      )}

      <section className="p2-sect-s" aria-labelledby="mood-h">
        <h2 id="mood-h">What sounds good today?</h2>
        <div className="p2-chips">
          {MOODS.map((m) => (
            <button
              key={m.id}
              type="button"
              className="p2-chip"
              aria-pressed={mood === m.id}
              onClick={() => {
                setMood(mood === m.id ? undefined : m.id);
                setExcluded([]);
                setStatus(mood === m.id ? "Mood cleared." : `Showing ideas for: ${m.label}.`);
              }}
            >
              {mood === m.id && <V2Icon name="check" />}
              {m.label}
            </button>
          ))}
        </div>
        <p className="p2-meta">Today's mood is only for today. It never changes your profile.</p>
      </section>

      {resumeItem && (
        <section className="p2-sect-s" aria-labelledby="resume-h">
          <h2 id="resume-h">Pick up where you left off</h2>
          <p>
            <AppLink to={`/adventures/${resumeItem.id}`} className="p2-link">
              {resumeItem.title}
            </AppLink>
          </p>
        </section>
      )}

      <section className="p2-sect-s" aria-labelledby="coll-h">
        <h2 id="coll-h">Our collections</h2>
        <ul className="p2-collgrid">
          {COLLECTIONS.map((c) => (
            <li key={c.slug}>
              <AppLink className="p2-coll-link" to={`/collections/${c.slug}`}>
                <img src={c.img} alt="" width={320} height={213} loading="lazy" />
                <span>{c.title}</span>
              </AppLink>
            </li>
          ))}
        </ul>
      </section>

      <section className="p2-sect-s" aria-labelledby="saved-h">
        <h2 id="saved-h">Saved for later</h2>
        {savedItems.length === 0 ? (
          <p className="p2-meta">
            Nothing saved yet. Tap "Save for later" on anything you'd like to try together.
          </p>
        ) : (
          <div className="p2-grid p2-g3">
            {savedItems.slice(0, 3).map((i) => (
              <BrowseCard
                key={i.id}
                view={cardFromItem(i, dog)}
                href={`/adventures/${i.id}`}
                states={["saved"]}
              />
            ))}
          </div>
        )}
        <p>
          <button type="button" className="p2-link" onClick={() => onView("all")}>
            See the whole library
          </button>
        </p>
      </section>

      <p className="p2-progress-line">
        <AppLink className="p2-link" to="/passport">
          {earned.count === 0
            ? "Your story starts with your first adventure."
            : `${earned.count} ${earned.count === 1 ? "adventure" : "adventures"} enjoyed together`}
        </AppLink>
      </p>
      <Status>{status}</Status>
    </>
  );
}
