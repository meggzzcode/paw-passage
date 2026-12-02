// The five-screen quiz (Prompt 09 section 12, design specification 6.2 and 9). One question group per screen, optional everything,
// "Skip for now" (leaves the screen unknown), a visible "Browse adventures instead" link, final button "Find our adventure".
// Screens 1 to 4 describe the dog (durable); screen 5 is today only. The comfort question is ONE compact grid (five dimensions x
// comfortable / uncomfortable / not sure), never five full screens. At most two clarification questions are asked per screen
// (the engine decides which; ClarifyScreen renders what it returns). No sign-up, no email, no required answer.
import { useEffect, useRef } from "react";
import { P2Button } from "@/components/ui/v2/Button";
import { P2LinkButton } from "@/components/ui/v2/Button";
import { V2Icon } from "@/components/ui/v2/icons";
import { type QuizQuestion } from "@/passport/v2/quiz";
import type { AskItem } from "@/passport/v2-ui/api";
import {
  QUIZ_STEPS,
  SCREEN_HELP,
  SCREEN_TITLES,
  answeredOn,
  choose,
  comfortQuestions,
  questionsFor,
  type QuizAnswers,
  type QuizStep,
} from "@/passport/v2-ui/quiz-state";
import { COMFORT_DIM_LABEL } from "@/passport/v2-ui/wording";

function Tile({
  question,
  option,
  checked,
  onPick,
}: {
  question: QuizQuestion;
  option: QuizQuestion["options"][number];
  checked: boolean;
  onPick: () => void;
}) {
  const type = question.kind === "multi" ? "checkbox" : "radio";
  return (
    <label className={`p2-tile${checked ? " is-on" : ""}`}>
      <input
        type={type}
        name={question.id}
        checked={checked}
        // single choices can be unselected again by clicking the chosen option (unknown stays unknown)
        onChange={onPick}
        onClick={type === "radio" && checked ? onPick : undefined}
      />
      <span className="p2-tile-mark" aria-hidden="true">
        {checked && <V2Icon name="check" />}
      </span>
      <span>{option.label}</span>
    </label>
  );
}

function Question({
  q,
  answers,
  onChange,
  hint,
}: {
  q: QuizQuestion;
  answers: QuizAnswers;
  onChange: (a: QuizAnswers) => void;
  hint?: string;
}) {
  const sel = answers.selections[q.id] ?? [];
  return (
    <fieldset className="p2-fs">
      <legend>{q.title}</legend>
      {hint && <p className="p2-help">{hint}</p>}
      <div className="p2-tiles">
        {q.options.map((o) => (
          <Tile
            key={o.id}
            question={q}
            option={o}
            checked={sel.includes(o.id)}
            onPick={() => onChange(choose(answers, q.id, o.id))}
          />
        ))}
      </div>
    </fieldset>
  );
}

