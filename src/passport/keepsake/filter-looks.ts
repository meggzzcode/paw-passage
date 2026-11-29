// The photo filter looks. Six small, calm overlays that leave the dog photo almost untouched: one compact badge or
// strip with the adventure name, one short explainer line and a tiny name and date stamp, plus a very small
// Paws & Passage mark in the bottom-right corner. The adventure's theme palette tints them lightly.
import type { Ctx } from "./render";
import { roundRectPath } from "./ornaments";
import { type PlacedPhoto } from "./photo";
import {
  FULL,
  alpha,
  brandMark,
  drawFilterPhoto,
  fHeavy,
  fMono,
  fRound,
  fRoundReg,
  fScript,
  label,
  labelUp,
  stampBadge,
  type FilterPrep,
  type Row,
  type Slot,
} from "./filter-kit";

export type FilterStyleId =
  | "caption-strip"
  | "corner-polaroid"
  | "camcorder-rec"
  | "ticket-corner"
  | "soft-badge"
  | "field-note";

export interface LookDef {
  /** Photo rectangle for this size, in canvas pixels. Always the whole canvas: the dog is the star. */
  photo(f: FilterPrep): Slot;
  draw(ctx: Ctx, f: FilterPrep, photo: PlacedPhoto | null | undefined): void;
}

function tilt(f: FilterPrep, v: number): number {
  return f.flip ? -v : v;
}

/** "Biscuit - 12 May 2026" as one small line, falling back to the name alone. */
function stampLine(f: FilterPrep): string {
  return f.date ? `${f.name}  ·  ${f.date}` : f.name;
}

/** Brand in the bottom-right corner, with the optional stamp badge sitting just above it. */
function corner(ctx: Ctx, f: FilterPrep, tone: "light" | "dark" = "light"): void {
  const br = brandMark(ctx, f, f.W - f.m, f.bottom - 48, "right", tone);
  stampBadge(ctx, f, f.W - f.m, 0, "right", { bottom: br.y - 8, maxW: 240 });
}

function row(
  text: string,
  font: Row["font"],
  size: number,
  color: string,
  lines = 1,
  min?: number,
): Row {
  return { text, font, size, color, lines, min: min ?? Math.max(12, Math.round(size * 0.6)) };
}

// ---------------------------------------------------------------- 1. caption strip

const captionStrip: LookDef = {
  photo: FULL,
  draw(ctx, f, photo) {
    const { p } = f;
    drawFilterPhoto(ctx, f, photo, FULL(f));
    labelUp(
      ctx,
      f,
      {
        kind: "title",
        alsoKinds: ["explainer", "chip"],
        shape: "round",
        fill: "rgba(24,20,32,0.6)",
        shadow: false,
        rows: [
          row(f.title, fRound, 50, "#ffffff", 1, 40),
          row(f.explainer, fRoundReg, 38, "rgba(255,255,255,0.96)", 2, 34),
          row(stampLine(f), fMono, 31, p.pa, 1, 28),
        ],
        x: f.m,
        y: 0,
        maxW: 700,
        textAlign: "left",
        padX: 32,
        padY: 18,
        deco: (c, w, h) => {
          c.fillStyle = p.a;
          roundRectPath(c, -w / 2 + 11, -h / 2 + 16, 5, h - 32, 2.5);
          c.fill();
        },
      },
      f.bottom,
    );
    corner(ctx, f);
  },
};

// ---------------------------------------------------------------- 2. small polaroid-style corner label

const cornerPolaroid: LookDef = {
  photo: FULL,
  draw(ctx, f, photo) {
    const { p } = f;
    drawFilterPhoto(ctx, f, photo, FULL(f));
    labelUp(
      ctx,
      f,
      {
        kind: "title",
        alsoKinds: ["explainer", "chip"],
        shape: "paper",
        fill: "#fffdf8",
        rows: [
          row(f.title, fScript, 58, p.aInk, 1, 48),
          row(f.explainer, fRoundReg, 36, p.ink, 2, 33),
          row(stampLine(f), fMono, 29, alpha(p.ink, 0.8), 1, 26),
        ],
        x: f.m,
        y: 0,
        maxW: 660,
        textAlign: "left",
        padX: 28,
        padY: 20,
        rot: tilt(f, -0.025),
      },
      f.bottom - 4,
    );
    corner(ctx, f);
  },
};

// ---------------------------------------------------------------- 3. film date stamp (id kept: camcorder-rec)

const camcorderRec: LookDef = {
  photo: FULL,
  draw(ctx, f, photo) {
    drawFilterPhoto(ctx, f, photo, FULL(f));
    const shade = "rgba(0,0,0,0.72)";
    // Plateless text with a soft outline, always at least 34px high at 1080 wide, and no camera-screen overlay.
    labelUp(
      ctx,
      f,
      {
        kind: "title",
        alsoKinds: ["explainer", "chip"],
        shape: "none",
        textOutline: shade,
        textAlign: "left",
        rows: [
          { ...row(f.title, fHeavy, 52, "#ffffff", 1, 42), upper: true },
          row(f.explainer, fRound, 38, "#ffffff", 2, 36),
          { ...row(stampLine(f), fMono, 33, "#ffc66b", 1, 30), upper: true },
        ],
        x: f.m + 4,
        y: 0,
        maxW: 700,
        padX: 0,
        padY: 0,
      },
      f.bottom - 4,
    );
    corner(ctx, f, "dark");
  },
};

