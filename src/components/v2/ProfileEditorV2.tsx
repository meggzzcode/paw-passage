// Editable profile (design specification 6.12, Prompt 09 section 12): five sections (About us, What we enjoy, What motivates us,
// Comfort and abilities, Our everyday life), "Save our profile". Known and unknown are both editable: an answer you un-pick
// becomes "not sure" (clearing the old certainty and its mapped clarification), "None that I'm aware of" never implies comfort,
// and a preference never establishes equipment or dietary suitability. Today's filters are never part of the profile.
import { useMemo, useState } from "react";
import { P2Button } from "@/components/ui/v2/Button";
import { applyQuiz, QUIZ_QUESTIONS } from "@/passport/v2/quiz";
import { EQUIP_LABEL } from "@/passport/v2/rank";
import { EQUIPMENT_KEYS, MOVEMENT_KEYS, type ProfileV2 } from "@/passport/v2/profile";
import {
  answersFromProfile,
  choose,
  comfortQuestions,
  questionsFor,
  type QuizAnswers,
} from "@/passport/v2-ui/quiz-state";
import { COMFORT_DIM_LABEL } from "@/passport/v2-ui/wording";

const UNKNOWN_OPTION: Record<string, string> = {
  lifeStage: "lifeStage.not_sure",
  recent: "recent.not_sure",
  ability: "ability.not_sure",
  enjoy: "enjoy.unsure",
  motivators: "motivators.unsure",
  concerns: "concerns.not_sure",
};
const MOVE_LABEL: Record<string, string> = {
  standing: "Standing for a while",
  floor: "Sitting or kneeling on the floor",
  brief_walking: "Short walks",
  sustained_walking: "Longer walks",
  stairs: "Using stairs",
};

/** Replace semantics for editing: a question that was answered and is now blank becomes "not sure". */
export function editedSelections(
  before: QuizAnswers,
  after: QuizAnswers,
): QuizAnswers["selections"] {
  const out = { ...after.selections };
  for (const qid of Object.keys(before.selections)) {
    if (out[qid]?.length) continue;
    const unknown = qid.startsWith("comfort.") ? `${qid}.not_sure` : UNKNOWN_OPTION[qid];
    if (unknown) out[qid] = [unknown];
  }
  return out;
}

export function applyProfileEdit(
  profile: ProfileV2,
  before: QuizAnswers,
  after: QuizAnswers,
  now: number,
): ProfileV2 {
  return applyQuiz(profile, {}, editedSelections(before, after), now, after.name).profile;
}

