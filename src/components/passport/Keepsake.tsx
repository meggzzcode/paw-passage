import type { CSSProperties } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  ChevronDown,
  Download,
  Image as ImageIcon,
  Move,
  Share2,
  Shuffle,
  Trash2,
} from "lucide-react";
import type { Adventure } from "@/passport/schema";
import {
  ART_SIZES,
  drawPreview,
  makeArtworkBlob,
  photoLimits,
  photoSlots,
  type ArtSpec,
  type SizeId,
} from "@/passport/keepsake/artwork";
import {
  drawFilterPreview,
  explainerFor,
  filterPhotoSlot,
  makeFilterBlob,
  stampTitle,
  type FilterSpec,
} from "@/passport/keepsake/filter";
import {
  filterStyleLabel,
  looksForTheme,
  nextLook,
  type FilterStyleId,
} from "@/passport/keepsake/filter-styles";
import { ensureKeepsakeFonts } from "@/passport/keepsake/fonts";
import { MEMORY_MAX, downloadBlob, shareBlob } from "@/passport/keepsake/render";
import {
  closePhoto,
  loadPhotoFile,
  photoErrorMessage,
  placed,
  type PlacedPhoto,
} from "@/passport/keepsake/photo";
import type { KeepsakeFamily } from "@/passport/keepsake/themes";
import { track } from "@/passport/events";
import { usePassport } from "@/passport/usePassport";
import { PhotoEditor } from "./PhotoEditor";
import { EffectPicker } from "./EffectPicker";
import { applyPhotoEffect, type PhotoEffectId } from "@/passport/keepsake/filter-effects";

const SIZE_IDS: SizeId[] = ["story", "portrait", "square"];
const ICON = { "aria-hidden": true, focusable: false, strokeWidth: 2.25, size: 18 } as const;
const FORMAT_HINT: Record<SizeId, string> = {
  story: "Stories and Reels",
  portrait: "Feed posts",
  square: "Anywhere",
};

type Mode = "filter" | "card";

function slotNames(family: KeepsakeFamily, count: number): string[] {
  if (family === "then-and-now") return ["Then photo", "Now photo"];
  if (family === "collage") return Array.from({ length: count }, (_, i) => `Photo ${i + 1}`);
  return ["Photo"];
}

function fileName(family: string, size: SizeId): string {
  return `paw-and-passage-${family}-${size}.png`;
}

/**
 * The whole keepsake flow, in two modes. "Make my photo keepsake" (the default) puts a small playful overlay on the
 * photo: sticker title, one explainer line, a name and date stamp and a tiny brand mark. "Keepsake card" is the
 * illustrated artwork. In both: pick or take a photo (or skip it): frame it, add a name, preview, then download or share. Photos stay in memory on this device: they are never
 * uploaded or stored, and the exported image is a fresh canvas encode with no original metadata.
 */
