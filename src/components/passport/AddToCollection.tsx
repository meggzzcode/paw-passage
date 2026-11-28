import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, ChevronRight, ChevronUp, Plus } from "lucide-react";
import {
  addToCustomCollection,
  getSave,
  getSaveState,
  newCollection,
} from "@/passport/local-store";
import { MAX_NAME_CHARS, listCollections, newCollectionId } from "@/passport/progress";
import { usePassport } from "@/passport/usePassport";
import { AppLink } from "@/components/shell/AppLink";
import "@/design/lists.css";

/**
 * Optional: puts an adventure on one of the visitor's own lists, or starts a new list with it. Saving an adventure never
 * needs this. The result is confirmed in words right here, with a way to open the list.
 */
export function AddToCollection({ adventureId, title }: { adventureId: string; title: string }) {
  const { save } = usePassport();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [note, setNote] = useState<{ text: string; id: string } | null>(null);
  const panel = useId();
  const noteLink = useRef<HTMLAnchorElement>(null);
  // The button that was just pressed disappears; keep keyboard focus on the confirmation's "Open list" link.
  useEffect(() => {
    if (note?.id) noteLink.current?.focus();
  }, [note]);
  const mine = listCollections(save);
  const lists = mine.filter((c) => c.kind === "handpicked");

  function create() {
    const clean = name.trim().slice(0, MAX_NAME_CHARS);
    if (!clean) return;
    const id = newCollectionId();
    newCollection({ id, kind: "handpicked", name: clean, ids: [adventureId] });
    const made = getSaveState() === "saved" && listCollections(getSave()).some((c) => c.id === id);
    setNote(
      made
        ? { text: `Added to your new list “${clean}”.`, id }
        : { text: "We couldn't save that list on this device. Try again.", id: "" },
    );
    if (made) setName("");
  }

  return (
    <div className="pd-addto lst-addto">
      <button
        type="button"
        className="pp-btn pp-btn-ghost"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen((v) => !v)}
      >
        <Plus size={18} aria-hidden="true" />
        Add to list
        <span className="sr-only"> {title}</span>
        {open ? (
          <ChevronUp size={18} aria-hidden="true" />
        ) : (
          <ChevronDown size={18} aria-hidden="true" />
        )}
      </button>
      {open && (
        <div className="pd-popover" id={panel} role="group" aria-label={`Add ${title} to a list`}>
          {lists.length > 0 && (
            <ul className="pd-plain lst-pick">
              {lists.map((c) => {
                const has = c.kind === "handpicked" && c.ids.includes(adventureId);
                return (
                  <li key={c.id}>
                    {has ? (
                      <span className="lst-pick-in">
                        <Check size={18} aria-hidden="true" />
                        <span>In {c.name}</span>
                        <AppLink to={`/collections/mine/${c.id}`} className="pa-linkbtn">
                          Open list<span className="sr-only"> {c.name}</span>
                          <ChevronRight size={16} aria-hidden="true" />
                        </AppLink>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="pp-btn pp-btn-ghost"
                        onClick={() => {
                          addToCustomCollection(c.id, adventureId);
                          const now = listCollections(getSave()).find((x) => x.id === c.id);
                          const ok = now?.kind === "handpicked" && now.ids.includes(adventureId);
                          setNote(
                            ok
                              ? { text: `Added to “${c.name}”.`, id: c.id }
                              : {
                                  text: `We couldn't add it to “${c.name}”. The list may be full.`,
                                  id: "",
                                },
                          );
                        }}
                      >
                        <Plus size={18} aria-hidden="true" />
                        {c.name}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <form
            className="pa-row"
            onSubmit={(e) => {
              e.preventDefault();
              create();
            }}
          >
            <label className="pa-field pd-grow">
              <span>Or start a new list</span>
              <input
                value={name}
                maxLength={MAX_NAME_CHARS}
                autoComplete="off"
                placeholder="List name"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <button type="submit" className="pp-btn pp-btn-secondary" disabled={!name.trim()}>
              Create and add
            </button>
          </form>
          <p className="pa-fine lst-addto-note" role="status">
            {note?.text}
            {note?.id && (
              <>
                {" "}
                <AppLink ref={noteLink} to={`/collections/mine/${note.id}`} className="pa-linkbtn">
                  Open list
                  <ChevronRight size={16} aria-hidden="true" />
                </AppLink>
              </>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
