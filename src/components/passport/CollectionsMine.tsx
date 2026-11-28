// "My lists": the visitor's own lists. One main action (Create a list, asking only for a name), ready-made ideas that open
// straight into a populated list, the existing lists as obvious "Open list" cards, and auto-updating lists as a quiet extra.
import { useId, useState } from "react";
import { ChevronDown, ChevronRight, ChevronUp, Plus } from "lucide-react";
import { describeFilters } from "@/passport/engine";
import {
  MAX_ITEMS,
  MAX_NAME_CHARS,
  listCollections,
  collectionProgress,
} from "@/passport/progress";
import { usePassport } from "@/passport/usePassport";
import { AppLink } from "@/components/shell/AppLink";
import { MineInvite } from "@/components/collections/Invites";
import {
  ideaMemberIds,
  listDescription,
  listIdeas,
  listStatusText,
  memberIdsOf,
  plural,
  sameIdeaName,
  useAccessLibrary,
  useCreateAndOpen,
  useLibrary,
} from "./collections-shared";

const CANT_CREATE =
  "We couldn't save that list on this device. Try again, or delete a list you no longer use.";

function NameForm({
  label,
  button,
  onCreate,
  hint,
  primary,
}: {
  label: string;
  button: string;
  onCreate: (name: string) => boolean;
  hint?: string;
  primary: boolean;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <form
      className="lst-create"
      onSubmit={(e) => {
        e.preventDefault();
        const n = name.trim().slice(0, MAX_NAME_CHARS);
        if (!n) {
          setMsg("Give your list a name first.");
          return;
        }
        if (onCreate(n)) setName("");
        else setMsg(CANT_CREATE);
      }}
    >
      <label className="pa-field" htmlFor={id}>
        <span>{label}</span>
        <input
          id={id}
          value={name}
          maxLength={MAX_NAME_CHARS}
          onChange={(e) => {
            setName(e.target.value);
            setMsg("");
          }}
          autoComplete="off"
          placeholder="For example: Our weekend plans"
        />
      </label>
      {hint && <p className="ed-meta">{hint}</p>}
      <div className="pa-row">
        <button
          type="submit"
          className={primary ? "ed-btn ed-btn-primary" : "ed-btn ed-btn-secondary"}
        >
          {primary && <Plus size={18} aria-hidden="true" />}
          {button}
        </button>
      </div>
      {msg && (
        <p role="alert" className="lst-error">
          {msg}
        </p>
      )}
    </form>
  );
}

/** My lists is a Passport feature: a visitor without it sees a short invitation, never the builder. */
export function MyCollections() {
  const { unlocked } = useAccessLibrary();
  return unlocked ? <MyCollectionsFull /> : <MineInvite />;
}

