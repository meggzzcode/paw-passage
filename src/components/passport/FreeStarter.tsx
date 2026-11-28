// The free experience: a short four-screen quiz, then ONE introductory adventure picked for this dog.
// Flow: the homepage CTA lands straight on the first question -> a mystery card shown with practical info only (time,
// cost, setting, effort, requirements; NOT the steps) -> "Scratch or tap to reveal", or "Show me another" while another
// fit exists (never the same one twice, never the last match) -> reveal (locked in: no second intro reveal) -> complete
// whenever -> intro stamp -> one quiet invitation to the full Passport. A revealed visitor returns straight to it.
// This is a product choice, not a security gate (the free pool is public). Everything here runs on this device with no
// network call. Unanswered questions stay UNKNOWN, never "safe". No account, email or card; nothing forces completion.
import { RevealSurface } from "./RevealSurface";
import { IntroQuiz, focusInto } from "./IntroQuiz";
import { activityConfirm } from "@/passport/engine";
import { type CtxKey } from "@/passport/journal-context";
import {
  MULTI_DOG_NOTE,
  dogWho,
  hasManyDogs,
  type DogProfile,
  type OwnerPrefs,
} from "@/passport/profile";
import { presetFor, RELAX_KEYS, type RelaxKey } from "@/passport/quiz";
import { useEffect, useRef, useState } from "react";
import { AppLink } from "@/components/shell/AppLink";
import { Container } from "@/components/shell/Container";
import { getSave, revealStarter, setProfile, setStarter } from "@/passport/local-store";
import { has } from "@/passport/progress";
import {
  PREVIEWS_PATH,
  hasAnother,
  isRevealed,
  noMatchCause,
  savedStarter,
  selectStarter,
  type NoMatchCause,
} from "@/passport/starter";
import { usePassport } from "@/passport/usePassport";
import type { Adventure } from "@/passport/schema";
import { AdventureCard, Chips } from "./AdventureCard";
import { GiftBadge, journeyPhoto } from "./journey-art";
import "@/design/qr-journey.css";
import { useAdventureLibrary } from "./collections-shared";
import { flow } from "./flow-events";
import { needChips, glanceOf, suitabilityNotes, SUPPLY_LABELS } from "./labels";

export const FREE_PROMISE =
  "Tell us about your dog or dogs. Get one adventure picked for them, free.";

/** One concise safety question before this adventure's reveal, using the same "confirm" idea as held adventures. */
function ConfirmBeforeReveal({
  a,
  onAnother,
  another = true,
}: {
  a: Adventure;
  onAnother: () => void;
  another?: boolean;
}) {
  const { profile } = usePassport();
  const ask = activityConfirm(a, profile);
  if (!ask) return null;
  const nervous = ask.field === "noiseSensitive" ? "yes" : "nervous";
  const fine = ask.field === "noiseSensitive" ? "no" : "comfortable";
  const save = (v: string) => setProfile({ [ask.field]: v } as Partial<DogProfile>);
  return (
    <div className="pd-question" role="group" aria-label="Before you reveal">
      <p className="pd-qtext">{ask.question}</p>
      <div className="pa-chips">
        <button type="button" className="pa-chip" onClick={() => save(fine)}>
          Yes, that is fine
        </button>
        <button
          type="button"
          className="pa-chip"
          onClick={() => {
            save(nervous);
            onAnother();
          }}
        >
          {another ? "No, find another" : "No, edit my answers"}
        </button>
        <button type="button" className="pa-chip" onClick={onAnother}>
          {another ? "Not sure, find another" : "Not sure, edit my answers"}
        </button>
      </div>
      <p className="pa-fine">
        We never guess about your dog, so an unsure answer means a different pick or new answers.
      </p>
    </div>
  );
}

/** A quiet line, shown while the introductory adventure is still in progress: buying never has to wait. */
function SkipAheadLine() {
  return (
    <p className="pa-fine">
      You do not need to finish this first. You can{" "}
      <AppLink
        to="/unlock"
        className="pa-linkbtn"
        onClick={() => flow("purchase_cta_clicked", { where: "intro-inline" })}
      >
        get the full Passport
      </AppLink>{" "}
      or{" "}
      <AppLink to={PREVIEWS_PATH} className="pa-linkbtn">
        browse previews
      </AppLink>{" "}
      any time.
    </p>
  );
}

