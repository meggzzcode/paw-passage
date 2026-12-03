// Adventure detail (Prompt 09 sections 29 and 31, design specification 6.9): one vertical reading order, the COMPLETE resolved
// version (title, intro, practical row, materials, suitability, steps, stopping conditions, ending, capture moment all come from
// the ONE compatible version selected), no tabs between the customer and the instructions, "Know when to pause" always visible.
// Engine facts come from GET /api/library/engine. If they cannot be loaded, or no version is compatible, no instructions are shown
// (an honest message instead; the steps are never shown for an unchecked version).
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { AppLink } from "@/components/shell/AppLink";
import { useNavMode } from "@/components/shell/useNavMode";
import { P2Button, P2LinkButton } from "@/components/ui/v2/Button";
import { P2MetaRow } from "@/components/ui/v2/AdventureCard";
import { P2Notice } from "@/components/ui/v2/Notice";
import { V2Icon } from "@/components/ui/v2/icons";
import { StampArt, STAMP_LABELS } from "@/components/passport/art/StampArt";
import {
  BadgeArt,
  BADGE_IDS,
  BADGE_LABELS,
  type BadgeId,
} from "@/components/passport/art/BadgeArt";
import { adventureImage } from "@/design/v2/adventure-images";
import { getSave } from "@/passport/local-store";
import { has } from "@/passport/progress";
import { usePassport } from "@/passport/usePassport";
import { answerAsk, copyFor } from "@/passport/v2/clarify";
import type { EngineCore } from "@/passport/v2/library";
import type { ProfileV2 } from "@/passport/v2/profile";
import { buildConditions } from "@/passport/v2/rank";
import type { PublicCard } from "@/passport/library/types";
import { loadCard, type PremiumCore, type PremiumEdition } from "@/passport/v2-ui/api";
import { versionsFor, type VersionOption } from "@/passport/v2-ui/explore";
import { useProfileV2, writeProfile } from "@/passport/v2-ui/profile-store";
import { clearResume, writeResume } from "@/passport/v2-ui/resume";
import { earnedFor, newlyEarned } from "@/passport/v2-ui/rewards-ui";
import {
  isSaved,
  markComplete,
  addMemoryFor,
  toggleSaved,
  type CompletionKind,
} from "@/passport/v2-ui/save-actions";
import { sitterText } from "@/passport/v2-ui/sitter";
import { collectionTitle } from "@/passport/v2-ui/view-model";
import { rewardLabel, withDogName } from "@/passport/v2-ui/wording";
import { track } from "@/passport/events";
import { loadKeepsakeEditor } from "@/components/passport/keepsake-loader";
import { keepsakeAdventure } from "@/passport/v2-ui/keepsake-adventure";
import { Page, Pic, RichText, Status, useEntitledData } from "./shared";

const Editor = lazy(() => loadKeepsakeEditor().then((m) => ({ default: m.Keepsake })));

