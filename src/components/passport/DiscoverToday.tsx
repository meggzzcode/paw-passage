// "What shall we do today?" for a customer: where we are, what fits our day, then a small set of ideas or a surprise.
// Today's choices live in one temporary state owned by the page. They never write to the saved dog or household profile.
import { useState } from "react";
import "@/design/discover-v9.css";
import cozyTile from "@/assets/concept/tile-cozy.jpg";
import picnicTile from "@/assets/concept/tile-picnic.jpg";
import trailTile from "@/assets/concept/tile-trail.jpg";
import dateTile from "@/assets/concept/tile-date.jpg";
import anywhereTile from "@/assets/concept/tile-anywhere.jpg";
import { AppIcon } from "@/components/ui/AppIcon";
import { QuickSurprise, TodayMatches } from "./PaidDiscover";
import { useDiscoverData } from "./discover-data";
import {
  EMPTY_TODAY,
  PLACE_OPTIONS,
  PREF_OPTIONS,
  alternatives,
  analyticsPlace,
  togglePref,
  visiblePlaces,
  visiblePrefs,
  dropChoice,
  surpriseLabel,
  type PlaceOption,
  type PrefOption,
  type TodayState,
} from "@/passport/context";
import { track } from "@/passport/events";

/** Approved photography (existing concept shots, cropped small) for the place tiles: every tile is a photo, so the row reads as one set. */
const PLACE_PHOTOS: Partial<Record<PlaceOption["key"], string>> = {
  home: cozyTile,
  park: picnicTile,
  walk: trailTile,
  getaway: dateTile,
  anywhere: anywhereTile,
};

export const NO_MATCH = "We couldn't find an adventure that fits all of today's choices.";

function NoMatch({
  reason,
  state,
  onChange,
  places,
  prefs,
}: {
  reason: "none-eligible" | "too-narrow";
  state: TodayState;
  onChange: (s: TodayState) => void;
  places: PlaceOption[];
  prefs: PrefOption[];
}) {
  const { library, ctx, history } = useDiscoverData();
  const alts =
    reason === "too-narrow" ? alternatives(library, ctx, history, state, { places, prefs }) : [];
  return (
    <section className="dt-nomatch ed-stack ed-scope" role="status" data-testid="today-nomatch">
      <h2 className="ed-h3">{NO_MATCH}</h2>
      {alts.length > 0 && <p className="ed-meta">Here is what we could try instead.</p>}
      <div className="dt-row">
        {alts.map((a) => (
          <button
            key={a.choice.id}
            type="button"
            className="ed-btn ed-btn-secondary"
            onClick={() => onChange(dropChoice(state, a.choice.id))}
          >
            Without “{a.choice.label}” ({a.count})
          </button>
        ))}
        <button type="button" className="ed-btn ed-btn-quiet" onClick={() => onChange(EMPTY_TODAY)}>
          Reset today's choices
        </button>
      </div>
    </section>
  );
}

/** The title and one calm line, the same on Home and on Discover. */
export function TodayHead({ id }: { id?: string }) {
  return (
    <header className="ed-head">
      <h1 id={id} className="ed-h1">
        What shall we do today?
      </h1>
      <p className="ed-lede">Find something fun to do together, whatever your day looks like.</p>
    </header>
  );
}

export function DiscoverToday({
  state,
  onChange,
  onSeeMore,
  startSearched = false,
  places: placeTable = PLACE_OPTIONS,
  prefs: prefTable = PREF_OPTIONS,
}: {
  state: TodayState;
  onChange: (s: TodayState) => void;
  /** Opens the existing Browse with today's choices applied. */
  onSeeMore: () => void;
  startSearched?: boolean;
  places?: PlaceOption[];
  prefs?: PrefOption[];
}) {
  const { library } = useDiscoverData();
  const places = visiblePlaces(library, placeTable);
  const prefs = visiblePrefs(library, prefTable);
  const [searched, setSearched] = useState(startSearched);
  const [seed, setSeed] = useState(1);
  const [surprise, setSurprise] = useState(false);
  const dirty =
    state.place !== null || state.prefs.length > 0 || Object.keys(state.filters).length > 0;
  const aggregate = (kind: "find" | "surprise") => {
    const where = analyticsPlace(state);
    const n = prefs.filter((p) => state.prefs.includes(p.key)).length;
    track("discover_context_used", { kind, where, n });
  };

  return (
    <div className="dt ed-stack-lg ed-scope">
      <fieldset className="ed-group" aria-labelledby="dt-where-h">
        <legend className="ed-h2" id="dt-where-h">
          Where are we today?
        </legend>
        <div className="ed-tiles dt-tiles" data-testid="place-tiles">
          {places.map((p) => {
            const photo = PLACE_PHOTOS[p.key];
            return (
              <button
                key={p.key}
                type="button"
                className={`ed-tile ${photo ? "ed-tile-photo" : "ed-tile-icon"}`}
                aria-pressed={state.place === p.key}
                onClick={() => onChange({ ...state, place: p.key })}
              >
                {photo ? (
                  <img
                    src={photo}
                    alt=""
                    width={600}
                    height={450}
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <AppIcon name={p.icon} size={24} />
                )}
                <span>{p.label}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      {prefs.length > 0 && (
        <fieldset className="ed-group" aria-labelledby="dt-fits-h">
          <legend className="ed-h2" id="dt-fits-h">
            Anything that would help? <span className="ed-meta">Optional.</span>
          </legend>
          <div className="ed-chips">
            {prefs.map((p) => {
              const on = state.prefs.includes(p.key);
              return (
                <button
                  key={p.key}
                  type="button"
                  className="ed-chip"
                  aria-pressed={on}
                  onClick={() => onChange(togglePref(state, p.key))}
                >
                  <AppIcon name={p.icon} size={16} />
                  {p.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="ed-stack">
        <button
          type="button"
          className="ed-btn ed-btn-primary ed-btn-block"
          onClick={() => {
            setSearched(true);
            setSeed((n) => n + 1);
            aggregate("find");
          }}
        >
          Find our adventure
        </button>
        <div className="dt-row">
          <button
            type="button"
            className="ed-btn ed-btn-secondary"
            aria-expanded={surprise}
            onClick={() => {
              if (!surprise) aggregate("surprise");
              setSurprise((v) => !v);
            }}
          >
            {surpriseLabel(state, placeTable, prefTable)}
          </button>
          <button type="button" className="ed-btn ed-btn-quiet" onClick={onSeeMore}>
            Browse all adventures
          </button>
          {dirty && (
            <button
              type="button"
              className="ed-btn ed-btn-quiet"
              onClick={() => onChange(EMPTY_TODAY)}
            >
              Reset today's choices
            </button>
          )}
        </div>
      </div>

      {surprise && <QuickSurprise state={state} places={placeTable} prefs={prefTable} />}
      {searched && (
        <TodayMatches
          state={state}
          seed={seed}
          places={placeTable}
          prefs={prefTable}
          onSeeMore={onSeeMore}
          onNoMatch={(reason) => (
            <NoMatch
              reason={reason}
              state={state}
              onChange={onChange}
              places={placeTable}
              prefs={prefTable}
            />
          )}
        />
      )}
    </div>
  );
}