/** The recommendation: ONE mystery card with practical facts only. The title, steps and twist stay a surprise until you reveal. */
function Recommendation({
  a,
  dogName,
  why,
  widenedNote,
  another,
  onAccept,
  onAnother,
  onChange,
  headRef,
}: {
  a: Adventure;
  dogName: string | undefined;
  why: string | undefined;
  /** Plain words about optional answers the visitor chose to set aside, or null. */
  widenedNote: string | null;
  /** False when no other free adventure fits: "Show me another" is then not offered. */
  another: boolean;
  onAccept: () => void;
  onAnother: () => void;
  onChange: () => void;
  headRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const { profile } = usePassport();
  const needsConfirm = activityConfirm(a, profile) !== null;
  const notes = [
    ...suitabilityNotes(a),
    ...needChips(glanceOf(a)).filter((n) => !n.startsWith("Involves food")),
    ...a.requires.filter((r) => r !== "car").map((r) => `Needs: ${SUPPLY_LABELS[r]}`),
  ];
  const who = dogName ? dogName : null;
  return (
    <>
      <h1 className="ed-h1" tabIndex={-1} ref={headRef}>
        A little adventure awaits...
      </h1>
      <article className="pa-card pa-mystery qr-gift" aria-label="Recommended adventure">
        <div className="qr-gift-art" aria-hidden="true">
          <img src={journeyPhoto(a)} alt="" width={640} height={200} decoding="async" />
          <GiftBadge />
        </div>
        <p className="pa-kicker">
          {who ? `Your free first adventure for ${who}` : "Your free first adventure"}
        </p>
        <p className="qr-gift-line">
          {who
            ? `Picked just for ${who}. Here is what to expect.`
            : "Picked just for you and your dog. Here is what to expect."}
        </p>
        {a.teaser && <p className="pa-clue">“{a.teaser}”</p>}
        <Chips a={a} />
        {widenedNote && (
          <p className="ed-note" data-testid="widened-note">
            {widenedNote}
          </p>
        )}
        {needsConfirm ? (
          <ConfirmBeforeReveal a={a} onAnother={another ? onAnother : onChange} another={another} />
        ) : (
          <RevealSurface adventureId={a.id} onReveal={onAccept} />
        )}
        {notes.length > 0 && (
          <div className="qr-good" role="group" aria-label="Good to know before you reveal">
            <p className="qr-good-k">Good to know</p>
            <ul className="pa-meta">
              {[...new Set(notes)].map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        )}
        {why && (
          <p className="pd-why">
            <strong>Why this one:</strong> {why}.
          </p>
        )}
        <div className="pa-actions qr-gift-actions">
          {another ? (
            <button type="button" className="ed-btn ed-btn-quiet" onClick={onAnother}>
              Show me another
            </button>
          ) : (
            <p className="pa-fine" role="status">
              This is the adventure that suits you best today.
            </p>
          )}
        </div>
        {another && (
          <p className="pa-fine">
            Not quite right? Choose another before you reveal. The first adventure you reveal is
            your free one.
          </p>
        )}
        {hasManyDogs(dogName) && <p className="pa-fine">{MULTI_DOG_NOTE}</p>}
      </article>
      <button type="button" className="ed-btn ed-btn-quiet" onClick={onChange}>
        Edit preferences
      </button>
    </>
  );
}

const OFFERED_KEY = "pp.intro.offered";
/** Ids already offered this browser session, so "Show me another" never repeats one. */
function readOffered(): Set<string> {
  try {
    const raw = window.sessionStorage.getItem(OFFERED_KEY);
    const v: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}
function writeOffered(s: Set<string>) {
  try {
    window.sessionStorage.setItem(OFFERED_KEY, JSON.stringify([...s]));
  } catch {
    /* session storage blocked: the in-memory set still holds for this page view */
  }
}

/** What the visitor asked for, in plain words, for the sentence that explains a gap. */
const WANTED: Record<RelaxKey, (o: OwnerPrefs) => string | null> = {
  where: (o) =>
    o.where === "home" ? "staying home" : o.where === "nearby" ? "an outing nearby" : null,
  time: (o) => (o.time === "short" ? "15 minutes" : o.time === "medium" ? "30 minutes" : null),
  spend: (o) =>
    o.spend === "none" ? "no spending" : o.spend === "inexpensive" ? "spending under $10" : null,
  kids: (o) => (o.kids ? "the children joining" : null),
};
const joinWords = (xs: string[]): string =>
  xs.length < 3 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
const minutesOf = (a: Adventure): string =>
  a.minutesMin === a.minutesMax ? `${a.minutesMax} min` : `${a.minutesMin}-${a.minutesMax} min`;
const costOf = (a: Adventure): string =>
  a.costMax === 0 ? "free" : a.costMin === a.costMax ? `$${a.costMax}` : `up to $${a.costMax}`;

/** "Nothing fits both 15 minutes and no spending today." from the answers still in play. */
function gapSentence(o: OwnerPrefs, keys: readonly RelaxKey[]): string {
  const wanted = keys.map((k) => WANTED[k](o)).filter((x): x is string => !!x);
  if (!wanted.length) return "Nothing fits your choices today.";
  return wanted.length === 1
    ? `Nothing fits ${wanted[0]} today.`
    : `Nothing fits ${wanted.length === 2 ? "both" : "all of"} ${joinWords(wanted)} today.`;
}

/** The question and button for setting one optional answer aside, with the real difference shown. Never a safety rule. */
function offerFor(
  k: RelaxKey,
  o: OwnerPrefs,
  alt: Adventure | undefined,
  all: readonly RelaxKey[],
): { ask: string; button: string } {
  const gap = gapSentence(o, all);
  const how = alt ? ` (${minutesOf(alt)}, ${costOf(alt)})` : "";
  switch (k) {
    case "time":
      return {
        ask: `${gap} Would a longer adventure${how} instead of ${o.time === "medium" ? "30" : "15"} minutes work?`,
        button: "Yes, a longer one is fine",
      };
    case "spend":
      return {
        ask: `${gap} Would an adventure that costs something${how} work instead of ${o.spend === "none" ? "free" : "under $10"}?`,
        button: "Yes, a small spend is okay",
      };
    case "where":
      return {
        ask:
          o.where === "home"
            ? `${gap} Would an adventure beyond home${how} work too?`
            : `${gap} Would an indoor adventure${how} work instead of an outing?`,
        button: o.where === "home" ? "Yes, beyond home is fine" : "Yes, try something indoors",
      };
    case "kids":
      return {
        ask: `${gap} Would an adventure that does not plan around the children${how} work for this one?`,
        button: "Do this one without the children joining",
      };
  }
}

/** How a pick differs from what the visitor asked for, as plain phrases ("25-45 min, longer than 15 minutes"). */
function differences(o: OwnerPrefs, keys: readonly RelaxKey[], a: Adventure): string[] {
  return keys.map((k) => {
    switch (k) {
      case "time": {
        const n = o.time === "medium" ? 30 : 15;
        return a.minutesMax > n ? `${minutesOf(a)}, longer than ${n} minutes` : minutesOf(a);
      }
      case "spend":
        return a.costMax === 0 ? "free" : `${costOf(a)}`;
      case "where":
        return o.where === "home" ? "not only at home" : "not an outing";
      case "kids":
        return "not planned around the children";
    }
  });
}

/** Plain-words reminder shown with the recommendation, naming how it differs from what the visitor asked for. */
const changedNote = (o: OwnerPrefs, keys: readonly RelaxKey[], a: Adventure): string =>
  `As you agreed, this one is ${joinWords(differences(o, keys, a))}.`;

export function FreeStarter({ ctx }: { ctx?: CtxKey | undefined } = {}) {
  const { ready, save } = usePassport();
  const { all: library, status } = useAdventureLibrary();
  const [stage, setStage] = useState<"welcome" | "survey">("welcome");
  const [none, setNone] = useState<NoMatchCause | null>(null);
  const [quizMode, setQuizMode] = useState<"first" | "edit">("first");
  const [relaxed, setRelaxed] = useState<RelaxKey[]>([]);
  const offered = useRef<Set<string> | null>(null);
  const wasDone = useRef<boolean | null>(null);
  const head = useRef<HTMLHeadingElement>(null);
  const lastView = useRef<string | null>(null);
  const startedSent = useRef(false);
  // True only for the reveal that happened in this page view: a refresh never steals focus or scrolls.
  const [justRevealed, setJustRevealed] = useState(false);

  const adventure = ready ? savedStarter(library, save) : undefined;
  const done = adventure ? has(save.done, adventure.id) : false;
  const revealed = ready && isRevealed(save) && !!adventure;

  useEffect(() => {
    if (!ready) return;
    if (wasDone.current === false && done) flow("intro_completed");
    wasDone.current = done;
  }, [ready, done]);

  // Browser Back from the recommendation steps back into the quiz (the quiz marks its history entries).
  useEffect(() => {
    const pop = () => {
      const st = window.history.state as { ppQuiz?: unknown } | null;
      if (typeof st?.ppQuiz === "number" && !isRevealed(getSave())) {
        setQuizMode("first");
        setStage("survey");
      }
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);

  const inQuiz = stage === "survey" || (!revealed && !adventure && !none);
  const view = revealed
    ? `revealed:${adventure?.id}`
    : inQuiz
      ? "quiz"
      : adventure
        ? `rec:${adventure.id}`
        : "none";
  // A new view (recommendation, reveal, no-match) takes focus on its heading. The quiz moves focus itself, per question.
  useEffect(() => {
    if (!ready) return;
    const prev = lastView.current;
    lastView.current = view;
    if (prev !== null && prev !== view && view !== "quiz" && !view.startsWith("revealed"))
      focusInto(head.current);
  }, [ready, view]);

  // Leaving the preferences quiz (save or cancel) puts focus back on the page heading rather than dropping it.
  const prevStage = useRef(stage);
  useEffect(() => {
    if (prevStage.current === "survey" && stage === "welcome" && view !== "quiz")
      focusInto(head.current);
    prevStage.current = stage;
  }, [stage, view]);

  if (!ready || status === "checking")
    return (
      <Container>
        <div className="pa-page" aria-busy="true" />
      </Container>
    );

  const seen = (): Set<string> => (offered.current ??= readOffered());
  const dogName = save.profile.data.name;

  function pickNext(replace: boolean, relax: RelaxKey[]) {
    setRelaxed(relax);
    const s = seen();
    const cur = getSave().starter?.id;
    if (cur) s.add(cur);
    const pick = selectStarter(library, getSave(), s, { relax });
    if (pick.ok) {
      s.add(pick.adventure.id);
      writeOffered(s);
      setStarter(pick.adventure.id);
      setNone(null);
      setStage("welcome");
      flow(replace ? "intro_replaced" : "intro_recommended");
      return;
    }
    // "Show me another" is only offered when one exists. If that ever fails, the current pick simply stays.
    if (replace) return;
    setStarter(null);
    setNone(noMatchCause(library, getSave(), relax));
    setStage("welcome");
  }

  // intro_started: once per page view, on the first quiz answer or start action. No answers or names are sent.
  function markStarted() {
    if (startedSent.current) return;
    startedSent.current = true;
    flow("intro_started");
  }

  function submit() {
    markStarted();
    flow("intro_personalized");
    seen().clear();
    writeOffered(seen());
    setStarter(null); // a fresh set of answers starts a fresh list
    pickNext(false, []);
  }

  function accept() {
    if (isRevealed(getSave())) return; // a second tap, double-click or stray event never reveals twice
    revealStarter();
    setJustRevealed(true);
    // Silent history marker (same URL, no new entry): Back never re-offers a reveal or rolls another adventure.
    try {
      window.history.replaceState(
        { ...((window.history.state as object | null) ?? {}), ppRevealed: true },
        "",
      );
    } catch {
      /* history unavailable: nothing to restore */
    }
    flow("intro_revealed");
  }

  const editPrefs = () => {
    setQuizMode("edit");
    setStage("survey");
  };

  let body;
  if (adventure && revealed && stage !== "survey") {
    body = (
      <>
        <h1 className="ed-h1" tabIndex={-1} ref={head}>
          Your first adventure
        </h1>
        <p className="ed-lede">
          Picked for {dogWho(dogName)}. It stays here, free, so you can come back to it any time.
        </p>
        <AdventureCard
          a={adventure}
          dogName={dogName}
          focusOnMount={justRevealed}
          entering={justRevealed}
        />
        {!done && <SkipAheadLine />}
        <p className="pa-fine">
          <button type="button" className="pa-linkbtn" onClick={editPrefs}>
            Edit preferences
          </button>{" "}
          Your adventure stays the same; this only updates what we remember.
        </p>
      </>
    );
  } else if (inQuiz) {
    const editing = quizMode === "edit";
    body = (
      <>
        <h1 className="ed-h1">{editing ? "Your preferences" : "Your first adventure is free"}</h1>
        {!editing && (
          <p className="ed-lede">
            A few quick taps and we will pick one for you. No account needed.
          </p>
        )}
        <div
          style={{ display: "contents" }}
          onClickCapture={quizMode === "first" && !revealed ? markStarted : undefined}
          onChangeCapture={quizMode === "first" && !revealed ? markStarted : undefined}
        >
          <IntroQuiz
            save={save}
            mode={quizMode}
            preset={quizMode === "first" ? presetFor(ctx, save) : undefined}
            onDone={() => (adventure && revealed ? setStage("welcome") : submit())}
            onCancel={editing ? () => setStage("welcome") : undefined}
            submitLabel={
              revealed ? "Save preferences" : adventure ? "Update my pick" : "Find our adventure"
            }
          />
        </div>
      </>
    );
  } else if (adventure) {
    const why = (() => {
      const pick = selectStarter(library, save, new Set(), { relax: relaxed });
      return pick.ok && pick.adventure.id === adventure.id ? pick.why[0] : undefined;
    })();
    const widenedNote = relaxed.length ? changedNote(save.owner.data, relaxed, adventure) : null;
    body = (
      <Recommendation
        a={adventure}
        dogName={dogName}
        why={why}
        widenedNote={widenedNote}
        another={hasAnother(library, save, seen(), relaxed)}
        onAccept={accept}
        onAnother={() => pickNext(true, relaxed)}
        onChange={editPrefs}
        headRef={head}
      />
    );
  } else if (none) {
    const o = save.owner.data;
    const again = (keys: RelaxKey[]) => {
      seen().clear();
      writeOffered(seen());
      pickNext(false, keys);
    };
    const keys = none.kind === "hard" ? [] : none.keys;
    // Everything the visitor answered that still applies (what the sentence says cannot all be met).
    const pending = RELAX_KEYS.filter((k) => !relaxed.includes(k) && WANTED[k](o));
    body = (
      <>
        <h1 className="ed-h1" tabIndex={-1} ref={head}>
          {none.kind === "hard"
            ? "We haven't found a free adventure for you just yet"
            : "We haven't found the right adventure yet"}
        </h1>
        <div className="ed-stack" role="status">
          {none.kind === "single" &&
            keys.slice(0, 2).map((k, i) => {
              const alt = selectStarter(library, save, new Set(), { relax: [...relaxed, k] });
              const offer = offerFor(k, o, alt.ok ? alt.adventure : undefined, pending);
              return (
                <div key={k} className="ed-ask">
                  <p>
                    {i === 0 ? offer.ask : offer.ask.replace(`${gapSentence(o, pending)} `, "")}
                  </p>
                  <button
                    type="button"
                    className={i === 0 ? "ed-btn ed-btn-primary" : "ed-btn ed-btn-secondary"}
                    onClick={() => again([...relaxed, k])}
                  >
                    {offer.button}
                  </button>
                </div>
              );
            })}
          {none.kind === "several" &&
            (() => {
              const alt = selectStarter(library, save, new Set(), { relax: [...relaxed, ...keys] });
              return (
                <div className="ed-ask">
                  <p>
                    {gapSentence(o, pending)}
                    {alt.ok
                      ? ` The closest we have is one that is ${joinWords(differences(o, keys, alt.adventure))}. Would that work?`
                      : " Would you be happy to be flexible on a few of them?"}
                  </p>
                  <button
                    type="button"
                    className="ed-btn ed-btn-primary"
                    onClick={() => again([...relaxed, ...keys])}
                  >
                    {keys.includes("kids")
                      ? "Yes, even without the children joining"
                      : "Yes, show me that one"}
                  </button>
                </div>
              );
            })()}
          {none.kind === "hard" && (
            <p>
              We stay careful with the answers that keep your dog safe and comfortable, and we never
              loosen them. If you picked something by mistake, you can change your answers.
            </p>
          )}
          <button
            type="button"
            className={none.kind === "hard" ? "ed-btn ed-btn-primary" : "ed-btn ed-btn-quiet"}
            onClick={editPrefs}
          >
            Change my choices
          </button>
        </div>
        {none.kind === "hard" && (
          <p className="pa-fine">
            You can also{" "}
            <AppLink to={PREVIEWS_PATH} className="pa-linkbtn">
              browse previews
            </AppLink>{" "}
            or{" "}
            <AppLink
              to="/unlock"
              className="pa-linkbtn"
              onClick={() => flow("purchase_cta_clicked", { where: "intro-none" })}
            >
              see the full Passport
            </AppLink>
            .
          </p>
        )}
      </>
    );
  }

  return (
    <Container>
      <div className="pa-page pd-page ed-scope">{body}</div>
    </Container>
  );
}
