// One of the visitor's lists: rename, add/remove/reorder adventures (a list you build), edit filters (an auto-updating list),
// reveal a random one, delete. Confirmations appear in one banner at the top of the screen.
import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import type { Adventure } from "@/passport/schema";
import { describeFilters, pickSurprise } from "@/passport/engine";
import {
  addToCustomCollection,
  deleteCustomCollection,
  getSave,
  removeFromCustomCollection,
  renameCustomCollection,
  reorderCustomCollection,
  updateSmartFilters,
} from "@/passport/local-store";
import { MAX_NAME_CHARS, collectionProgress, listCollections, members } from "@/passport/progress";
import type { CustomCollection, SessionFilters } from "@/passport/profile";
import { usePassport } from "@/passport/usePassport";
import { AppLink } from "@/components/shell/AppLink";
import { MineInvite } from "@/components/collections/Invites";
import { RevealedCard } from "./AdventureCard";
import {
  AdventureRow,
  Notice,
  clearListFlash,
  costText,
  ctxFor,
  historyFor,
  listDescription,
  listStatusText,
  memberIdsOf,
  peekListFlash,
  plural,
  timeText,
  useLibrary,
} from "./collections-shared";

function Rename({ c, notify }: { c: CustomCollection; notify: (m: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(c.name);
  const [err, setErr] = useState("");
  const panel = useId();
  return (
    <div className="lst-rename">
      <button
        type="button"
        className="pp-btn pp-btn-ghost"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen((v) => !v)}
      >
        <Pencil size={18} aria-hidden="true" />
        Rename list
        {open ? (
          <ChevronUp size={18} aria-hidden="true" />
        ) : (
          <ChevronDown size={18} aria-hidden="true" />
        )}
      </button>
      {open && (
        <form
          id={panel}
          className="co-inline"
          onSubmit={(e) => {
            e.preventDefault();
            const n = name.trim().slice(0, MAX_NAME_CHARS);
            if (!n) {
              setErr("A list needs a name.");
              return;
            }
            renameCustomCollection(c.id, n);
            const stored = listCollections(getSave()).find((x) => x.id === c.id);
            if (stored?.name !== n) {
              setErr("We couldn't save that name. Try again.");
              return;
            }
            setName(n);
            setErr("");
            setOpen(false);
            notify(`Renamed to “${n}”.`);
          }}
        >
          <label className="pa-field co-grow">
            <span>List name</span>
            <input
              value={name}
              maxLength={MAX_NAME_CHARS}
              onChange={(e) => {
                setName(e.target.value);
                setErr("");
              }}
              autoComplete="off"
            />
          </label>
          <button type="submit" className="pp-btn pp-btn-secondary">
            Save name
          </button>
          {err && (
            <p role="alert" className="lst-error">
              {err}
            </p>
          )}
        </form>
      )}
    </div>
  );
}

function DeleteControl({ c, onDeleted }: { c: CustomCollection; onDeleted: () => void }) {
  const [ask, setAsk] = useState(false);
  if (!ask)
    return (
      <button type="button" className="pp-btn pp-btn-ghost lst-danger" onClick={() => setAsk(true)}>
        <Trash2 size={18} aria-hidden="true" />
        Delete list
      </button>
    );
  return (
    <div className="ed-surface lst-confirm" role="alertdialog" aria-label="Confirm delete">
      <p>
        Delete the list “{c.name}”? The adventures themselves, and anything you completed, stay
        exactly as they are.
      </p>
      <div className="pa-row">
        <button
          type="button"
          className="pp-btn lst-danger-solid"
          onClick={() => {
            deleteCustomCollection(c.id);
            onDeleted();
          }}
        >
          Yes, delete the list
        </button>
        <button type="button" className="pp-btn pp-btn-secondary" onClick={() => setAsk(false)}>
          Keep it
        </button>
      </div>
    </div>
  );
}

type Opt<T> = { label: string; value: T | undefined };
const MINUTES: Opt<number>[] = [
  { label: "Any time", value: undefined },
  { label: "5 min or less", value: 5 },
  { label: "15 min or less", value: 15 },
  { label: "30 min or less", value: 30 },
  { label: "An hour or less", value: 60 },
];
const BUDGET: Opt<number>[] = [
  { label: "Any budget", value: undefined },
  { label: "Free", value: 0 },
  { label: "Up to $10", value: 10 },
  { label: "Up to $25", value: 25 },
];
const SETTING: Opt<"indoor" | "outdoor">[] = [
  { label: "Indoors or out", value: undefined },
  { label: "Indoors", value: "indoor" },
  { label: "Outdoors", value: "outdoor" },
];
const PREP: Opt<"none" | "light" | "some">[] = [
  { label: "Any prep", value: undefined },
  { label: "No prep", value: "none" },
  { label: "Light prep at most", value: "light" },
];
const TRANSPORT: Opt<"none-or-walk">[] = [
  { label: "Car is fine", value: undefined },
  { label: "Home or on foot", value: "none-or-walk" },
];
const NOVELTY: Opt<"new-only" | "done-only">[] = [
  { label: "New and done", value: undefined },
  { label: "Not done yet", value: "new-only" },
  { label: "Already done", value: "done-only" },
];
const ENERGY = ["gentle", "moderate", "lively"] as const;

function Pick<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Opt<T>[];
  value: T | undefined;
  onChange: (v: T | undefined) => void;
}) {
  const idx = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  return (
    <label className="pa-field">
      <span>{label}</span>
      <select
        className="co-select"
        value={idx}
        onChange={(e) => onChange(options[Number(e.target.value)]?.value)}
      >
        {options.map((o, i) => (
          <option key={o.label} value={i}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A compact filter editor (the full filter panel belongs to Discover). Saves one explicit change at a time. */
function SmartFilterEditor({
  c,
  notify,
}: {
  c: Extract<CustomCollection, { kind: "smart" }>;
  notify: (m: string) => void;
}) {
  const f = c.filters;
  const [draft, setDraft] = useState<SessionFilters>(f);
  const set = <K extends keyof SessionFilters>(k: K, v: SessionFilters[K] | undefined) => {
    setDraft((d) => {
      const n = { ...d };
      if (v === undefined || (Array.isArray(v) && v.length === 0)) delete n[k];
      else n[k] = v;
      return n;
    });
  };
  const energy = draft.energy ?? [];
  return (
    <form
      className="ed-surface ed-measure"
      aria-label="Edit filters"
      onSubmit={(e) => {
        e.preventDefault();
        updateSmartFilters(c.id, draft);
        notify("Filters saved. The list below has updated.");
      }}
    >
      <h3 className="ed-h2">Filters</h3>
      <div className="co-fields">
        <Pick
          label="Time"
          options={MINUTES}
          value={draft.minutes}
          onChange={(v) => set("minutes", v)}
        />
        <Pick
          label="Budget"
          options={BUDGET}
          value={draft.budget}
          onChange={(v) => set("budget", v)}
        />
        <Pick
          label="Where"
          options={SETTING}
          value={draft.setting}
          onChange={(v) => set("setting", v)}
        />
        <Pick
          label="Preparation"
          options={PREP}
          value={draft.prep}
          onChange={(v) => set("prep", v)}
        />
        <Pick
          label="Getting there"
          options={TRANSPORT}
          value={draft.transport === "any" ? undefined : draft.transport}
          onChange={(v) => set("transport", v)}
        />
        <Pick
          label="New or done"
          options={NOVELTY}
          value={draft.novelty === "any" ? undefined : draft.novelty}
          onChange={(v) => set("novelty", v)}
        />
      </div>
      <fieldset className="pa-field">
        <legend>Energy</legend>
        <div className="pa-chips">
          {ENERGY.map((e) => (
            <button
              key={e}
              type="button"
              className="pa-chip"
              aria-pressed={energy.includes(e)}
              onClick={() =>
                set("energy", energy.includes(e) ? energy.filter((x) => x !== e) : [...energy, e])
              }
            >
              {e[0]!.toUpperCase() + e.slice(1)}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="pa-check">
        <input
          type="checkbox"
          checked={draft.foodFree === true}
          onChange={(e) => set("foodFree", e.target.checked ? true : undefined)}
        />
        No food or treats
      </label>
      <label className="pa-check">
        <input
          type="checkbox"
          checked={draft.quiet === true}
          onChange={(e) => set("quiet", e.target.checked ? true : undefined)}
        />
        Quiet only
      </label>
      <label className="pa-check">
        <input
          type="checkbox"
          checked={draft.favoritesOnly === true}
          onChange={(e) => set("favoritesOnly", e.target.checked ? true : undefined)}
        />
        Loved only
      </label>
      <div className="pa-row">
        <button type="submit" className="pp-btn pp-btn-primary">
          Save filters
        </button>
      </div>
    </form>
  );
}

function HandpickedMembers({
  c,
  notify,
}: {
  c: Extract<CustomCollection, { kind: "handpicked" }>;
  notify: (m: string) => void;
}) {
  const { save, profile } = usePassport();
  const lib = useLibrary(save);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const panel = useId();
  const doneIds = new Set(members(save.done));
  const inSet = new Set(c.ids);
  const candidates = lib.eligible
    .filter((a) => !inSet.has(a.id))
    .filter((a) => a.title.toLowerCase().includes(q.trim().toLowerCase()));
  useEffect(() => {
    if (adding) search.current?.focus();
  }, [adding]);
  const move = (i: number, d: -1 | 1) => {
    const next = [...c.ids];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j]!, next[i]!];
    reorderCustomCollection(c.id, next);
  };
  const empty = c.ids.length === 0;
  return (
    <>
      <h2 className="ed-h2">In this list</h2>
      {empty ? (
        <div className="lst-empty">
          <p>This list is empty. Choose a few adventures and they will wait for you here.</p>
        </div>
      ) : (
        <ul className="co-list">
          {c.ids.map((id, i) => {
            const a = lib.byId.get(id);
            const controls = (
              <>
                <button
                  type="button"
                  className="lst-icon-btn"
                  data-tip="Move up"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp size={18} aria-hidden="true" />
                  <span className="sr-only">Move up {a?.title ?? "this adventure"}</span>
                </button>
                <button
                  type="button"
                  className="lst-icon-btn"
                  data-tip="Move down"
                  disabled={i === c.ids.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown size={18} aria-hidden="true" />
                  <span className="sr-only">Move down {a?.title ?? "this adventure"}</span>
                </button>
                <button
                  type="button"
                  className="lst-icon-btn lst-danger"
                  data-tip="Remove from list"
                  onClick={() => {
                    removeFromCustomCollection(c.id, id);
                    notify(`Removed ${a ? `“${a.title}”` : "the adventure"} from this list.`);
                  }}
                >
                  <Trash2 size={18} aria-hidden="true" />
                  <span className="sr-only">Remove {a?.title ?? "this adventure"}</span>
                </button>
              </>
            );
            return a ? (
              <AdventureRow
                key={id}
                a={a}
                done={doneIds.has(id)}
                dogName={profile.name}
                note={
                  lib.eligibleIds.has(id)
                    ? undefined
                    : "doesn't suit your dog's profile right now, so it isn't counted"
                }
                actions={controls}
              />
            ) : (
              <li key={id} className="co-row">
                <div className="co-row-main">
                  <p className="co-row-title">An adventure from the full Passport</p>
                  <p className="ed-meta">Not available here right now, so it isn't counted.</p>
                </div>
                <div className="co-row-actions">{controls}</div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="lst-add">
        <button
          type="button"
          className="lst-auto-toggle"
          aria-expanded={adding}
          aria-controls={panel}
          onClick={() => setAdding((v) => !v)}
        >
          <span>
            <Plus size={18} aria-hidden="true" /> {empty ? "Add adventures" : "Add more adventures"}
          </span>
          {adding ? (
            <ChevronUp size={20} aria-hidden="true" />
          ) : (
            <ChevronDown size={20} aria-hidden="true" />
          )}
        </button>
        {adding && (
          <div id={panel} className="lst-add-body">
            <p className="ed-meta">Only adventures that suit your dog are offered.</p>
            <label className="pa-field">
              <span>Search by title</span>
              <input
                ref={search}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                autoComplete="off"
              />
            </label>
            {candidates.length === 0 ? (
              <p className="ed-meta">Nothing more to add{q ? " for that search" : ""}.</p>
            ) : (
              <ul className="co-list">
                {candidates.map((a: Adventure) => (
                  <li key={a.id} className="co-row">
                    <div className="co-row-main">
                      <p className="co-row-title">{a.title}</p>
                      <p className="ed-meta">
                        {timeText(a)} · {costText(a)}
                      </p>
                    </div>
                    <div className="co-row-actions">
                      <button
                        type="button"
                        className="pp-btn pp-btn-secondary"
                        onClick={() => {
                          addToCustomCollection(c.id, a.id);
                          notify(`Added “${a.title}” to this list.`);
                        }}
                      >
                        <Plus size={18} aria-hidden="true" />
                        Add<span className="sr-only"> {a.title}</span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function SmartMembers({
  c,
  notify,
}: {
  c: Extract<CustomCollection, { kind: "smart" }>;
  notify: (m: string) => void;
}) {
  const { save, profile } = usePassport();
  const lib = useLibrary(save);
  const doneIds = new Set(members(save.done));
  const ids = memberIdsOf(c, lib, save);
  return (
    <>
      <SmartFilterEditor key={JSON.stringify(c.filters)} c={c} notify={notify} />
      <h2 className="ed-h2">Matching right now</h2>
      <p className="ed-meta">
        This list fills itself. Change your dog's profile or these filters and the list changes with
        them.
      </p>
      {ids.length === 0 ? (
        <p className="ed-meta">Nothing matches right now. Try loosening a filter.</p>
      ) : (
        <ul className="co-list">
          {ids.map((id) => {
            const a = lib.byId.get(id);
            return a ? (
              <AdventureRow key={id} a={a} done={doneIds.has(id)} dogName={profile.name} />
            ) : null;
          })}
        </ul>
      )}
    </>
  );
}

const BackToLists = () => (
  <AppLink to="/collections" search={{ tab: "mine" } as never} className="lst-back">
    <ChevronLeft size={20} aria-hidden="true" />
    Back to My lists
  </AppLink>
);

export function CollectionEditor({ id }: { id: string }) {
  const { ready, save, profile } = usePassport();
  const lib = useLibrary(save);
  const [picked, setPicked] = useState<Adventure | null>(null);
  const [nothing, setNothing] = useState(false);
  const [deleted, setDeleted] = useState(false);
  // The one-time "your list is ready" message from the screen that made this list (only set after a real save).
  const [notice, setNotice] = useState(() => peekListFlash(id));
  useEffect(() => {
    clearListFlash();
  }, []);
  const c = listCollections(save).find((x) => x.id === id);

  if (!ready) return <div aria-busy="true" />;
  if (!lib.unlocked) return <MineInvite />; // deep links to a list need the full Passport
  if (deleted)
    return (
      <>
        <h1 className="ed-h1">List deleted</h1>
        <p className="ed-lede" role="status">
          The adventures themselves are still in your passport.
        </p>
        <BackToLists />
      </>
    );
  if (!c)
    return (
      <>
        <BackToLists />
        <h1 className="ed-h1">List not found</h1>
        <p className="ed-lede">
          Lists live on the device that made them. It may have been deleted, or created on another
          device.
        </p>
      </>
    );

  const p = collectionProgress(save, c, memberIdsOf(c, lib, save));
  const unavailable = c.kind === "handpicked" ? c.ids.length - p.total : 0;
  return (
    <div className="lst-screen ed-scope-app">
      <BackToLists />
      <Notice>{notice}</Notice>
      {c.kind === "smart" && <p className="ed-overline">Fills itself</p>}
      <h1 className="ed-h1">{c.name}</h1>
      <p className="ed-lede">{listDescription(c, profile.name)}</p>
      {c.kind === "smart" && (
        <ul className="pa-meta" aria-label="Filters">
          {describeFilters(c.filters).map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      <p className="lst-stats">{listStatusText(p.total, p.done)}</p>
      {unavailable > 0 && (
        <p className="ed-meta">
          {plural(unavailable, "more adventure is", "more adventures are")} in this list but not
          available for your dog right now.
        </p>
      )}
      {p.done > 0 && p.total > 0 && (
        <progress
          className="co-progress"
          value={p.done}
          max={Math.max(p.total, 1)}
          aria-label={`${p.done} done out of ${p.total} adventures`}
        />
      )}

      <div className="lst-tools">
        <Rename key={c.name} c={c} notify={setNotice} />
        {p.total > 0 && (
          <button
            type="button"
            className="pp-btn pp-btn-secondary"
            onClick={() => {
              const a = pickSurprise(
                lib.all,
                { kind: "custom", id: c.id },
                ctxFor(save, lib.unlocked),
                {},
                historyFor(save),
                listCollections(save),
                { seed: String(Date.now()) },
              );
              setPicked(a);
              setNothing(a === null);
            }}
          >
            Reveal a random one
          </button>
        )}
      </div>
      {nothing && (
        <p role="status" className="ed-meta">
          Nothing left to reveal: everything in this list that suits your dog is already done.
        </p>
      )}
      {picked && <RevealedCard a={picked} dogName={profile.name} />}

      {c.kind === "smart" ? (
        <SmartMembers c={c} notify={setNotice} />
      ) : (
        <HandpickedMembers c={c} notify={setNotice} />
      )}

      <div className="lst-foot">
        <DeleteControl c={c} onDeleted={() => setDeleted(true)} />
        <BackToLists />
      </div>
    </div>
  );
}