/** Five dimensions x three states in one compact grid. Unselected = unknown; "Not sure" clears an earlier answer. */
function ComfortGrid({
  answers,
  onChange,
}: {
  answers: QuizAnswers;
  onChange: (a: QuizAnswers) => void;
}) {
  return (
    <fieldset className="p2-fs p2-comfort">
      <legend>How comfortable is your dog in each of these?</legend>
      <p className="p2-help">
        Leave a row blank if you have not seen. Blank means we do not know, never that it is fine.
      </p>
      <div className="p2-cgrid" role="group" aria-label="Comfort by place and company">
        {comfortQuestions().map((q) => {
          const dim = q.id.slice("comfort.".length);
          const sel = answers.selections[q.id]?.[0];
          return (
            <fieldset key={q.id} className="p2-crow">
              <legend>{COMFORT_DIM_LABEL[dim] ?? q.title}</legend>
              <div className="p2-seg">
                {q.options.map((o) => (
                  <label key={o.id} className={sel === o.id ? "is-on" : ""}>
                    <input
                      type="radio"
                      name={q.id}
                      checked={sel === o.id}
                      onChange={() => onChange(choose(answers, q.id, o.id))}
                      onClick={
                        sel === o.id ? () => onChange(choose(answers, q.id, o.id)) : undefined
                      }
                    />
                    <span>{o.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          );
        })}
      </div>
    </fieldset>
  );
}

export function QuizProgress({ step }: { step: QuizStep }) {
  return (
    <>
      <div className="p2-progress" role="img" aria-label={`Step ${step} of 5`}>
        {QUIZ_STEPS.map((n) => (
          <i key={n} className={n <= step ? "on" : ""} />
        ))}
      </div>
      <p className="p2-meta" aria-hidden="true">
        Step {step} of 5
      </p>
    </>
  );
}

export function QuizScreen({
  step,
  answers,
  onChange,
  onBack,
  onNext,
  onSkip,
  busy,
}: {
  step: QuizStep;
  answers: QuizAnswers;
  onChange: (a: QuizAnswers) => void;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
  busy?: boolean;
}) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    h.current?.focus({ preventScroll: true });
  }, [step]);
  const last = step === 5;
  const answered = answeredOn(answers, step);
  return (
    <section className="p2-quiz" aria-labelledby="quiz-h">
      <p className="p2-eyebrow">Let's find your next adventure.</p>
      <QuizProgress step={step} />
      <h1 id="quiz-h" ref={h} tabIndex={-1}>
        {SCREEN_TITLES[step]}
      </h1>
      <p className="p2-lead">{SCREEN_HELP[step]}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onNext();
        }}
      >
        {step === 1 && (
          <div className="p2-field">
            <label className="p2-label" htmlFor="quiz-name">
              Your dog's name (optional)
            </label>
            <input
              id="quiz-name"
              className="p2-input"
              type="text"
              maxLength={60}
              autoComplete="off"
              value={answers.name}
              onChange={(e) => onChange({ ...answers, name: e.target.value })}
              aria-describedby="quiz-name-help"
            />
            <p id="quiz-name-help" className="p2-help">
              Only used to make the next screens feel like yours. It is kept in this browser until
              you buy.
            </p>
          </div>
        )}
        {questionsFor(step).map((q) => (
          <Question key={q.id} q={q} answers={answers} onChange={onChange} />
        ))}
        {step === 4 && <ComfortGrid answers={answers} onChange={onChange} />}
        <div className="p2-quiz-actions">
          {step > 1 && (
            <P2Button variant="secondary" onClick={onBack}>
              Back
            </P2Button>
          )}
          <P2Button type="submit" large loading={!!busy}>
            {last ? "Find our adventure" : answered ? "Continue" : "Continue"}
          </P2Button>
          <button type="button" className="p2-quiet" onClick={onSkip}>
            {last ? "Skip for now and find an adventure" : "Skip for now"}
          </button>
        </div>
      </form>
      <p className="p2-quiz-browse">
        <P2LinkButton to="/previews" variant="secondary">
          Browse adventures instead
        </P2LinkButton>
      </p>
    </section>
  );
}

/** One clarification screen: at most two questions, each with "Not sure". Engine wording is shown as given. */
export function ClarifyScreen({
  ask,
  onAnswer,
  onBack,
  busy,
}: {
  ask: AskItem[];
  onAnswer: (answers: Record<string, string>) => void;
  onBack: () => void;
  busy?: boolean;
}) {
  const h = useRef<HTMLHeadingElement>(null);
  const picked = useRef<Record<string, string>>({});
  useEffect(() => {
    h.current?.focus({ preventScroll: true });
  }, [ask]);
  return (
    <section className="p2-quiz" aria-labelledby="clar-h">
      <p className="p2-eyebrow">One quick question</p>
      <h1 id="clar-h" ref={h} tabIndex={-1}>
        {ask.length > 1 ? "Two things to check" : "One thing to check"}
      </h1>
      <p className="p2-lead">We only ask what we need to match you with something suitable.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onAnswer({ ...picked.current });
        }}
      >
        {ask.slice(0, 2).map((a) => (
          <fieldset key={a.key} className="p2-fs">
            <legend>{a.question}</legend>
            <div className="p2-tiles">
              {a.options.map((o) => (
                <label key={o.value} className="p2-tile">
                  <input
                    type="radio"
                    name={`ask-${a.key}`}
                    value={o.value}
                    onChange={() => {
                      picked.current[a.key] = o.value;
                    }}
                  />
                  <span className="p2-tile-mark" aria-hidden="true" />
                  <span>{o.label}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <div className="p2-quiz-actions">
          <P2Button variant="secondary" onClick={onBack}>
            Edit our answers
          </P2Button>
          <P2Button type="submit" large loading={!!busy}>
            Find our adventure
          </P2Button>
        </div>
      </form>
    </section>
  );
}
