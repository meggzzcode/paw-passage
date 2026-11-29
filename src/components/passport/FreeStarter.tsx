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
import { BRAND } from "@/config/brand";
import { AppLink } from "@/components/shell/AppLink";
import { Container } from "@/components/shell/Container";
import { getSave, revealStarter, setProfile, setStarter } from "@/passport/local-store";
import { has } from "@/passport/progress";
import {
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
import {
  FIND_ANOTHER_LABEL,
  MYSTERY_NOTE,
  NO_MATCH_ACCEPT,
  QUIZ_HEAD,
  QUIZ_LEDE,
  QUIZ_NOTE,
} from "./purchase-copy";
import { needChips, glanceOf, suitabilityNotes, SUPPLY_LABELS } from "./labels";

export const FREE_PROMISE = "Tell us about your dog and we'll pick one adventure for them, free.";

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
        Not sure? We'll find a different pick, or you can change your answers.
      </p>
    </div>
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
        {BRAND.mysteryHeadline}
      </h1>
      <article className="pa-card pa-mystery qr-gift" aria-label="Recommended adventure">
        <div className="qr-gift-art" aria-hidden="true">
          <img src={journeyPhoto(a)} alt="" width={640} height={200} decoding="async" />
          <GiftBadge />
        </div>
        <h2 className="pa-kicker">
          {who ? `Your free first adventure for ${who}` : "Your free first adventure"}
        </h2>
        <p className="qr-gift-line">
          {who
            ? `Picked for ${who}. Here is what to expect.`
            : "Picked for you and your dog. Here is what to expect."}
        </p>
        {a.teaser && <p className="pa-clue">“{a.teaser}”</p>}
        <Chips a={a} />
        {widenedNote && (
          <p className="ed-note" data-testid="widened-note">
            {widenedNote}
          </p>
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
        {why && !widenedNote && (
          <p className="pd-why">
            <strong>Why this one:</strong> {why}.
          </p>
        )}
        {hasManyDogs(dogName) && <p className="pa-fine">{MULTI_DOG_NOTE}</p>}
        {needsConfirm ? (
          <ConfirmBeforeReveal a={a} onAnother={another ? onAnother : onChange} another={another} />
        ) : (
          <RevealSurface adventureId={a.id} onReveal={onAccept} />
        )}
        <p className="pa-fine" data-testid="mystery-note">
          {MYSTERY_NOTE}
        </p>
        <div className="qr-gift-actions">
          {another && (
            <button type="button" className="ed-btn ed-btn-quiet" onClick={onAnother}>
              {FIND_ANOTHER_LABEL}
            </button>
          )}
          <button type="button" className="ed-btn ed-btn-quiet" onClick={onChange}>
            Edit preferences
          </button>
        </div>
      </article>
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
  a.minutesMin === a.minutesMax
    ? `${a.minutesMax} minutes`
    : `${a.minutesMin}-${a.minutesMax} minutes`;
const costOf = (a: Adventure): string =>
  a.costMax === 0 ? "free" : a.costMin === a.costMax ? `$${a.costMax}` : `up to $${a.costMax}`;
const placeOf = (a: Adventure): string =>
  a.setting === "indoor" ? "indoors" : a.setting === "outdoor" ? "outdoors" : "indoors or out";
/** "25-45 minutes, free, indoors": what an alternative actually is, in plain words. */
const describe = (a: Adventure): string => `${minutesOf(a)}, ${costOf(a)}, ${placeOf(a)}`;

/** "No adventure fits both of these today: an outing nearby and 15 minutes." from the answers still in play. */
function gapSentence(o: OwnerPrefs, keys: readonly RelaxKey[]): string {
  const wanted = keys.map((k) => WANTED[k](o)).filter((x): x is string => !!x);
  if (!wanted.length) return "No adventure fits all of your choices today.";
  const lead =
    wanted.length === 1
      ? "No adventure fits that today"
      : wanted.length === 2
        ? "No adventure fits both of these today"
        : "No adventure fits all of these today";
  return `${lead}: ${joinWords(wanted)}.`;
}

/** What would change if the visitor says yes, in plain words. */
function changeWords(k: RelaxKey, o: OwnerPrefs): string {
  switch (k) {
    case "time":
      return "a longer adventure";
    case "spend":
      return "one that costs a little";
    case "where":
      return o.where === "home"
        ? "an adventure beyond home"
        : "an indoor adventure instead of an outing";
    case "kids":
      return "one without the children joining";
  }
}

/** The one offer: what changes, then what the alternative really is (duration, cost, setting). */
const offerSentence = (a: Adventure, change?: string): string =>
  `${change ? `We can offer ${change}` : "We found one"}: ${minutesOf(a).replace("-", "\u2013")}, ${costOf(a) === "free" ? "no spending" : costOf(a)}, ${placeOf(a)}. Would that work for you?`;

/** Plain-words label shown with a pick that is not exactly what the visitor asked for. */
const changedNote = (a: Adventure): string => `Our pick: ${describe(a)} (closest match).`;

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
        <div className="pa-page" aria-busy="true">
          {/* Crawlable first paint: replaced as soon as the page knows who is visiting. */}
          <h1 className="ed-h1">{QUIZ_HEAD}</h1>
          <p className="ed-lede">{QUIZ_LEDE}</p>
          <p className="ed-meta">
            {QUIZ_NOTE} Or browse the <a href="/collections">collections</a> and{" "}
            <a href="/journal">Journal</a>.
          </p>
        </div>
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
        <div className="ed-stack">
          <button type="button" className="ed-btn ed-btn-quiet" onClick={editPrefs}>
            Edit preferences
          </button>
          <p className="ed-meta">
            Your adventure stays the same; this only updates what we remember.
          </p>
        </div>
      </>
    );
  } else if (inQuiz) {
    const editing = quizMode === "edit";
    body = (
      <>
        <h1 className="ed-h1">{editing ? "Your preferences" : QUIZ_HEAD}</h1>
        {!editing && (
          <>
            <p className="ed-lede">{QUIZ_LEDE}</p>
            <p className="ed-meta qr-free-note">{QUIZ_NOTE}</p>
          </>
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
              revealed
                ? "Save preferences"
                : adventure
                  ? "Update my pick"
                  : "Find your first adventure"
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
    const widenedNote = relaxed.length ? changedNote(adventure) : null;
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
          {none.kind === "hard" ? "Nothing fits those answers yet" : "Nothing fits quite yet"}
        </h1>
        <div className="ed-stack" role="status">
          {none.kind === "single" &&
            keys.slice(0, 1).map((k) => {
              const alt = selectStarter(library, save, new Set(), { relax: [...relaxed, k] });
              return (
                <div key={k} className="ed-ask">
                  <p>
                    {gapSentence(o, pending)}{" "}
                    {alt.ok
                      ? offerSentence(alt.adventure, changeWords(k, o))
                      : "Would you be happy to be flexible on this one?"}
                  </p>
                  <button
                    type="button"
                    className="ed-btn ed-btn-primary"
                    onClick={() => again([...relaxed, k])}
                  >
                    {NO_MATCH_ACCEPT}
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
                    {gapSentence(o, pending)}{" "}
                    {alt.ok
                      ? offerSentence(alt.adventure)
                      : "Would you be happy to be flexible on a few of them?"}
                  </p>
                  <button
                    type="button"
                    className="ed-btn ed-btn-primary"
                    onClick={() => again([...relaxed, ...keys])}
                  >
                    {NO_MATCH_ACCEPT}
                  </button>
                </div>
              );
            })()}
          {none.kind === "hard" && (
            <p>
              We keep to the answers that matter for your dog's safety and comfort. If one was a
              slip, you can change your answers.
            </p>
          )}
          <button
            type="button"
            className={none.kind === "hard" ? "ed-btn ed-btn-primary" : "ed-btn ed-btn-secondary"}
            onClick={editPrefs}
          >
            Change my choices
          </button>
        </div>
        {none.kind === "hard" && (
          <p className="pa-fine">
            You can also{" "}
            <AppLink to="/collections" className="pa-linkbtn">
              browse collections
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
      <div className="pa-page pd-page ed-scope fs-page">{body}</div>
    </Container>
  );
}
