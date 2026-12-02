// Memories (/memories, design specification 6.13, Prompt 09 section 32). Written memories sync and stay useful without photos.
// The exact line "Written memories sync. Download your photo keepsakes to keep them." sits under the heading; the detailed photo
// explanation sits next to the keepsake controls. No persistent image gallery exists (the existing editor only previews and
// downloads), so an entry shows a neutral heart tile, never a cropped ordinary photograph. The existing keepsake editor is reused unchanged.
import { lazy, Suspense, useMemo, useState } from "react";
import { useNavMode } from "@/components/shell/useNavMode";
import { P2Button, P2LinkButton } from "@/components/ui/v2/Button";
import { V2Icon } from "@/components/ui/v2/icons";
import { P2Notice } from "@/components/ui/v2/Notice";
import { loadKeepsakeEditor } from "@/components/passport/keepsake-loader";
import { has, members } from "@/passport/progress";
import { usePassport } from "@/passport/usePassport";
import { keepsakeAdventure } from "@/passport/v2-ui/keepsake-adventure";
import { setMemory } from "@/passport/v2-ui/save-actions";
import { MEMORIES_SYNC_LINE } from "@/passport/v2-ui/wording";
import { useProfileV2 } from "@/passport/v2-ui/profile-store";
import { Page, Status, useEntitledData } from "./shared";

const Editor = lazy(() => loadKeepsakeEditor().then((m) => ({ default: m.Keepsake })));

export function MemoriesV2() {
  const { mode, retry } = useNavMode();
  if (mode === "loading")
    return (
      <Page>
        <div
          className="p2-skel"
          aria-busy="true"
          role="status"
          aria-label="Opening your memories"
        />
      </Page>
    );
  if (mode === "error")
    return (
      <Page>
        <section className="p2-nomatch" aria-labelledby="me-h">
          <h1 id="me-h">We're having trouble opening your memories.</h1>
          <P2Notice kind="caution">
            <p>This is usually temporary. Nothing has been deleted.</p>
          </P2Notice>
          <div className="p2-actions">
            <P2Button onClick={retry}>Try again</P2Button>
            <P2LinkButton to="/contact" variant="secondary">
              Contact support
            </P2LinkButton>
          </div>
        </section>
      </Page>
    );
  if (mode !== "paid")
    return (
      <Page>
        <section className="p2-nomatch" aria-labelledby="mf-h">
          <h1 id="mf-h">Our little memories</h1>
          <p className="p2-lead">Memories live in your Passport. Sign in to see yours.</p>
          <P2LinkButton to="/welcome">Sign in</P2LinkButton>
        </section>
      </Page>
    );
  return <PaidMemories />;
}

const fmt = (t: number) =>
  new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