export function Keepsake({
  adventure,
  dogName,
  memory,
}: {
  adventure: Adventure;
  dogName?: string | undefined;
  memory?: string | undefined;
}) {
  const { family, theme, headline, subhead } = adventure.keepsake;
  const [mode, setMode] = useState<Mode>("filter");
  const isFilter = mode === "filter";
  const [lookIdx, setLookIdx] = useState(0);
  const looks = useMemo(() => looksForTheme(theme), [theme]);
  const look: FilterStyleId = looks[lookIdx % looks.length] ?? looks[0]!;
  const limits = photoLimits(family);
  const [photos, setPhotos] = useState<(PlacedPhoto | null)[]>([]);
  const [active, setActive] = useState(0);
  const [effect, setEffect] = useState<PhotoEffectId>("original");
  const { profile } = usePassport();
  const [typedName, setName] = useState<string | null>(null);
  const name = typedName ?? dogName ?? profile.name ?? "";
  const [note, setNote] = useState((memory ?? "").slice(0, MEMORY_MAX));
  const [size, setSize] = useState<SizeId>("portrait");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const target = useRef(0);
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);
  const [date] = useState(() =>
    new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }),
  );

  // When a phone keyboard opens the visual viewport gets short: shrink the pinned preview so it never covers the
  // field being typed in or fills the screen, and tell focused controls how far to scroll clear of it.
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    const el = stageRef.current;
    if (!vv || !el) return;
    const fit = () => {
      const short = vv.height < 600;
      el.dataset["short"] = short ? "true" : "false";
      el.style.setProperty("--kp-pvh", `${Math.round(vv.height * (short ? 0.2 : 0.46))}px`);
      el.parentElement?.style.setProperty(
        "--kp-clear",
        `${Math.round(el.getBoundingClientRect().height + 70)}px`,
      );
      // If the preview grew back and now sits over the field being edited, bring the field into the clear.
      const f = document.activeElement;
      if (f instanceof HTMLElement && f.matches("input, textarea") && f.closest(".kp-main")) {
        if (f.getBoundingClientRect().top < el.getBoundingClientRect().bottom)
          f.scrollIntoView({ block: "center" });
      }
    };
    fit();
    vv.addEventListener("resize", fit);
    return () => vv.removeEventListener("resize", fit);
  }, []);

  // Free decoded pixels when the component goes away.
  useEffect(
    () => () => {
      for (const p of photosRef.current) closePhoto(p?.source);
    },
    [],
  );

  const filled = photos.filter(Boolean).length;
  const shown = isFilter
    ? 1
    : family === "then-and-now"
      ? 2
      : family === "collage"
        ? Math.min(limits.max, filled + 1)
        : 1;
  const names = isFilter ? ["Photo"] : slotNames(family, shown);

  const spec: ArtSpec = useMemo(
    () => ({
      family,
      theme,
      headline,
      subhead,
      dogName: name,
      date,
      memory: note,
      size,
    }),
    [family, theme, headline, subhead, name, date, note, size],
  );
  const filterSpec: FilterSpec = useMemo(
    () => ({
      family,
      theme,
      title: headline || adventure.title,
      explainer: explainerFor(adventure.keepsake.explainer, adventure.objective),
      dogName: name,
      date,
      stamp: stampTitle(adventure.stamps),
      size,
      style: look,
    }),
    [family, theme, headline, adventure, name, date, size, look],
  );
  const lookPhotos = useMemo(
    () => photos.map((p) => (p ? applyPhotoEffect(p, effect) : p)),
    [photos, effect],
  );
  const ordered = useMemo(
    () => (family === "collage" ? lookPhotos.filter(Boolean) : lookPhotos.slice(0, limits.max)),
    [family, lookPhotos, limits.max],
  );

  // live preview
  useEffect(() => {
    const c = previewRef.current;
    if (!c) return;
    let live = true;
    let raf = 0;
    // Draw only once the self-hosted fonts are ready, so the preview matches the downloaded file.
    void ensureKeepsakeFonts().then(() => {
      if (!live) return;
      raf = requestAnimationFrame(() => {
        try {
          if (isFilter) drawFilterPreview(c, filterSpec, lookPhotos[0] ?? null);
          else drawPreview(c, spec, { photos: ordered });
        } catch {
          setStatus("Sorry, this browser couldn't draw the preview.");
        }
      });
    });
    return () => {
      live = false;
      cancelAnimationFrame(raf);
    };
  }, [spec, ordered, isFilter, filterSpec, lookPhotos]);

  const setSlot = useCallback(
    (i: number, next: PlacedPhoto | null) => {
      setPhotos((prev) => {
        const arr = prev.slice();
        const old = arr[i];
        if (old && old.source !== next?.source) closePhoto(old.source);
        if (family === "collage" && next === null) arr.splice(i, 1);
        else {
          while (arr.length <= i) arr.push(null);
          arr[i] = next;
        }
        return arr;
      });
    },
    [family],
  );

  const pick = (i: number, which: "camera" | "gallery") => {
    target.current = i;
    (which === "camera" ? cameraRef : galleryRef).current?.click();
  };

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const i = target.current;
    setStatus("Opening your photo…");
    try {
      const src = await loadPhotoFile(f);
      setSlot(family === "collage" ? Math.min(i, filled) : i, placed(src));
      setEffect("original");
      setActive(family === "collage" ? Math.min(i, filled) : i);
      setStatus("Photo added.");
    } catch (err) {
      setStatus(photoErrorMessage(err));
    }
  }

  const activeIdx = Math.min(active, Math.max(0, shown - 1));
  const activePhoto = photos[activeIdx] ?? null;
  const editorAspect = useMemo(() => {
    if (isFilter) {
      const r = filterPhotoSlot(filterSpec);
      return r.w / r.h;
    }
    const count = family === "collage" ? Math.max(1, filled) : 1;
    const s = photoSlots(spec, count)[
      family === "collage" ? Math.min(activeIdx, count - 1) : activeIdx
    ];
    return s ? s.w / s.h : 1;
  }, [spec, family, filled, activeIdx, isFilter, filterSpec]);

  async function build(): Promise<Blob | null> {
    setBusy(true);
    try {
      await ensureKeepsakeFonts();
      const b = isFilter
        ? await makeFilterBlob(filterSpec, lookPhotos[0] ?? null)
        : await makeArtworkBlob(spec, { photos: ordered });
      track("keepsake_created", { adventure: adventure.id });
      return b;
    } catch {
      setStatus("Sorry, this browser couldn't make the image. Try another browser.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  const outName = isFilter ? `paws-and-passage-filter-${look}-${size}.png` : fileName(family, size);

  async function onDownload() {
    const b = await build();
    if (!b) return;
    downloadBlob(b, outName);
    track("keepsake_downloaded", { kind: isFilter ? "filter" : "artwork" });
    setStatus("Saved to your device. Look in your downloads or photos.");
  }

  async function onShare() {
    const b = await build();
    if (!b) return;
    track("share_clicked", { kind: "keepsake" });
    const r = await shareBlob(b, outName, "");
    if (r === "shared") {
      track("share_completed", { kind: "keepsake" });
      setStatus("Opened your share options.");
    } else if (r === "cancelled") setStatus("Sharing cancelled. Nothing was sent.");
    else {
      downloadBlob(b, outName);
      setStatus(
        "This browser can't share images directly, so the picture was saved to your device instead. Nothing was posted anywhere.",
      );
    }
  }

  function makeAnother() {
    for (const p of photosRef.current) closePhoto(p?.source);
    setPhotos([]);
    setActive(0);
    setEffect("original");
    setStatus("Ready for a new photo.");
  }

  return (
    <div className="kp ed-scope">
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="kp-file"
        tabIndex={-1}
        aria-hidden="true"
        onChange={onFile}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        className="kp-file"
        tabIndex={-1}
        aria-hidden="true"
        onChange={onFile}
      />

      <fieldset className="kp-modes">
        <legend>What would you like to make?</legend>
        {(
          [
            ["filter", "Photo keepsake", "Your photo with a small caption"],
            ["card", "Illustrated keepsake", "Artwork with your photo"],
          ] as const
        ).map(([id, title, hint]) => (
          <label key={id} className={`kp-mode${mode === id ? " kp-mode-on" : ""}`}>
            <input
              type="radio"
              name="kp-mode"
              value={id}
              checked={mode === id}
              onChange={() => {
                setMode(id);
                setStatus("");
              }}
            />
            <span>
              <span className="kp-lab">
                {mode === id && <Check {...ICON} />}
                {title}
              </span>
              <small>{hint}</small>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="kp-stage" ref={stageRef}>
        <canvas
          ref={previewRef}
          className="kp-preview"
          style={
            {
              aspectRatio: `${ART_SIZES[size].width} / ${ART_SIZES[size].height}`,
              "--r": ART_SIZES[size].width / ART_SIZES[size].height,
            } as CSSProperties
          }
          role="img"
          aria-label={
            isFilter
              ? `Preview of the ${headline} photo keepsake for ${name || "your dog"}, ${filterStyleLabel(look)} look`
              : `Preview of the ${headline} keepsake for ${name || "your dog"}`
          }
        />
        <p className="pa-fine kp-stage-cap">Preview. The download matches it.</p>
      </div>

      <div className="kp-main">
        <section className="kp-step" aria-labelledby="kp-h-photo">
          <h3 id="kp-h-photo" className="kp-h">
            1. Photo
          </h3>
          <p className="pa-fine">
            {isFilter
              ? "Take a photo or choose one."
              : "Take a photo or choose one, or skip it for the illustrated version."}
          </p>
          <ul className="kp-slots">
            {names.map((n, i) => {
              const has = Boolean(photos[i]);
              return (
                <li key={n} className="kp-slot">
                  {names.length > 1 && (
                    <>
                      <strong>{n}</strong>
                      <span className="pa-fine">{has ? "Added" : "Not added yet"}</span>
                    </>
                  )}
                  <div className="kp-row">
                    <button
                      type="button"
                      className="pp-btn pp-btn-secondary"
                      onClick={() => pick(i, "camera")}
                    >
                      <Camera {...ICON} />
                      Take a photo
                    </button>
                    <button
                      type="button"
                      className="pp-btn pp-btn-secondary"
                      onClick={() => pick(i, "gallery")}
                    >
                      <ImageIcon {...ICON} />
                      Choose from photos
                    </button>
                    {has && (
                      <>
                        {names.length > 1 && (
                          <button
                            type="button"
                            className="pp-btn pp-btn-ghost"
                            onClick={() => setActive(i)}
                          >
                            <Move {...ICON} />
                            Reposition
                          </button>
                        )}
                        <button
                          type="button"
                          className="pp-btn pp-btn-ghost"
                          onClick={() => setSlot(i, null)}
                        >
                          <Trash2 {...ICON} />
                          Remove photo
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {activePhoto && (
          <details className="kp-step kp-adjust">
            <summary>
              <span className="kp-h">Position and zoom</span>
              <ChevronDown {...ICON} />
            </summary>
            <PhotoEditor
              photo={activePhoto}
              aspect={editorAspect}
              label={names[activeIdx] ?? "Photo"}
              onChange={(next) => setSlot(activeIdx, next)}
            />
          </details>
        )}

        {activePhoto && (
          <EffectPicker value={effect} source={activePhoto.source} onChange={setEffect} />
        )}

        <section className="kp-step" aria-labelledby="kp-h-words">
          <h3 id="kp-h-words" className="kp-h">
            2. Names and words
          </h3>
          <label className="pa-field">
            <span>Dog's name</span>
            <input
              className="kp-input"
              type="text"
              value={name}
              maxLength={60}
              autoComplete="off"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          {!isFilter && (
            <label className="pa-field">
              <span>A short memory (optional)</span>
              <textarea
                className="kp-input"
                rows={3}
                maxLength={MEMORY_MAX}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <span className="pa-fine" aria-live="polite">
                {note.length} of {MEMORY_MAX}
              </span>
            </label>
          )}
        </section>

        <section className="kp-step" aria-labelledby="kp-h-out">
          <h3 id="kp-h-out" className="kp-h">
            3. Format and save
          </h3>
          <fieldset className="kp-sizes">
            <legend>Format</legend>
            {SIZE_IDS.map((s) => (
              <label key={s} className={`kp-size${size === s ? " kp-size-on" : ""}`}>
                <input
                  type="radio"
                  name="kp-size"
                  value={s}
                  checked={size === s}
                  onChange={() => setSize(s)}
                />
                <span className="kp-size-text">
                  <span className="kp-lab">
                    {size === s && <Check {...ICON} />}
                    {ART_SIZES[s].label}
                  </span>
                  <small>{FORMAT_HINT[s]}</small>
                </span>
              </label>
            ))}
          </fieldset>
          {isFilter && (
            <div className="kp-row">
              <button
                type="button"
                className="pp-btn pp-btn-ghost"
                onClick={() =>
                  setLookIdx((i) => looks.indexOf(nextLook(theme, looks[i % looks.length]!)))
                }
              >
                <Shuffle {...ICON} />
                Try another look
              </button>
              <span className="pa-fine" aria-live="polite">
                Look {(lookIdx % looks.length) + 1} of {looks.length}: {filterStyleLabel(look)}
              </span>
            </div>
          )}
          <div className="kp-row kp-actions">
            <button
              type="button"
              className="pp-btn pp-btn-primary kp-download"
              disabled={busy}
              onClick={onDownload}
            >
              <Download {...ICON} />
              {busy ? "Making…" : "Download photo"}
            </button>
            <button
              type="button"
              className="pp-btn pp-btn-secondary"
              disabled={busy}
              onClick={onShare}
            >
              <Share2 {...ICON} />
              Share
            </button>
            <button type="button" className="pp-btn pp-btn-ghost" onClick={makeAnother}>
              Make another
            </button>
          </div>
          <p role="status" className="pa-fine kp-status">
            {status}
          </p>
          <p className="pa-fine">
            {busy
              ? "Making your image. The buttons are ready in a moment."
              : "Your photos stay on this device. They are never uploaded or synced."}
          </p>
        </section>
      </div>
    </div>
  );
}
