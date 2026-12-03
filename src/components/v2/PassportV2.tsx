// My Passport (design specification 6.11, Prompt 09 section 32): dog identity, Edit profile, one quiet progress line, the existing
// stamp artwork (StampArt / BadgeArt, never repeated placeholders), the approved ladder 1, 5, 10, 20, 30, 40, 50 with no guilt copy,
// saved adventures, history with repeat markers, earlier adventures, account and settings.
import { useMemo, useState } from "react";
import { AppLink } from "@/components/shell/AppLink";
import { useNavMode } from "@/components/shell/useNavMode";
import {
  BadgeArt,
  BADGE_IDS,
  BADGE_LABELS,
  type BadgeId,
} from "@/components/passport/art/BadgeArt";
import { STAMP_LABELS, STAMP_SLUGS, StampArt } from "@/components/passport/art/StampArt";
import { P2Button, P2LinkButton } from "@/components/ui/v2/Button";
import { P2Notice } from "@/components/ui/v2/Notice";
import { has, members } from "@/passport/progress";
import { milestoneDisplay } from "@/passport/milestone-assets";
import { usePassport } from "@/passport/usePassport";
import { HISTORICAL_ONLY_STAMPS, LADDER, visibleStamps } from "@/passport/save-v3/rewards";
import { useProfileV2, writeProfile } from "@/passport/v2-ui/profile-store";
import { repeatCountOf } from "@/passport/v2-ui/save-actions";
import { earnedFor } from "@/passport/v2-ui/rewards-ui";
import { ProfileEditorV2 } from "./ProfileEditorV2";
import { SettingsV2 } from "./SettingsV2";
import { Page, Status, useEntitledData } from "./shared";

export function PassportV2({
  edit,
  onEdit,
}: {
  edit: string | undefined;
  onEdit: (e: string | undefined) => void;
}) {
  const { mode, retry } = useNavMode();
  if (mode === "loading")
    return (
      <Page>
        <div
          className="p2-skel"
          aria-busy="true"
          role="status"
          aria-label="Opening your Passport"
        />
      </Page>
    );
  if (mode === "error")
    return (
      <Page>
        <section className="p2-nomatch" aria-labelledby="pe-h">
          <h1 id="pe-h">We're having trouble opening your Passport.</h1>
          <P2Notice kind="caution">
            <p>This is usually temporary. Nothing about your purchase has changed.</p>
          </P2Notice>
          <div className="p2-actions">
            <P2Button onClick={retry}>Try again</P2Button>
            <P2LinkButton to="/welcome" variant="secondary">
              Sign in
            </P2LinkButton>
            <P2LinkButton to="/contact" variant="secondary">
              Contact support
            </P2LinkButton>
          </div>
        </section>
      </Page>
    );
  if (mode !== "paid")
    return (
      <Page>
        <section className="p2-nomatch" aria-labelledby="pf-h">
          <h1 id="pf-h">Your Passport</h1>
          <p className="p2-lead">
            Sign in with the email you used to buy, or find out what the Passport holds.
          </p>
          <div className="p2-actions">
            <P2LinkButton to="/welcome">Sign in</P2LinkButton>
            <P2LinkButton to="/unlock" variant="secondary">
              See the Passport
            </P2LinkButton>
          </div>
        </section>
      </Page>
    );
  return <PaidPassport edit={edit} onEdit={onEdit} />;
}

