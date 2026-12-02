// /discover for the approved interface. Paid customers get Explore; everyone else gets the optional quiz and the personalized
// preview. The quiz needs no account and no email: answers go into the anonymous draft on this device (src/passport/v2/draft.ts,
// no entitlement in it) and, only when the visitor reaches the result, a stateless request to POST /api/discovery/match.
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavMode } from "@/components/shell/useNavMode";
import { P2Button, P2LinkButton } from "@/components/ui/v2/Button";
import { P2Notice } from "@/components/ui/v2/Notice";
import {
  answerAsk,
  answerTodayAsk,
  ASK_TARGET,
  type ProfileV2,
  type TodayV2,
} from "@/passport/v2/index";
import { emptyProfile, isEmptyProfile } from "@/passport/v2/profile";
import { postMatch, type AskItem, type MatchOutcome } from "@/passport/v2-ui/api";
import { clearDraft, readDraft, updateDraft } from "@/passport/v2-ui/draft-store";
import {
  QUIZ_STEPS,
  answersFromProfile,
  compile,
  emptyAnswers,
  skipScreen,
  type QuizAnswers,
  type QuizStep,
} from "@/passport/v2-ui/quiz-state";
import { track } from "@/passport/events";
import { ExploreV2 } from "./ExploreV2";
import { ClarifyScreen, QuizScreen } from "./QuizV2";
import { NoMatchV2, PreviewV2 } from "./PreviewV2";
import { Page } from "./shared";

type Phase =
  | { kind: "quiz" }
  | { kind: "loading" }
  | { kind: "ask"; ask: AskItem[] }
  | { kind: "result"; outcome: Exclude<MatchOutcome, { kind: "ask" }> };

export type DiscoverSearch = { step?: string | undefined; view?: string | undefined };

