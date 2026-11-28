// Our Story: the adventures you have completed, newest first, with the memory you wrote and a keepsake on request.
// Photos are never stored: a keepsake is drawn on this device from a photo you pick, then forgotten.
import { useMemo, useState } from "react";
import { Pencil, Plus, Sparkles, Trash2, Gift, ChevronDown } from "lucide-react";
import type { Adventure } from "@/passport/schema";
import { setMemory } from "@/passport/local-store";
import { members } from "@/passport/progress";
import { usePassport } from "@/passport/usePassport";
import { Button } from "@/components/shell/Button";
import { KeepsakeGate } from "./KeepsakeGate";
import { useKeepsakeEntitled } from "@/passport/useKeepsakeEntitled";
import { GoodToKnow } from "./ReadYourDog";
import { useAdventureLibrary } from "./collections-shared";

const MEMORY_MAX = 140;

function Entry({ a, at, dogName }: { a: Adventure; at: number; dogName: string | undefined }) {
  const { save } = usePassport();
  const memory = save.memories[a.id]?.text ?? "";
  const repeats = save.repeats[a.id] ?? 0;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(memory);
  const [keepsake, setKeepsake] = useState(false);
  const canMake = useKeepsakeEntitled();
  return (
    <li className="pv12-memory">
      <p className="ed-meta pv12-memory-date">
        {new Date(at).toLocaleDateString(undefined, { dateStyle: "medium" })}
      </p>
      <h3 className="ed-h3">{a.title}</h3>
      {editing ? (
        <form
          className="pv12-memory-form"
          onSubmit={(e) => {
            e.preventDefault();
            setMemory(a.id, text);
            setEditing(false);
          }}
        >
          <label className="pa-field">
            <span>{a.memoryPrompt}</span>
            <textarea
              rows={3}
              maxLength={MEMORY_MAX}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <div className="pa-row">
            <button type="submit" className="pp-btn pp-btn-primary">
              Save memory
            </button>
            <button
              type="button"
              className="pp-btn pp-btn-secondary"
              onClick={() => {
                setText(memory);
                setEditing(false);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : memory ? (
        <blockquote className="pv12-note">{memory}</blockquote>
      ) : (
        <p className="ed-meta">No memory written. That is perfectly fine.</p>
      )}
      <GoodToKnow lines={a.safety} />
      {repeats > 0 && (
        <p className="ed-meta">
          Done again {repeats} {repeats === 1 ? "time" : "times"}.
        </p>
      )}
      {!editing && (
        <div className="pv12-memory-actions">
          <button
            type="button"
            className="pv12-textbtn"
            onClick={() => {
              setText(memory);
              setEditing(true);
            }}
          >
            {memory ? (
              <Pencil size={16} aria-hidden="true" />
            ) : (
              <Plus size={16} aria-hidden="true" />
            )}
            {memory ? "Edit memory" : "Add a memory"}
            <span className="sr-only"> for {a.title}</span>
          </button>
          {memory && (
            <button
              type="button"
              className="pv12-textbtn"
              onClick={() => {
                setMemory(a.id, "");
                setText("");
              }}
            >
              <Trash2 size={16} aria-hidden="true" />
              Delete memory<span className="sr-only"> for {a.title}</span>
            </button>
          )}
          <button
            type="button"
            className="pv12-textbtn"
            aria-expanded={keepsake}
            onClick={() => setKeepsake((v) => !v)}
          >
            {canMake ? (
              <Gift size={16} aria-hidden="true" />
            ) : (
              <Sparkles size={16} aria-hidden="true" />
            )}
            {keepsake ? "Hide keepsake" : canMake ? "Create a keepsake" : "See the keepsake style"}
            <ChevronDown
              size={16}
              aria-hidden="true"
              className={keepsake ? "pv11-flip" : undefined}
            />
            <span className="sr-only"> for {a.title}</span>
          </button>
        </div>
      )}
      {keepsake && <KeepsakeGate adventure={a} dogName={dogName} memory={memory} />}
    </li>
  );
}

export function StoryTimeline() {
  const { save, profile } = usePassport();
  // Our Story lists only adventures this visitor already completed, so it uses the whole free pool for titles.
  const { all } = useAdventureLibrary();
  const lib = useMemo(() => ({ byId: new Map(all.map((a) => [a.id, a])) }), [all]);
  const ids = members(save.done);
  const known = ids
    .map((id) => ({ a: lib.byId.get(id), at: save.done.added[id] ?? 0 }))
    .filter((x): x is { a: Adventure; at: number } => x.a !== undefined)
    .sort((x, y) => y.at - x.at);
  const unknown = ids
    .filter((id) => !lib.byId.has(id))
    .map((id) => ({ id, at: save.done.added[id] ?? 0 }))
    .sort((x, y) => y.at - x.at);
  return (
    <>
      {ids.length > 0 && (
        <p className="ed-meta" role="status">
          {`${ids.length} ${ids.length === 1 ? "adventure" : "adventures"} completed. Each counts once, however many collections it sits in.`}
        </p>
      )}
      {ids.length === 0 && (
        <div className="pv11-empty" data-testid="memories-empty">
          <p className="pv11-empty-title">Your first memory is one adventure away</p>
          <p className="ed-meta">
            No adventures completed yet. Your story starts with the first one. Pick an adventure, do
            it together, then tap "Complete adventure". It lands here with the date and a line about
            how it went.
          </p>
          <Button to="/discover" variant="secondary">
            Find an adventure
          </Button>
        </div>
      )}
      {known.length > 0 && (
        <ol className="pv12-memories">
          {known.map(({ a, at }) => (
            <Entry key={a.id} a={a} at={at} dogName={profile.name} />
          ))}
        </ol>
      )}
      {unknown.length > 0 && (
        <>
          <p className="ed-meta">
            {unknown.length === 1 ? "One adventure is" : `${unknown.length} adventures are`} counted
            in your total but not available to show on this device right now.
          </p>
          <ol className="pv12-memories" aria-label="Adventures not shown">
            {unknown.map(({ id, at }) => (
              <li key={id} className="pv12-memory" data-placeholder>
                <p className="ed-meta pv12-memory-date">
                  {new Date(at).toLocaleDateString(undefined, { dateStyle: "medium" })}
                </p>
                <h3 className="ed-h3">Premium adventure (unlock to view)</h3>
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="ed-meta">
        Memories are part of your passport progress (text only). No photos are saved anywhere. With
        the full Passport, a keepsake is made on your device from a photo you choose, and you can
        make it again at any time.
      </p>
    </>
  );
}