// ---------------------------------------------------------------- 4. tiny ticket stub in the corner

const ticketCorner: LookDef = {
  photo: FULL,
  draw(ctx, f, photo) {
    const { p } = f;
    drawFilterPhoto(ctx, f, photo, FULL(f));
    const sq = f.size === "square";
    const tw = sq ? 640 : 720;
    const th = sq ? 204 : 224;
    const stub = sq ? 214 : 236;
    const tx = f.m;
    const ty = f.bottom - th - 4;
    label(ctx, f, {
      kind: "deco",
      shape: "ticket",
      fill: "#fffdf8",
      rows: [],
      x: tx,
      y: ty,
      maxW: tw,
      wide: true,
      padY: th / 2 - 8,
      deco: (c, w, h) => {
        c.save();
        c.strokeStyle = alpha(p.a, 0.8);
        c.lineWidth = 2;
        c.setLineDash([6, 6]);
        c.beginPath();
        c.moveTo(w / 2 - stub, -h / 2 + 10);
        c.lineTo(w / 2 - stub, h / 2 - 10);
        c.stroke();
        c.setLineDash([]);
        c.fillStyle = p.a;
        c.fillRect(-w / 2 + 20, -h / 2 + 12, 44, 5);
        c.restore();
      },
    });
    const lw = tw - stub - 60;
    label(ctx, f, {
      kind: "title",
      shape: "none",
      textAlign: "left",
      rows: [{ ...row(f.title, fHeavy, 43, p.aInk, 1, 38) }],
      x: tx + 30,
      y: ty + 26,
      maxW: lw,
      padX: 0,
      padY: 0,
    });
    label(ctx, f, {
      kind: "explainer",
      shape: "none",
      textAlign: "left",
      rows: [row(f.explainer, fRoundReg, 33, p.ink, 2, 31)],
      x: tx + 30,
      y: ty + (sq ? 78 : 84),
      maxW: lw,
      padX: 0,
      padY: 0,
    });
    label(ctx, f, {
      kind: "chip",
      shape: "none",
      rows: [
        row(f.name, fRound, 37, p.ink, 2, 32),
        ...(f.date ? [row(f.date, fMono, 28, alpha(p.ink, 0.85), 2, 26)] : []),
      ],
      x: tx + tw - stub / 2,
      y: ty + 40,
      maxW: stub - 24,
      align: "center",
      padX: 0,
      padY: 0,
    });
    corner(ctx, f);
  },
};

// ---------------------------------------------------------------- 5. soft rounded badge (top-left)

const softBadge: LookDef = {
  photo: FULL,
  draw(ctx, f, photo) {
    const { p } = f;
    drawFilterPhoto(ctx, f, photo, FULL(f));
    const t = label(ctx, f, {
      kind: "title",
      shape: "pill",
      fill: p.a,
      outline: "#ffffff",
      outlineW: 3,
      shadow: false,
      rows: [row(f.title, fRound, 46, p.onA, 1, 40)],
      x: f.m,
      y: f.top,
      maxW: 820,
      padX: 30,
      padY: 12,
    });
    const e = label(ctx, f, {
      kind: "explainer",
      shape: "pill",
      fill: "rgba(255,255,255,0.84)",
      shadow: false,
      rows: [row(f.explainer, fRoundReg, 37, p.deep, 2, 33)],
      x: f.m + 6,
      y: t.y + t.h + 10,
      maxW: 820,
      padX: 26,
      padY: 10,
    });
    label(ctx, f, {
      kind: "chip",
      shape: "pill",
      fill: alpha(p.deep, 0.55),
      shadow: false,
      rows: [row(stampLine(f), fMono, 30, "#ffffff", 1, 27)],
      x: f.m + 6,
      y: e.y + e.h + 10,
      maxW: 700,
      padX: 22,
      padY: 8,
    });
    corner(ctx, f);
  },
};

// ---------------------------------------------------------------- 6. small field note (top-right)

const fieldNote: LookDef = {
  photo: FULL,
  draw(ctx, f, photo) {
    const { p } = f;
    drawFilterPhoto(ctx, f, photo, FULL(f));
    label(ctx, f, {
      kind: "title",
      alsoKinds: ["explainer", "chip"],
      shape: "paper",
      fill: "#fffaf0",
      rows: [
        row(f.title, fScript, 60, p.aInk, 2, 50),
        row(f.explainer, fScript, 50, p.ink, 2, 46),
        row(stampLine(f), fMono, 29, alpha(p.ink, 0.8), 1, 26),
      ],
      x: f.W - f.m,
      y: f.top,
      maxW: f.size === "square" ? 600 : 660,
      align: "right",
      textAlign: "left",
      padX: 28,
      padY: 20,
      rot: tilt(f, 0.025),
      deco: (c, w, h) => {
        c.fillStyle = alpha(p.b, 0.85);
        c.fillRect(-w / 2 + 14, -h / 2 + 8, w - 28, 4);
      },
    });
    corner(ctx, f);
  },
};

export const LOOKS: Record<FilterStyleId, LookDef> = {
  "caption-strip": captionStrip,
  "corner-polaroid": cornerPolaroid,
  "camcorder-rec": camcorderRec,
  "ticket-corner": ticketCorner,
  "soft-badge": softBadge,
  "field-note": fieldNote,
};