function Tri({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  const id = `tri-${label.replace(/\W+/g, "-")}`;
  return (
    <div className="p2-field p2-tri">
      <label className="p2-label" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="p2-input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
}
const YNU: [string, string][] = [
  ["unknown", "Not sure"],
  ["yes", "Yes"],
  ["no", "No"],
];

export function ProfileEditorV2({
  profile,
  onSave,
  onCancel,
}: {
  profile: ProfileV2;
  onSave: (p: ProfileV2) => void;
  onCancel: () => void;
}) {
  const before = useMemo(() => answersFromProfile(profile), [profile]);
  const [a, setA] = useState<QuizAnswers>(before);
  const [owner, setOwner] = useState(profile.owner);
  const qs = (screen: number, ids?: string[]) =>
    QUIZ_QUESTIONS.filter((q) => q.screen === screen && !q.group && (!ids || ids.includes(q.id)));

  const section = (title: string, hint: string, ids: string[], screen: number) => (
    <section className="p2-panel p2-edit-sec" aria-labelledby={`pe-${screen}-${ids[0]}`}>
      <h2 id={`pe-${screen}-${ids[0]}`}>{title}</h2>
      <p className="p2-help">{hint}</p>
      {qs(screen, ids).map((q) => (
        <fieldset key={q.id} className="p2-fs">
          <legend>{q.title}</legend>
          <div className="p2-tiles">
            {q.options.map((o) => {
              const on = a.selections[q.id]?.includes(o.id) ?? false;
              return (
                <label key={o.id} className={`p2-tile${on ? " is-on" : ""}`}>
                  <input
                    type={q.kind === "multi" ? "checkbox" : "radio"}
                    name={`pe-${q.id}`}
                    checked={on}
                    onChange={() => setA(choose(a, q.id, o.id))}
                    onClick={
                      q.kind === "single" && on ? () => setA(choose(a, q.id, o.id)) : undefined
                    }
                  />
                  <span className="p2-tile-mark" aria-hidden="true" />
                  <span>{o.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
    </section>
  );

  return (
    <form
      className="p2-profile-edit"
      onSubmit={(e) => {
        e.preventDefault();
        const now = Date.now();
        let p = applyProfileEdit(profile, before, a, now);
        p = { ...p, owner: { ...owner } };
        for (const k of MOVEMENT_KEYS)
          if (owner.movement[k] !== profile.owner.movement[k]) p.updated[`owner_${k}`] = now;
        onSave(p);
      }}
    >
      <section className="p2-panel p2-edit-sec" aria-labelledby="pe-about">
        <h2 id="pe-about">About us</h2>
        <div className="p2-field">
          <label className="p2-label" htmlFor="pe-name">
            Your dog's name
          </label>
          <input
            id="pe-name"
            className="p2-input"
            maxLength={60}
            value={a.name}
            onChange={(e) => setA({ ...a, name: e.target.value })}
          />
        </div>
        {qs(1).map((q) => (
          <fieldset key={q.id} className="p2-fs">
            <legend>{q.title}</legend>
            <div className="p2-tiles">
              {q.options.map((o) => {
                const on = a.selections[q.id]?.includes(o.id) ?? false;
                return (
                  <label key={o.id} className={`p2-tile${on ? " is-on" : ""}`}>
                    <input
                      type="radio"
                      name={`pe-${q.id}`}
                      checked={on}
                      onChange={() => setA(choose(a, q.id, o.id))}
                      onClick={on ? () => setA(choose(a, q.id, o.id)) : undefined}
                    />
                    <span className="p2-tile-mark" aria-hidden="true" />
                    <span>{o.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}
      </section>
      {section(
        "What we enjoy",
        "Pick everything that fits, or say you are still figuring it out.",
        ["enjoy"],
        2,
      )}
      {section(
        "What motivates us",
        "This never says a treat or toy is safe for your dog.",
        ["motivators"],
        3,
      )}
      {section(
        "Comfort and abilities",
        "Anything you leave blank stays unknown. We never assume.",
        ["ability", "concerns"],
        4,
      )}
      <section className="p2-panel p2-edit-sec" aria-labelledby="pe-comfort">
        <h2 id="pe-comfort">Comfort by place and company</h2>
        <div className="p2-cgrid">
          {comfortQuestions().map((q) => {
            const sel = a.selections[q.id]?.[0];
            return (
              <fieldset key={q.id} className="p2-crow">
                <legend>{COMFORT_DIM_LABEL[q.id.slice(8)] ?? q.title}</legend>
                <div className="p2-seg">
                  {q.options.map((o) => (
                    <label key={o.id} className={sel === o.id ? "is-on" : ""}>
                      <input
                        type="radio"
                        name={`pe-${q.id}`}
                        checked={sel === o.id}
                        onChange={() => setA(choose(a, q.id, o.id))}
                        onClick={sel === o.id ? () => setA(choose(a, q.id, o.id)) : undefined}
                      />
                      <span>{o.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}
        </div>
      </section>
      <section className="p2-panel p2-edit-sec" aria-labelledby="pe-life">
        <h2 id="pe-life">Our everyday life</h2>
        <p className="p2-help">
          What you can comfortably do with your dog. "Not sure" means we ask only when an adventure
          needs it.
        </p>
        {MOVEMENT_KEYS.map((k) => (
          <Tri
            key={k}
            label={MOVE_LABEL[k] ?? k}
            value={owner.movement[k]}
            onChange={(v) =>
              setOwner({
                ...owner,
                movement: { ...owner.movement, [k]: v as "yes" | "no" | "unknown" },
              })
            }
            options={YNU}
          />
        ))}
        <Tri
          label="A car you can use"
          value={owner.hasCar}
          onChange={(v) => setOwner({ ...owner, hasCar: v as "yes" | "no" | "unknown" })}
          options={YNU}
        />
        <fieldset className="p2-fs">
          <legend>Equipment you already have</legend>
          {EQUIPMENT_KEYS.map((k) => (
            <Tri
              key={k}
              label={EQUIP_LABEL[k] ?? k.replace(/_/g, " ")}
              value={owner.equipment[k] ?? "unknown"}
              onChange={(v) => {
                const equipment = { ...owner.equipment };
                if (v === "unknown") delete equipment[k];
                else equipment[k] = v as "have" | "none";
                setOwner({ ...owner, equipment });
              }}
              options={[
                ["unknown", "Not sure"],
                ["have", "We have it"],
                ["none", "We don't have it"],
              ]}
            />
          ))}
        </fieldset>
      </section>
      <p className="p2-meta">Today's mood and filters are never saved to this profile.</p>
      <div className="p2-actions">
        <P2Button type="submit" large>
          Save our profile
        </P2Button>
        <P2Button variant="secondary" onClick={onCancel}>
          Cancel
        </P2Button>
      </div>
    </form>
  );
}
