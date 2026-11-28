// One plain question shown in place of "Let's do this one" / reveal when the profile does not yet say how the dog copes
// with what this adventure involves. "Yes" saves the answer and the adventure moves on; "No" saves it and asks for another;
// "Not sure" never counts as safe, it just asks for another.
import { holdAnswers, holdQuestion } from "@/passport/hold";
import { setProfile } from "@/passport/local-store";
import type { DogProfile } from "@/passport/profile";
import type { Adventure } from "@/passport/schema";

export function HoldQuestion({
  a,
  dog,
  onAnother,
}: {
  a: Adventure;
  dog: DogProfile;
  onAnother: () => void;
}) {
  const ask = holdQuestion(a, dog);
  if (!ask) return null;
  const { fine, notFine } = holdAnswers(ask);
  const save = (v: string) => setProfile({ [ask.field]: v } as Partial<DogProfile>);
  return (
    <div
      className="pd-question"
      role="group"
      aria-label="Before you start"
      data-testid="hold-question"
    >
      <p className="pd-qtext">{ask.question}</p>
      <div className="ed-chips">
        <button type="button" className="ed-chip" onClick={() => save(fine)}>
          Yes, that is fine
        </button>
        <button
          type="button"
          className="ed-chip"
          onClick={() => {
            save(notFine);
            onAnother();
          }}
        >
          No, show another
        </button>
        <button type="button" className="ed-chip" onClick={onAnother}>
          Not sure, show another
        </button>
      </div>
    </div>
  );
}
