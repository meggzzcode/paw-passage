// Full library (design specification 6.8): three views as a segmented control (Picked for you / All adventures / Saved), a filter
// panel for today (time, setting, cost, collection) with "Reset today's filters", and card states picked / completed / saved /
// not-a-match (a not-a-match card has no link and no start action). Filters change what is shown today only; they never touch the
// profile. Eligibility comes from the same engine used for the recommendation, so a card and its detail page always agree.
import { useEffect, useMemo, useState } from "react";
import { P2Button } from "@/components/ui/v2/Button";
import { V2Icon } from "@/components/ui/v2/icons";
import { COLLECTIONS } from "@/components/site/v2/home-content";
import type { Save } from "@/passport/progress";
import { has, members } from "@/passport/progress";
import type { EngineLibrary } from "@/passport/v2/library";
import type { ProfileV2, TodayV2 } from "@/passport/v2/profile";
import { loadCatalogue, type Catalogue, type PremiumCore } from "@/passport/v2-ui/api";
import { historyFromSave, versionsFor } from "@/passport/v2-ui/explore";
import { cardFromItem } from "@/passport/v2-ui/view-model";
import { BrowseCard, Pic, Status, type CardState } from "./shared";
import { pickForToday } from "@/passport/v2-ui/explore";

type View = "picked" | "all" | "saved";
const VIEWS: { id: View; label: string }[] = [
  { id: "picked", label: "Picked for you" },
  { id: "all", label: "All adventures" },
  { id: "saved", label: "Saved" },
];
const TIMES: { id: NonNullable<TodayV2["time"]>; label: string }[] = [
  { id: "lt15", label: "Under 15 min" },
  { id: "15_30", label: "15 to 30 min" },
  { id: "30_60", label: "30 to 60 min" },
  { id: "long", label: "Longer" },
];