export function AdventureDetailV2({
  id,
  version,
  onVersion,
}: {
  id: string;
  version: string | undefined;
  onVersion: (v: string) => void;
}) {
  const { mode } = useNavMode();
  const ent = useEntitledData(mode === "paid");
  if (mode === "free")
    return (
      <Page>
        <BackLink />
        <section className="p2-nomatch" aria-labelledby="ad-free">
          <h1 id="ad-free">This adventure is part of the full Passport.</h1>
          <p>Sign in with the email you used to buy, or look at the Passport.</p>
          <div className="p2-actions">
            <P2LinkButton to="/welcome">Sign in</P2LinkButton>
            <P2LinkButton to="/unlock" variant="secondary">
              See the Passport
            </P2LinkButton>
          </div>
        </section>
      </Page>
    );
  if (mode !== "paid" || ent.status === "loading")
    return (
      <Page>
        <div
          className="p2-skel"
          aria-busy="true"
          role="status"
          aria-label="Opening your adventure"
        />
      </Page>
    );
  if (ent.status !== "ready")
    return (
      <Page>
        <BackLink />
        <section className="p2-nomatch" aria-labelledby="ad-err">
          <h1 id="ad-err">
            {ent.status === "not_entitled"
              ? "This adventure is part of the full Passport."
              : "We couldn't open this adventure."}
          </h1>
          <P2Notice kind="caution">
            <p>
              {ent.status === "not_entitled"
                ? "Sign in with the email you used to buy, or look at the Passport."
                : "This is usually temporary. Nothing has been deleted."}
            </p>
          </P2Notice>
          <div className="p2-actions">
            {ent.status === "not_entitled" ? (
              <>
                <P2LinkButton to="/welcome">Sign in</P2LinkButton>
                <P2LinkButton to="/unlock" variant="secondary">
                  See the Passport
                </P2LinkButton>
              </>
            ) : (
              <P2Button onClick={ent.retry}>Try again</P2Button>
            )}
          </div>
        </section>
      </Page>
    );
  const core = ent.data.premium.find((c) => c.id === id);
  const engineCore = ent.data.engine?.cores.find((c) => c.id === id);
  if (!core)
    return (
      <Page>
        <BackLink />
        <section className="p2-nomatch" aria-labelledby="nf-h">
          <h1 id="nf-h">We couldn't find that adventure.</h1>
          <P2LinkButton to="/discover">Back to Explore</P2LinkButton>
        </section>
      </Page>
    );
  return (
    <Page>
      <Detail
        core={core}
        engineReady={!!engineCore}
        engineCore={engineCore}
        premium={ent.data.premium}
        version={version}
        onVersion={onVersion}
      />
    </Page>
  );
}

const BackLink = () => (
  <p className="p2-back">
    <AppLink to="/discover" className="p2-link">
      <ArrowLeft className="p2-icon" aria-hidden="true" size={16} /> Back to Explore
    </AppLink>
  </p>
);

type Done = { kind: CompletionKind; stamps: string[]; milestones: number[] };