function MyCollectionsFull() {
  const { save, profile } = usePassport();
  const lib = useLibrary(save);
  const cols = listCollections(save);
  const ideas = listIdeas(profile.name);
  const createAndOpen = useCreateAndOpen();
  const [msg, setMsg] = useState("");
  const [auto, setAuto] = useState(false);
  const autoPanel = useId();

  return (
    <section aria-labelledby="mine-h" className="co-stack lst-page">
      <div className="lst-head">
        <h2 id="mine-h" className="ed-h2">
          My lists
        </h2>
      </div>

      <div className="ed-surface ed-measure lst-main">
        <NameForm
          label="List name"
          button="Create a list"
          primary
          onCreate={(n) =>
            createAndOpen(
              { id: "", kind: "handpicked", name: n, ids: [] },
              (nm) => `Your list “${nm}” is ready. Find adventures to add below.`,
            )
          }
        />
      </div>

      {cols.length === 0 ? (
        <p className="ed-meta lst-none">
          You have no lists yet. Create one above, or start with an idea below.
        </p>
      ) : (
        <div className="lst-block">
          <h3 className="ed-h2">Your lists</h3>
          <ul className="lst-items">
            {cols.map((c) => {
              const ids = memberIdsOf(c, lib, save);
              const p = collectionProgress(save, c, ids);
              return (
                <li key={c.id} className="lst-item">
                  <div className="lst-item-main">
                    <h4 className="lst-item-title">{c.name}</h4>
                    <p className="ed-meta">
                      {c.kind === "smart" && "Fills itself \u00b7 "}
                      {listStatusText(p.total, p.done)}
                    </p>
                    {c.kind === "smart" && (
                      <ul className="pa-meta ed-meta" aria-label="Filters">
                        {describeFilters(c.filters).map((t) => (
                          <li key={t}>{t}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <AppLink to={`/collections/mine/${c.id}`} className="lst-open">
                    <span className="sr-only">Open list {c.name}</span>
                    <ChevronRight size={20} aria-hidden="true" />
                  </AppLink>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="lst-block">
        <h3 className="ed-h2">Start with an idea</h3>
        <p className="ed-meta">
          A ready-made list of adventures that suit your dog today. You can change it afterwards.
        </p>
        <ul className="lst-ideas">
          {ideas.map((idea) => {
            const existing = cols.find((c) => sameIdeaName(idea.name, c.name));
            const count = ideaMemberIds(idea, lib, save).length;
            return (
              <li key={idea.name} className="lst-idea">
                <div className="lst-idea-photo">
                  <img
                    src={idea.image}
                    alt={idea.alt}
                    loading="lazy"
                    decoding="async"
                    className="lst-idea-img"
                  />
                  <h4 className="lst-idea-name">{idea.name}</h4>
                </div>
                <p className="ed-meta lst-idea-desc">{idea.description}</p>
                <p className="ed-meta lst-idea-count">
                  {count > 0
                    ? plural(count, "adventure", "adventures")
                    : "No matching adventures yet"}
                </p>
                {existing ? (
                  <AppLink to={`/collections/mine/${existing.id}`} className="ed-btn ed-btn-quiet">
                    Open list<span className="sr-only"> {idea.name}</span>
                    <ChevronRight size={18} aria-hidden="true" />
                  </AppLink>
                ) : (
                  <button
                    type="button"
                    className="ed-btn ed-btn-secondary lst-idea-add"
                    disabled={count === 0}
                    onClick={() => {
                      const ok = createAndOpen(
                        {
                          id: "",
                          kind: "handpicked",
                          name: idea.name,
                          ids: ideaMemberIds(idea, lib, save),
                        },
                        (nm) =>
                          `Added “${nm}” to My lists, with ${plural(Math.min(count, MAX_ITEMS), "adventure", "adventures")} ready for you.`,
                      );
                      if (!ok) setMsg(CANT_CREATE);
                    }}
                  >
                    <Plus size={18} aria-hidden="true" />
                    Add &amp; open<span className="sr-only"> {idea.name}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {msg && (
          <p role="alert" className="lst-error">
            {msg}
          </p>
        )}
      </div>

      <div className="lst-auto ed-disclosure-row">
        <button
          type="button"
          className="lst-auto-toggle"
          aria-expanded={auto}
          aria-controls={autoPanel}
          onClick={() => setAuto((v) => !v)}
        >
          <span>Want your list to fill itself?</span>
          {auto ? (
            <ChevronUp size={20} aria-hidden="true" />
          ) : (
            <ChevronDown size={20} aria-hidden="true" />
          )}
        </button>
        {auto && (
          <div id={autoPanel} className="lst-auto-body">
            <p className="ed-meta">
              An auto-updating list collects every adventure that fits the filters you choose, such
              as time, budget or energy. It keeps up when you change them or update your dog's
              profile.
            </p>
            <NameForm
              label="Auto-updating list name"
              button="Create an auto-updating list"
              primary={false}
              onCreate={(n) =>
                createAndOpen(
                  { id: "", kind: "smart", name: n, filters: {} },
                  (nm) =>
                    `Your list “${nm}” is ready. Choose its filters below and it will fill itself.`,
                )
              }
            />
          </div>
        )}
      </div>
    </section>
  );
}