export function LibraryV2({
  view,
  onView,
  premium,
  engine,
  save,
  profile,
}: {
  view: View;
  onView: (v: View) => void;
  premium: PremiumCore[];
  engine: EngineLibrary | null;
  save: Save;
  profile: ProfileV2;
}) {
  const [cat, setCat] = useState<Catalogue | null>(null);
  const [time, setTime] = useState<TodayV2["time"]>();
  const [setting, setSetting] = useState<TodayV2["setting"]>();
  const [free, setFree] = useState(false);
  const [coll, setColl] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => {
    void loadCatalogue().then((r) => r.ok && setCat(r.data));
  }, []);
  const today: TodayV2 = useMemo(
    () => ({
      ...(time ? { time } : {}),
      ...(setting ? { setting } : {}),
      ...(free ? { spend: "none" as const } : {}),
    }),
    [time, setting, free],
  );
  const dog = profile.name?.trim() || undefined;
  const savedIds = new Set([...members(save.saved), ...members(save.favorites)]);
  const pickedIds = useMemo(
    () =>
      engine
        ? new Set(pickForToday(engine, profile, today, save).ranked.map((c) => c.coreId))
        : new Set<string>(),
    [engine, profile, today, save],
  );
  const rows = useMemo(() => {
    const now = Date.now();
    return (cat?.items ?? [])
      .filter((i) => !coll || i.collection === coll)
      .map((item) => {
        const core = engine?.cores.find((c) => c.id === item.id);
        const v = core ? versionsFor(core, profile, today, now) : null;
        return { item, v };
      })
      .filter((r) =>
        view === "saved"
          ? savedIds.has(r.item.id)
          : view === "picked"
            ? pickedIds.has(r.item.id)
            : true,
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cat, engine, profile, today, view, coll, pickedIds, save]);

  const filtered = !!(time || setting || free || coll);
  const hist = historyFromSave(save);
  const known = new Set(premium.map((p) => p.id));
  return (
    <>
      <header className="p2-greet">
        <h1>The library</h1>
        <p className="p2-lead">Everything in your Passport, shown the way it suits your dog.</p>
      </header>
      <div className="p2-segwrap" role="group" aria-label="Library view">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            className="p2-chip"
            aria-pressed={view === v.id}
            onClick={() => onView(v.id)}
          >
            {view === v.id && <V2Icon name="check" />}
            {v.label}
          </button>
        ))}
      </div>
      <section className="p2-filters" aria-labelledby="flt-h">
        <h2 id="flt-h" className="p2-h-small">
          Today's filters
        </h2>
        <div className="p2-chips" role="group" aria-label="Time">
          {TIMES.map((t) => (
            <button
              key={t.id}
              type="button"
              className="p2-chip"
              aria-pressed={time === t.id}
              onClick={() => setTime(time === t.id ? undefined : t.id)}
            >
              {time === t.id && <V2Icon name="check" />}
              {t.label}
            </button>
          ))}
        </div>
        <div className="p2-chips" role="group" aria-label="Setting and cost">
          {(["indoor", "outdoor"] as const).map((s) => (
            <button
              key={s}
              type="button"
              className="p2-chip"
              aria-pressed={setting === s}
              onClick={() => setSetting(setting === s ? undefined : s)}
            >
              {setting === s && <V2Icon name="check" />}
              {s === "indoor" ? "Indoors" : "Outdoors"}
            </button>
          ))}
          <button
            type="button"
            className="p2-chip"
            aria-pressed={free}
            onClick={() => setFree(!free)}
          >
            {free && <V2Icon name="check" />}No extra cost
          </button>
        </div>
        <div className="p2-field p2-collsel">
          <label className="p2-label" htmlFor="lib-coll">
            Collection
          </label>
          <select
            id="lib-coll"
            className="p2-input"
            value={coll}
            onChange={(e) => setColl(e.target.value)}
          >
            <option value="">All collections</option>
            {COLLECTIONS.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
        {filtered && (
          <P2Button
            variant="secondary"
            onClick={() => {
              setTime(undefined);
              setSetting(undefined);
              setFree(false);
              setColl("");
              setStatus("Today's filters were reset.");
            }}
          >
            Reset today's filters
          </P2Button>
        )}
      </section>
      <p className="p2-count" role="status" aria-live="polite">
        {cat
          ? `${rows.length} ${rows.length === 1 ? "adventure" : "adventures"} shown`
          : "Loading adventures"}
      </p>
      {cat && rows.length === 0 && (
        <p>
          {view === "saved"
            ? "Nothing saved yet. Tap Save for later on any adventure and it will wait here."
            : "Nothing matches those filters. Try changing one, or reset today's filters."}
        </p>
      )}
      <div className="p2-grid p2-g3">
        {rows.map(({ item, v }) => {
          const states: CardState[] = [];
          if (has(save.done, item.id)) states.push("completed");
          if (savedIds.has(item.id)) states.push("saved");
          if (pickedIds.has(item.id) && view !== "picked") states.push("picked");
          const view0 = cardFromItem(item, dog);
          const noMatch = engine && v?.state === "none";
          if (noMatch)
            return (
              <article key={item.id} className="p2-card p2-card-nomatch">
                <Pic
                  image={view0.image}
                  collectionTitle={view0.collectionTitle}
                  className="p2-card-img"
                />
                <div className="p2-card-body">
                  <h3>{item.title}</h3>
                  <p className="p2-hook">{view0.hook}</p>
                  <p className="p2-card-note">
                    Not a match for your dog right now. Update your profile if something has
                    changed.
                  </p>
                </div>
              </article>
            );
          return (
            <BrowseCard
              key={item.id}
              view={view0}
              href={`/adventures/${item.id}`}
              states={states}
              note={
                v?.state === "check"
                  ? "Check a quick question first."
                  : hist.notForUs?.includes(item.id)
                    ? "You marked this as not for us."
                    : undefined
              }
            />
          );
        })}
      </div>
      {!known.size && <p className="p2-meta">The library is not available yet.</p>}
      <Status>{status}</Status>
    </>
  );
}