function Detail({
  core,
  engineCore,
  engineReady,
  premium,
  version,
  onVersion,
}: {
  core: PremiumCore;
  engineCore: EngineCore | undefined;
  engineReady: boolean;
  premium: PremiumCore[];
  version: string | undefined;
  onVersion: (v: string) => void;
}) {
  const { profile } = useProfileV2();
  const { save } = usePassport();
  const [card, setCard] = useState<PublicCard | null>(null);
  const [status, setStatus] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const dog = profile.name?.trim() || undefined;
  useEffect(() => {
    void loadCard(core.id).then(setCard);
  }, [core.id]);

  const vl = useMemo(
    () => (engineCore ? versionsFor(engineCore, profile, {}) : null),
    [engineCore, profile],
  );
  const chosen: VersionOption | undefined =
    vl?.options.find((o) => o.editionId === version) ??
    vl?.options.find((o) => o.editionId === vl.best);
  const edition: PremiumEdition | undefined = core.editions.find((e) => e.id === chosen?.editionId);

  useEffect(() => {
    if (chosen && vl?.state === "ok")
      writeResume({ id: core.id, edition: chosen.editionId, at: Date.now() });
  }, [core.id, chosen?.editionId, vl?.state]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!engineReady || !vl)
    return (
      <>
        <BackLink />
        <section className="p2-nomatch" aria-labelledby="ne-h">
          <h1 id="ne-h">{core.title}</h1>
          <P2Notice kind="caution">
            <p>
              We couldn't check this adventure against your dog's profile just now, so we're not
              showing the steps. Please try again in a moment.
            </p>
          </P2Notice>
        </section>
      </>
    );

  const head = (
    <>
      <BackLink />
      <header className="p2-ad-head">
        <Pic
          image={adventureImage(core.id)}
          collectionTitle={collectionTitle(core.collection)}
          className="p2-ad-img"
          eager
        />
        <p className="p2-eyebrow">{collectionTitle(core.collection)}</p>
        <h1>{core.title}</h1>
      </header>
    </>
  );

  if (vl.state === "none" || !chosen || !edition)
    return (
      <>
        {head}
        <P2Notice kind="caution">
          <p>
            <b>This isn't a match for your dog right now.</b>
          </p>
          <p>
            Based on what you've told us, none of the versions fits. If something has changed,
            update your profile and we'll look again.
          </p>
        </P2Notice>
        <div className="p2-actions">
          <P2LinkButton to="/passport" search={{ edit: "profile" } as never}>
            Update our profile
          </P2LinkButton>
          <P2LinkButton to="/discover" variant="secondary">
            Back to Explore
          </P2LinkButton>
        </div>
      </>
    );

  if (vl.state === "check")
    return (
      <>
        {head}
        <CheckFirst option={chosen} onDone={(p) => writeProfile(p)} profile={profile} />
      </>
    );

  const ins = edition.instructions;
  const ev = vl.evals.get(chosen.editionId);
  const conditions = ev ? buildConditions(ev) : [];
  const steps = ins?.form === "inherits_core" ? core.coreSteps : (ins?.steps ?? []);
  const n = (s: string) => withDogName(s, dog);
  const finished = has(save.done, core.id);
  const practical = {
    duration: chosen.facts.duration,
    setting: chosen.facts.setting,
    cost: chosen.facts.cost,
    preparation: chosen.facts.preparation,
  };
  const rewards = chosen.edition.rewards.map(rewardLabel);
  const sitter = chosen.edition.sitterOk;

  async function complete() {
    const before = earnedFor(getSave(), premium);
    const kind = markComplete(core.id);
    const after = earnedFor(getSave(), premium);
    const gain = kind === "first" ? newlyEarned(before, after) : { stamps: [], milestones: [] };
    clearResume();
    track("adventure_completed", { kind });
    setDone({ kind, ...gain });
  }

  if (done)
    return (
      <>
        {head}
        <CompletionV2
          done={done}
          core={core}
          edition={edition}
          dogName={dog}
          onBack={() => setDone(null)}
        />
      </>
    );

  return (
    <>
      {head}
      {core.intro && (
        <p className="p2-lead p2-intro">
          <RichText text={n(core.intro)} />
        </p>
      )}
      <P2MetaRow practical={practical} />
      {rewards.length > 0 && (
        <p className="p2-meta">Rewards in this version: {rewards.join(", ")}.</p>
      )}

      <section className="p2-ad-ver" aria-labelledby="ver-h">
        <h2 id="ver-h">Your version</h2>
        <p>
          <b>{chosen.name}</b>
        </p>
        {vl.options.length > 1 && (
          <fieldset className="p2-fs">
            <legend>See other ways to do this</legend>
            <div className="p2-tiles">
              {vl.options.map((o) => (
                <label
                  key={o.editionId}
                  className={`p2-tile${o.editionId === chosen.editionId ? " is-on" : ""}`}
                >
                  <input
                    type="radio"
                    name="version"
                    checked={o.editionId === chosen.editionId}
                    onChange={() => onVersion(o.editionId)}
                  />
                  <span className="p2-tile-mark" aria-hidden="true">
                    {o.editionId === chosen.editionId && <V2Icon name="check" />}
                  </span>
                  <span>
                    {o.name}
                    <small className="p2-meta">
                      {" "}
                      {o.facts.duration} · {o.facts.cost}
                    </small>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </section>

      <section aria-labelledby="need-h" className="p2-ad-sec">
        <h2 id="need-h">What you'll need</h2>
        {edition.materials.length > 0 ? (
          <ul className="p2-plain">
            {edition.materials.map((m) => (
              <li key={m}>
                <RichText text={n(m)} />
              </li>
            ))}
          </ul>
        ) : (
          <p>Nothing special. A comfortable space and some time together.</p>
        )}
      </section>
      {core.before.length > 0 && (
        <section aria-labelledby="bef-h" className="p2-ad-sec">
          <h2 id="bef-h">Before we begin</h2>
          <ul className="p2-plain">
            {core.before.map((b) => (
              <li key={b}>
                <RichText text={n(b)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="suit-h" className="p2-ad-sec">
        <h2 id="suit-h">Suitability and safety</h2>
        <P2Notice kind="caution">
          <p>
            <b>Check whether this suits your dog.</b> You know them best.{" "}
            {card?.essentialSuitability ?? ""}
          </p>
          {ins?.safety &&
            n(ins.safety)
              .split(/\s+-\s+(?=\*\*)/)
              .map((t) => (
                <p key={t}>
                  <RichText text={t} />
                </p>
              ))}
          {conditions.length > 0 && (
            <ul className="p2-plain">
              {conditions.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          )}
        </P2Notice>
        <p className="p2-meta">
          Supervision:{" "}
          {chosen.edition.supervision === "together"
            ? "Together"
            : "Together, with active supervision"}
          .
        </p>
      </section>

      <section aria-labelledby="steps-h" className="p2-ad-sec">
        <h2 id="steps-h">The adventure</h2>
        {ins?.form === "inherits_core" && ins.specifics && (
          <p>
            <RichText text={n(ins.specifics)} />
          </p>
        )}
        <ol className="p2-steps-list">
          {steps.map((s) => (
            <li key={s.n}>
              {s.heading && <h3>{s.heading}</h3>}
              <p>
                <RichText text={n(s.body)} />
              </p>
            </li>
          ))}
        </ol>
      </section>

      {ins && ins.pause.length > 0 && (
        <section aria-labelledby="pause-h" className="p2-ad-sec">
          <h2 id="pause-h">Know when to pause</h2>
          <ul className="p2-plain">
            {ins.pause.map((p) => (
              <li key={p}>
                <RichText text={n(p)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {ins?.ending && (
        <section aria-labelledby="end-h" className="p2-ad-sec">
          <h2 id="end-h">A natural ending</h2>
          <p>
            <RichText text={n(ins.ending)} />
          </p>
        </section>
      )}
      {ins?.capture && (
        <section aria-labelledby="cap-h" className="p2-ad-sec">
          <h2 id="cap-h">A moment worth capturing</h2>
          <p>
            <RichText text={n(ins.capture)} />
          </p>
          <p className="p2-meta">Totally optional. It is never needed to finish.</p>
        </section>
      )}

      <div className="p2-actions p2-ad-actions">
        <P2Button large onClick={() => void complete()}>
          {finished ? "Mark this one done again" : "Mark adventure complete"}
        </P2Button>
        <P2Button
          variant="secondary"
          aria-pressed={isSaved(core.id)}
          onClick={() =>
            setStatus(toggleSaved(core.id) ? "Saved for later." : "Removed from saved.")
          }
        >
          {isSaved(core.id) ? "Saved for later" : "Save for later"}
        </P2Button>
      </div>
      <p className="p2-meta">
        No photo or reflection needed. Mark it complete whenever you've enjoyed it, even if you
        stopped early.
      </p>

      {sitter && (
        <section aria-labelledby="sit-h" className="p2-ad-sec p2-sitter">
          <h2 id="sit-h">Someone else looking after your dog?</h2>
          <p>
            This version works well for a sitter. We'll copy just the instructions, familiar items,
            approved rewards and stopping conditions as text. Nothing from your account is included.
          </p>
          <P2Button
            variant="secondary"
            onClick={async () => {
              const text = sitterText({
                title: core.title,
                edition,
                dogName: dog,
                rewards,
                supervision:
                  chosen.edition.supervision === "together"
                    ? "Together"
                    : "Together, with active supervision",
                restrictions: conditions,
                pause: ins?.pause ?? [],
              });
              try {
                await navigator.clipboard.writeText(text);
                setStatus("Sitter instructions copied.");
              } catch {
                setStatus("Couldn't copy automatically. Try again.");
              }
            }}
          >
            Copy sitter instructions
          </P2Button>
        </section>
      )}
      <Status>{status}</Status>
    </>
  );
}
function CheckFirst({
  option,
  profile,
  onDone,
}: {
  option: VersionOption;
  profile: ProfileV2;
  onDone: (p: ProfileV2) => void;
}) {
  const picked = useRef<Record<string, string>>({});
  return (
    <section className="p2-panel" aria-labelledby="chk-h">
      <h2 id="chk-h">A quick check first</h2>
      <p>
        To show you the steps for <b>{option.name}</b>, we need to know a little more.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          let p = profile;
          for (const k of option.ask.slice(0, 2))
            p = answerAsk(p, k, picked.current[k] ?? "not_sure", Date.now(), option.editionId);
          onDone(p);
        }}
      >
        {option.ask.slice(0, 2).map((k) => {
          const c = copyFor(k);
          return (
            <fieldset key={k} className="p2-fs">
              <legend>{c.question}</legend>
              <div className="p2-tiles">
                {c.options.map((o) => (
                  <label key={o.value} className="p2-tile">
                    <input
                      type="radio"
                      name={`chk-${k}`}
                      onChange={() => (picked.current[k] = o.value)}
                    />
                    <span className="p2-tile-mark" aria-hidden="true" />
                    <span>{o.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}
        <P2Button type="submit">Check again</P2Button>
      </form>
    </section>
  );
}

function CompletionV2({
  done,
  core,
  edition,
  dogName,
  onBack,
}: {
  done: Done;
  core: PremiumCore;
  edition: PremiumEdition;
  dogName: string | undefined;
  onBack: () => void;
}) {
  const h = useRef<HTMLHeadingElement>(null);
  const [memory, setMem] = useState("");
  const [msg, setMsg] = useState("");
  const [keep, setKeep] = useState(false);
  useEffect(() => h.current?.focus(), []);
  const adv = useMemo(() => keepsakeAdventure(core, done.stamps), [core, done.stamps]);
  return (
    <section className="p2-complete" aria-labelledby="done-h">
      <h1 id="done-h" ref={h} tabIndex={-1}>
        {done.kind === "first"
          ? "Another little adventure together."
          : "Another lovely moment to remember."}
      </h1>
      <p className="p2-lead">
        {core.title}
        {edition.name ? ` · ${edition.name}` : ""}
      </p>
      {done.kind === "first" && (done.stamps.length > 0 || done.milestones.length > 0) && (
        <div className="p2-earned" role="status">
          <h2 className="p2-h-small">Newly earned</h2>
          <ul className="p2-stamps">
            {done.stamps.map((s) => (
              <li key={s}>
                <StampArt id={s} state="earned" size={96} />
                <span>{(STAMP_LABELS as Record<string, string>)[s] ?? s}</span>
              </li>
            ))}
            {done.milestones.map((m) => {
              const bid = `milestone-${m}`;
              return (
                <li key={m}>
                  {(BADGE_IDS as readonly string[]).includes(bid) && (
                    <BadgeArt id={bid as BadgeId} state="earned" size={96} />
                  )}
                  <span>{(BADGE_LABELS as Record<string, string>)[bid] ?? `${m} adventures`}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {done.kind === "repeat" && (
        <p className="p2-meta">
          A repeat is a lovely thing. It doesn't add to your count of different adventures.
        </p>
      )}
      <div className="p2-field">
        <label className="p2-label" htmlFor="mem">
          Add a memory (optional)
        </label>
        <textarea
          id="mem"
          className="p2-input"
          rows={3}
          maxLength={280}
          value={memory}
          onChange={(e) => setMem(e.target.value)}
          aria-describedby="mem-help"
        />
        <p id="mem-help" className="p2-help">
          {withDogName("A line about the day. Written memories sync with your Passport.", dogName)}
        </p>
      </div>
      <div className="p2-actions">
        <P2Button
          variant="secondary"
          disabled={!memory.trim()}
          onClick={() => {
            addMemoryFor(core.id, memory);
            setMsg("Memory saved.");
          }}
        >
          Save memory
        </P2Button>
        <P2Button variant="secondary" onClick={() => setKeep(!keep)} aria-expanded={keep}>
          Make a keepsake
        </P2Button>
        <P2LinkButton to="/discover">Back to Explore</P2LinkButton>
        <button type="button" className="p2-quiet" onClick={onBack}>
          Look at the adventure again
        </button>
      </div>
      {keep && (
        <Suspense fallback={<p className="p2-meta">Opening the keepsake maker...</p>}>
          <Editor adventure={adv} dogName={dogName} memory={memory} />
        </Suspense>
      )}
      <Status>{msg}</Status>
    </section>
  );
}