function PaidMemories() {
  const ent = useEntitledData(true);
  const { save } = usePassport();
  const { profile } = useProfileV2();
  const [keep, setKeep] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [addFor, setAddFor] = useState("");
  const [status, setStatus] = useState("");
  const premium = ent.status === "ready" ? ent.data.premium : [];
  const titles = useMemo(() => new Map(premium.map((p) => [p.id, p])), [premium]);
  const entries = Object.entries(save.memories)
    .map(([id, m]) => ({ id, ...m }))
    .sort((a, b) => b.at - a.at);
  const without = members(save.done).filter((i) => titles.has(i) && !save.memories[i]);
  const dog = profile.name?.trim() || undefined;
  const open = keep ? titles.get(keep) : undefined;

  return (
    <Page>
      <header className="p2-greet">
        <h1>Our little memories</h1>
        <p className="p2-lead">The moments worth remembering.</p>
        <p className="p2-sync-line">{MEMORIES_SYNC_LINE}</p>
      </header>

      {entries.length === 0 ? (
        <section className="p2-empty" aria-labelledby="mem-empty">
          <V2Icon name="heart" />
          <h2 id="mem-empty">Your story starts here.</h2>
          <p>Finish an adventure and a line about the day can live here.</p>
          <P2LinkButton to="/discover">Find an adventure</P2LinkButton>
        </section>
      ) : (
        <ul className="p2-mems">
          {entries.map((m) => {
            const t = titles.get(m.id);
            return (
              <li key={m.id} className="p2-mem">
                <div className="p2-mem-tile" aria-hidden="true">
                  <V2Icon name="heart" />
                </div>
                <div className="p2-mem-body">
                  <p className="p2-meta">
                    {fmt(m.at)}
                    {has(save.done, m.id) ? "" : ""}
                    {(save.repeats[m.id] ?? 0) > 0 && <span className="p2-pill"> Done again</span>}
                  </p>
                  <h2 className="p2-h-small">{t?.title ?? "An earlier adventure"}</h2>
                  {editing === m.id ? (
                    <div className="p2-field">
                      <label className="p2-label" htmlFor={`e-${m.id}`}>
                        Edit this memory
                      </label>
                      <textarea
                        id={`e-${m.id}`}
                        className="p2-input"
                        rows={3}
                        maxLength={280}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                      />
                      <div className="p2-actions">
                        <P2Button
                          onClick={() => {
                            setMemory(m.id, draft);
                            setEditing(null);
                            setStatus("Memory saved.");
                          }}
                        >
                          Save memory
                        </P2Button>
                        <P2Button variant="secondary" onClick={() => setEditing(null)}>
                          Cancel
                        </P2Button>
                      </div>
                    </div>
                  ) : (
                    <blockquote className="p2-mem-q">{m.text}</blockquote>
                  )}
                  {editing !== m.id && (
                    <div className="p2-actions">
                      <button
                        type="button"
                        className="p2-quiet"
                        onClick={() => {
                          setEditing(m.id);
                          setDraft(m.text);
                        }}
                      >
                        Edit
                      </button>
                      {t && (
                        <button
                          type="button"
                          className="p2-quiet"
                          aria-expanded={keep === m.id}
                          onClick={() => setKeep(keep === m.id ? null : m.id)}
                        >
                          Make a keepsake
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {without.length > 0 && (
        <section className="p2-panel" aria-labelledby="addm-h">
          <h2 id="addm-h">Add a memory</h2>
          <div className="p2-field">
            <label className="p2-label" htmlFor="add-for">
              Which adventure?
            </label>
            <select
              id="add-for"
              className="p2-input"
              value={addFor}
              onChange={(e) => setAddFor(e.target.value)}
            >
              <option value="">Choose one</option>
              {without.map((i) => (
                <option key={i} value={i}>
                  {titles.get(i)?.title}
                </option>
              ))}
            </select>
          </div>
          <div className="p2-field">
            <label className="p2-label" htmlFor="add-text">
              A line about the day
            </label>
            <textarea
              id="add-text"
              className="p2-input"
              rows={3}
              maxLength={280}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
          </div>
          <P2Button
            disabled={!addFor || !draft.trim()}
            onClick={() => {
              setMemory(addFor, draft);
              setDraft("");
              setAddFor("");
              setStatus("Memory saved.");
            }}
          >
            Save memory
          </P2Button>
        </section>
      )}

      <section className="p2-panel" aria-labelledby="kp-h">
        <h2 id="kp-h">Photo keepsakes</h2>
        <p className="p2-meta">
          Photos are processed on your device and are never uploaded. We don't keep a gallery, so
          download a keepsake when you've made it. Written memories sync; keepsake pictures do not.
        </p>
        {open ? (
          <Suspense fallback={<p className="p2-meta">Opening the keepsake maker...</p>}>
            <Editor
              adventure={keepsakeAdventure(open)}
              dogName={dog}
              memory={save.memories[open.id]?.text}
            />
          </Suspense>
        ) : (
          <p>Choose "Make a keepsake" on a memory above to start one.</p>
        )}
      </section>
      <Status>{status}</Status>
      {status && <p className="p2-meta">{status}</p>}
    </Page>
  );
}