function PaidPassport({
  edit,
  onEdit,
}: {
  edit: string | undefined;
  onEdit: (e: string | undefined) => void;
}) {
  const ent = useEntitledData(true);
  const { save, ready } = usePassport();
  const { profile } = useProfileV2();
  const [msg, setMsg] = useState("");
  const premium = ent.status === "ready" ? ent.data.premium : [];
  const earned = useMemo(() => earnedFor(save, premium), [save, premium]);
  if (!ready)
    return (
      <Page>
        <div className="p2-skel" aria-busy="true" />
      </Page>
    );

  const dog = profile.name?.trim() || "Your dog";
  const facts = [
    profile.lifeStage !== "unknown" ? profile.lifeStage.replace("_", " ") : null,
    profile.ability === "gentler"
      ? "prefers gentler activities"
      : profile.ability === "limited"
        ? "needs very limited movement"
        : null,
  ].filter((x): x is string => !!x);
  const titles = new Map(premium.map((p) => [p.id, p.title]));
  const doneIds = members(save.done);
  const current = doneIds.filter((i) => titles.has(i));
  const earlier = doneIds.length - current.length;
  const savedIds = [...new Set([...members(save.saved), ...members(save.favorites)])].filter(
    (i) => titles.has(i) && !has(save.done, i),
  );
  const stampList = visibleStamps([...STAMP_SLUGS] as string[], earned);

  if (edit === "profile")
    return (
      <Page>
        <h1>Our profile</h1>
        <p className="p2-lead">
          Tell us what's true today. Change anything, any time. Your answers shape what we suggest.
        </p>
        <ProfileEditorV2
          profile={profile}
          onCancel={() => onEdit(undefined)}
          onSave={(p) => {
            writeProfile(p);
            setMsg("Profile saved. Your recommendations are updated.");
            onEdit(undefined);
          }}
        />
      </Page>
    );

  return (
    <Page>
      <header className="p2-pp-head">
        <h1>{dog}'s Passport</h1>
        {facts.length > 0 && <p className="p2-meta">{facts.join(" · ")}</p>}
        <div className="p2-actions">
          <P2Button variant="secondary" onClick={() => onEdit("profile")}>
            Edit our profile
          </P2Button>
          <P2LinkButton to="/discover">Find an adventure</P2LinkButton>
        </div>
        <p className="p2-progress-line">
          {earned.count === 0
            ? "Your story starts with your first adventure together."
            : `${earned.count} ${earned.count === 1 ? "adventure" : "adventures"} enjoyed together`}
        </p>
      </header>

      <section className="p2-ad-sec" aria-labelledby="st-h">
        <h2 id="st-h">Stamps</h2>
        <ul className="p2-stamps">
          {stampList.map((s) => {
            const got = earned.stamps.includes(s);
            const label = (STAMP_LABELS as Record<string, string>)[s] ?? s;
            return (
              <li
                key={s}
                role="group"
                aria-label={`${label}, ${got ? "earned" : "not yet earned"}`}
                className={got ? "is-earned" : "is-locked"}
              >
                <StampArt id={s} state={got ? "earned" : "available"} size={84} />
                <span>{label}</span>
                <small>{got ? "Earned" : "Not yet earned"}</small>
              </li>
            );
          })}
        </ul>
        {HISTORICAL_ONLY_STAMPS.length > 0 && (
          <p className="p2-meta">Stamps you've already earned always stay yours.</p>
        )}
      </section>

      <section className="p2-ad-sec" aria-labelledby="ms-h">
        <h2 id="ms-h">Milestones</h2>
        <ol className="p2-ladder">
          {LADDER.map((l) => {
            const got = earned.milestones.includes(l.t);
            const bid = `milestone-${l.t}`;
            const disp = milestoneDisplay(l.t);
            return (
              <li key={l.t} className={got ? "is-earned" : "is-locked"}>
                {!disp?.textOnly && (BADGE_IDS as readonly string[]).includes(bid) && (
                  <BadgeArt
                    id={bid as BadgeId}
                    state={got ? "earned" : "available"}
                    size={72}
                    label={(BADGE_LABELS as Record<string, string>)[bid] ?? l.title}
                  />
                )}
                <span>
                  <b>{l.title}</b>
                  <small>
                    {l.t} {l.t === 1 ? "adventure" : "different adventures"} ·{" "}
                    {got ? "Earned" : "Not yet earned"}
                  </small>
                </span>
              </li>
            );
          })}
        </ol>
        {earned.next !== null && (
          <p className="p2-meta">
            Whenever you're ready, the next milestone is at {earned.next} different adventures.
            There's no hurry.
          </p>
        )}
      </section>

      <section className="p2-ad-sec" aria-labelledby="sv-h">
        <h2 id="sv-h">Saved for later</h2>
        {savedIds.length ? (
          <ul className="p2-plain">
            {savedIds.map((i) => (
              <li key={i}>
                <AppLink to={`/adventures/${i}`} className="p2-link">
                  {titles.get(i)}
                </AppLink>
              </li>
            ))}
          </ul>
        ) : (
          <p className="p2-meta">Nothing saved yet.</p>
        )}
      </section>

      <section className="p2-ad-sec" aria-labelledby="hi-h">
        <h2 id="hi-h">Our adventures</h2>
        {current.length ? (
          <ul className="p2-plain">
            {current.map((i) => {
              const r = repeatCountOf(i);
              return (
                <li key={i}>
                  <AppLink to={`/adventures/${i}`} className="p2-link">
                    {titles.get(i)}
                  </AppLink>
                  {r > 0 && <span className="p2-pill"> Done again{r > 1 ? ` ×${r}` : ""}</span>}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="p2-meta">Your first adventure will appear here.</p>
        )}
        {earlier > 0 && (
          <p className="p2-meta">
            {earlier} earlier {earlier === 1 ? "adventure" : "adventures"} from before the new
            library, kept safe and still counted.
          </p>
        )}
      </section>

      <SettingsV2 />
      <Status>{msg}</Status>
      {msg && <p className="p2-meta">{msg}</p>}
    </Page>
  );
}