export function DiscoverV2({
  search,
  onSearch,
}: {
  search: DiscoverSearch;
  onSearch: (s: DiscoverSearch, replace?: boolean) => void;
}) {
  const { mode, retry } = useNavMode();
  if (mode === "paid")
    return <ExploreV2 view={search.view} onView={(view) => onSearch({ view }, true)} />;
  if (mode === "loading")
    return (
      <Page>
        <div className="p2-skel" aria-busy="true" aria-label="Opening your Passport" />
      </Page>
    );
  if (mode === "error")
    return (
      <Page>
        <section className="p2-nomatch" aria-labelledby="ae-h">
          <h1 id="ae-h">We're having trouble opening your Passport.</h1>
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
  return <PublicDiscover search={search} onSearch={onSearch} />;
}

function stepOf(s: string | undefined): QuizStep | "match" {
  if (s === "match") return "match";
  const n = Number(s);
  return (QUIZ_STEPS as readonly number[]).includes(n) ? (n as QuizStep) : 1;
}

function PublicDiscover({
  search,
  onSearch,
}: {
  search: DiscoverSearch;
  onSearch: (s: DiscoverSearch, replace?: boolean) => void;
}) {
  const step = stepOf(search.step);
  const [answers, setAnswers] = useState<QuizAnswers>(emptyAnswers);
  const [phase, setPhase] = useState<Phase>({ kind: "quiz" });
  const [hydrated, setHydrated] = useState(false);
  const excluded = useRef<string[]>([]);
  const shown = useRef(0);
  const rotation = useRef(0);
  const seq = useRef(0);

  // restore the visitor's own draft (device-local) after hydration, so server and first client render match
  useEffect(() => {
    const d = readDraft();
    if (d) setAnswers(answersFromProfile(d.profile, d.today ?? {}));
    setHydrated(true);
    track("intro_started", { where: "quiz-v2" });
  }, []);

  const persist = useCallback((a: QuizAnswers) => {
    const d = readDraft();
    const { profile, today } = compile(a, d?.profile ?? emptyProfile(), d?.today ?? {});
    return updateDraft({ profile, today });
  }, []);

  const evaluate = useCallback(async () => {
    const my = ++seq.current;
    setPhase({ kind: "loading" });
    const d = readDraft();
    const out = await postMatch({
      profile: d?.profile ?? emptyProfile(),
      ...(d?.today ? { today: d.today } : {}),
      exclude: excluded.current,
      clarifyScreensShown: shown.current,
      rotation: rotation.current,
    });
    if (my !== seq.current) return; // a newer request superseded this one
    if (out.kind === "ask") {
      shown.current += 1;
      setPhase({ kind: "ask", ask: out.ask });
      return;
    }
    if (out.kind === "match")
      updateDraft({ selection: { coreId: out.coreId, editionId: out.version.editionId } });
    setPhase({ kind: "result", outcome: out });
  }, []);

  // the result URL re-runs the request from the draft (a reload keeps the visitor's own answers, nothing is stored server-side)
  useEffect(() => {
    if (hydrated && step === "match" && phase.kind === "quiz") void evaluate();
    if (step !== "match" && phase.kind !== "quiz") {
      seq.current++;
      setPhase({ kind: "quiz" });
    }
  }, [hydrated, step, phase.kind, evaluate]);

  const draft = hydrated ? readDraft() : null;
  const name = draft?.profile.name || undefined;
  const personalized = !!draft && !isEmptyProfile(draft.profile);

  const change = (a: QuizAnswers) => {
    setAnswers(a);
    persist(a);
  };
  const next = (a: QuizAnswers = answers) => {
    persist(a);
    if (step === 5) {
      excluded.current = [];
      shown.current = 0;
      track("intro_completed", { where: "quiz-v2" });
      onSearch({ step: "match" });
    } else if (typeof step === "number") onSearch({ step: String(step + 1) });
  };

  if (step === "match") {
    return (
      <Page className="p2-flow">
        {phase.kind === "ask" ? (
          <ClarifyScreen
            ask={phase.ask}
            onBack={() => onSearch({ step: "1" })}
            onAnswer={(picked) => {
              const d = readDraft();
              let p: ProfileV2 = d?.profile ?? emptyProfile();
              let t: TodayV2 = d?.today ?? {};
              const now = Date.now();
              for (const a of phase.ask) {
                const v = picked[a.key] ?? "not_sure";
                if (ASK_TARGET(a.key) === "today") t = answerTodayAsk(t, a.key, v);
                else p = answerAsk(p, a.key, v, now);
              }
              updateDraft({ profile: p, today: t });
              void evaluate();
            }}
          />
        ) : phase.kind === "result" && phase.outcome.kind === "match" ? (
          <PreviewV2
            match={phase.outcome}
            dogName={name}
            personalized={personalized}
            onFindAnother={() => {
              excluded.current = [
                ...excluded.current,
                (phase.outcome as { coreId: string }).coreId,
              ];
              rotation.current += 1;
              track("intro_replaced", { where: "preview-v2" });
              void evaluate();
            }}
            onEdit={() => onSearch({ step: "1" })}
          />
        ) : phase.kind === "result" && phase.outcome.kind === "no_match" ? (
          <NoMatchV2 reason={phase.outcome.reason} onEdit={() => onSearch({ step: "1" })} />
        ) : phase.kind === "result" ? (
          <section className="p2-nomatch" aria-labelledby="un-h">
            <h1 id="un-h">We can't prepare your preview right now.</h1>
            <P2Notice kind="caution">
              <p>
                This is usually temporary. Nothing you told us was lost, and no account was needed.
              </p>
            </P2Notice>
            <div className="p2-actions">
              <P2Button onClick={() => void evaluate()}>Try again</P2Button>
              <P2LinkButton to="/previews" variant="secondary">
                Browse adventures
              </P2LinkButton>
            </div>
          </section>
        ) : (
          <div
            className="p2-skel"
            aria-busy="true"
            aria-label="Finding your adventure"
            role="status"
          />
        )}
      </Page>
    );
  }

  return (
    <Page className="p2-flow">
      <QuizScreen
        step={step}
        answers={answers}
        onChange={change}
        onBack={() => onSearch({ step: String(Math.max(1, step - 1)) })}
        onNext={() => next()}
        onSkip={() => {
          const a = skipScreen(answers, step);
          setAnswers(a);
          next(a);
        }}
      />
      {hydrated && readDraft() && (
        <p className="p2-meta p2-quiz-clear">
          Your answers stay on this device.{" "}
          <button
            type="button"
            className="p2-quiet"
            onClick={() => {
              clearDraft();
              setAnswers(emptyAnswers());
              onSearch({ step: "1" }, true);
            }}
          >
            Clear my answers
          </button>
        </p>
      )}
    </Page>
  );
}
