// Families 6-10, photo-first: seasonal frame, event ticket, then-and-now, collage, poster.
// The photograph is the picture (full-bleed, or in a tight grid). Everything else is a light overlay: a soft
// local scrim, delicate type, a little handwriting and a few vector details kept to margins and corners.
// Adventure personality comes from the theme (accent, symbols, short wording), never from a per-adventure canvas.
import { circle, type Ctx } from "./render";
import {
  W,
  barcode,
  inkOn,
  isDark,
  readable,
  softOn,
  type FamilyDef,
  type Prep,
  type Slot,
} from "./kit";
import {
  brandMark,
  displayFont,
  draw,
  drawUp,
  edgeFrame,
  finish,
  fullSlot,
  handFont,
  heightOf,
  layout,
  mix,
  noteStyle,
  paintPhoto,
  rgba,
  sansBold,
  sansFont,
  scrim,
  sentence,
  sparkleRule,
  textHalo,
  tiltedMotif,
  tintOf,
  whoLine,
  zoneOf,
  PAPER_WHITE,
  type TextStyle,
  type Tint,
} from "./kit-photo-first-b";
import {
  arrowBadge,
  bulbs,
  bunting,
  keyline,
  rosette,
  ruler,
  sparkle,
  sprockets,
  stampFrame,
  swash,
  ticketPath,
  twinkles,
} from "./ornaments-b";
import { motif } from "./ornaments";
import type { ThemeConfig } from "./themes";
import { clampPlacement, type PlacedPhoto } from "./photo";

const word = (p: Prep, k: string, d = "") => p.t.words[k] ?? d;
const cased = (p: Prep, s: string) => (p.t.upper ? s.toUpperCase() : s);
const WHITE = PAPER_WHITE;
const SOFT = "rgba(255,253,248,0.9)";

/** One line of a bottom-anchored caption stack. */
interface Row {
  text: string;
  style: TextStyle;
  /** Space above this row. */
  gap?: number;
}

/** Draws rows bottom-up so the last row ends at `bottom`. Returns the top of the stack. */
function stackUp(ctx: Ctx, rows: Row[], x: number, bottom: number): number {
  let y = bottom;
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i] as Row;
    if (!r.text) continue;
    y = drawUp(ctx, r.text, x, y, r.style) - (r.gap ?? 0);
  }
  return y;
}

function stackHeight(ctx: Ctx, rows: Row[]): number {
  let h = 0;
  for (const r of rows) if (r.text) h += heightOf(ctx, r.text, r.style) + (r.gap ?? 0);
  return h;
}

/** Brand mark baseline: inside the Story safe area, near the foot of the other formats. */
function brandY(p: Prep): number {
  return p.story ? zoneOf(p).bottom : p.H - 40;
}

const MOTIF_GREEN = ["leaf", "fern", "daisy", "tree", "wheat", "pumpkin", "apple", "reeds"];
const MOTIF_NIGHT = ["constellation", "moon", "star"];

// ====================================================================== seasonal-frame

type SeasonLook =
  | "rays"
  | "leaves"
  | "snow"
  | "blossom"
  | "sprigs"
  | "lantern"
  | "constellation"
  | "bokeh"
  | "ring"
  | "moon"
  | "stars"
  | "viewfinder"
  | "hearts";

/** Small per-theme details, so every season looks like its own thing on the same photograph. */
const SEASON_LOOK: Record<string, SeasonLook> = {
  sunrise: "rays",
  autumn: "leaves",
  winter: "snow",
  spring: "blossom",
  "botanical-plate": "sprigs",
  "lantern-woods": "lantern",
  "star-chart": "constellation",
  "golden-hour": "bokeh",
  "sundial-log": "ring",
  "moonlight-frame": "moon",
  "constellation-night": "stars",
  "window-safari-frame": "viewfinder",
  "partners-portrait": "hearts",
};

function lookOf(t: ThemeConfig): SeasonLook {
  const known = SEASON_LOOK[t.id];
  if (known) return known;
  if (t.motif === "snowflake") return "snow";
  if (MOTIF_NIGHT.includes(t.motif) || MOTIF_NIGHT.includes(t.motif2)) return "stars";
  if (t.motif === "sun") return "rays";
  if (t.motif === "heart") return "hearts";
  if (MOTIF_GREEN.includes(t.motif)) return "sprigs";
  return "bokeh";
}

const rand = (i: number, n: number) => {
  const v = Math.sin((i + n * 31) * 91.3 + 7.7) * 43758.5453;
  return v - Math.floor(v);
};

function seasonDecor(ctx: Ctx, t: ThemeConfig, k: Tint, p: Prep): void {
  const top = p.story ? 262 : 122;
  const look = lookOf(t);
  if (look !== "ring" && look !== "moon") {
    tiltedMotif(ctx, t, "motif", 118, top, 96, -0.28, k.a, k.b, 0.9);
    tiltedMotif(ctx, t, "motif2", W - 112, top, 70, 0.32, k.b, k.a, 0.82);
  }
  ctx.save();
  switch (look) {
    case "snow":
      ctx.fillStyle = WHITE;
      for (let i = 0; i < 34; i++) {
        const edge = i % 3;
        const x =
          edge === 0
            ? 20 + rand(i, 1) * 120
            : edge === 1
              ? W - 140 + rand(i, 2) * 120
              : 40 + rand(i, 3) * (W - 80);
        const y = edge === 2 ? 20 + rand(i, 4) * 220 : 40 + rand(i, 5) * (p.H - 120);
        ctx.globalAlpha = 0.35 + rand(i, 6) * 0.4;
        circle(ctx, x, y, 3 + rand(i, 7) * 6);
        ctx.fill();
      }
      break;
    case "stars":
      twinkles(ctx, 40, p.story ? 262 : 40, W - 80, 230, 11, 3, k.a, 0.85);
      twinkles(ctx, 30, 300, 80, p.H - 700, 4, 11, WHITE, 0.6);
      twinkles(ctx, W - 110, 300, 80, p.H - 700, 4, 17, WHITE, 0.6);
      break;
    case "constellation": {
      const ox = 60;
      const oy = (p.story ? 262 : 60) + 190;
      const pts: Array<[number, number]> = [
        [ox + 20, oy + 30],
        [ox + 130, oy - 20],
        [ox + 250, oy + 40],
        [ox + 360, oy - 10],
        [ox + 470, oy + 60],
      ];
      ctx.strokeStyle = k.a;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = k.a;
      for (const [x, y] of pts) {
        circle(ctx, x, y, 7);
        ctx.fill();
      }
      twinkles(ctx, W - 330, p.story ? 262 : 40, 260, 160, 5, 21, WHITE, 0.7);
      break;
    }
    case "moon": {
      const mx = W - 150;
      const my = top + 30;
      const g = ctx.createRadialGradient(mx, my, 10, mx, my, 150);
      g.addColorStop(0, "rgba(255,244,200,0.45)");
      g.addColorStop(1, "rgba(255,244,200,0)");
      ctx.fillStyle = g;
      ctx.fillRect(mx - 150, my - 150, 300, 300);
      ctx.globalAlpha = 0.95;
      tiltedMotif(ctx, t, "motif", mx, my, 96, 0.2, k.a, k.b, 0.95);
      twinkles(ctx, 40, p.story ? 262 : 40, W - 360, 200, 6, 9, WHITE, 0.75);
      break;
    }
    case "rays": {
      ctx.strokeStyle = k.a;
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.52 + i * 0.045);
        ctx.globalAlpha = 0.26 - i * 0.012;
        ctx.beginPath();
        ctx.moveTo(W - 40 + Math.cos(a) * 90, -10 + Math.sin(a) * 90);
        ctx.lineTo(W - 40 + Math.cos(a) * 560, -10 + Math.sin(a) * 560);
        ctx.stroke();
      }
      break;
    }
    case "bokeh":
      ctx.fillStyle = k.a;
      for (let i = 0; i < 9; i++) {
        const x = W - 60 - rand(i, 1) * 330;
        const y = 30 + rand(i, 2) * 200 + (p.story ? 230 : 0);
        ctx.globalAlpha = 0.12 + rand(i, 3) * 0.16;
        circle(ctx, x, y, 16 + rand(i, 4) * 44);
        ctx.fill();
      }
      for (let i = 0; i < 4; i++) {
        ctx.globalAlpha = 0.14 + rand(i, 8) * 0.12;
        circle(
          ctx,
          30 + rand(i, 5) * 70,
          380 + i * 190 + (p.story ? 150 : 0),
          20 + rand(i, 6) * 30,
        );
        ctx.fill();
      }
      break;
    case "ring": {
      const cx = W - 120;
      const cy = top + 30;
      ctx.strokeStyle = k.a;
      ctx.lineWidth = 2.5;
      for (const [r, al] of [
        [44, 0.9],
        [78, 0.6],
        [112, 0.35],
      ] as const) {
        ctx.globalAlpha = al;
        circle(ctx, cx, cy, r);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 3;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 112, cy + Math.sin(a) * 112);
        ctx.lineTo(cx + Math.cos(a) * 126, cy + Math.sin(a) * 126);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + 30, cy - 34);
      ctx.stroke();
      tiltedMotif(ctx, t, "motif", 118, top, 90, -0.2, k.a, k.b, 0.9);
      break;
    }
    case "leaves":
      for (let i = 0; i < 11; i++) {
        const left = i % 2 === 0;
        const x = left ? 30 + rand(i, 1) * 110 : W - 30 - rand(i, 2) * 110;
        const y = (p.story ? 360 : 200) + rand(i, 3) * (p.H * (p.story ? 0.42 : 0.4));
        tiltedMotif(ctx, t, "motif", x, y, 34 + rand(i, 4) * 36, rand(i, 5) * 6, k.a, k.b, 0.7);
      }
      break;
    case "blossom":
      for (let i = 0; i < 16; i++) {
        const x = 40 + rand(i, 1) * (W - 80);
        const y = (p.story ? 262 : 50) + rand(i, 2) * 230;
        ctx.fillStyle = i % 3 ? k.b : WHITE;
        ctx.globalAlpha = 0.55 + rand(i, 3) * 0.35;
        circle(ctx, x, y, 5 + rand(i, 4) * 10);
        ctx.fill();
      }
      break;
    case "lantern":
      for (let i = 0; i < 6; i++) {
        const x = i < 3 ? 40 + rand(i, 1) * 140 : W - 40 - rand(i, 2) * 140;
        const y = 340 + rand(i, 3) * (p.H * 0.45);
        const g = ctx.createRadialGradient(x, y, 0, x, y, 46);
        g.addColorStop(0, "rgba(255,214,120,0.55)");
        g.addColorStop(1, "rgba(255,214,120,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - 46, y - 46, 92, 92);
      }
      break;
    case "viewfinder":
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.moveTo(W / 2 - 40, p.H * 0.42);
      ctx.lineTo(W / 2 + 40, p.H * 0.42);
      ctx.stroke();
      ctx.fillStyle = "#e5483b";
      ctx.globalAlpha = 0.9;
      circle(ctx, 92, top + 26, 10);
      ctx.fill();
      break;
    case "hearts":
      for (let i = 0; i < 8; i++) {
        const x = 50 + rand(i, 1) * (W - 100);
        const y = (p.story ? 262 : 50) + rand(i, 2) * 240;
        tiltedMotif(
          ctx,
          t,
          "motif",
          x,
          y,
          26 + rand(i, 3) * 30,
          (rand(i, 4) - 0.5) * 0.8,
          k.b,
          k.a,
          0.75,
        );
      }
      break;
    case "sprigs":
      for (let i = 0; i < 4; i++) {
        const y = (p.story ? 520 : 300) + i * ((p.H - (p.story ? 1100 : 760)) / 3);
        tiltedMotif(ctx, t, "motif", 52, y, 44, -0.5 + i * 0.25, k.a, k.b, 0.55);
        tiltedMotif(ctx, t, "motif", W - 52, y + 70, 44, 0.5 - i * 0.25, k.a, k.b, 0.55);
      }
      break;
  }
  ctx.restore();
}

export const seasonalFrame: FamilyDef = {
  slots(p) {
    return [fullSlot(p)];
  },
  draw(ctx, p, photos, slots) {
    const { t, H } = p;
    const k = tintOf(t);
    const s = slots[0] as Slot;
    const z = zoneOf(p);
    const sq = p.spec.size === "square";
    paintPhoto(ctx, t, s, photos[0], 0);
    finish(ctx, s, k.deep, 0.12, ["sun", "lantern"].includes(t.motif) ? k.a : undefined);
    // a gentle seasonal wash: deep tone for night themes, the second accent for light ones
    ctx.save();
    ctx.globalAlpha = isDark(t.palette.bg) ? 0.07 : 0.04;
    ctx.fillStyle = isDark(t.palette.bg) ? t.palette.bg : t.palette.accent2;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    const w = 800;
    // Left-aligned, handwriting-led caption inside a slim paper mat: the one family that is literally a frame.
    const cx = z.left;
    const handText = sq && p.sub ? p.sub : sentence(word(p, "kicker"));
    const rows: Row[] = [
      {
        text: handText,
        style: {
          w,
          lines: 1,
          size: sq ? 54 : 60,
          min: 44,
          font: handFont,
          color: WHITE,
          align: "left",
          shadow: 14,
        },
      },
      {
        text: p.head,
        style: {
          w: 900,
          lines: 2,
          size: p.story ? 92 : sq ? 72 : 80,
          min: 52,
          font: handFont,
          color: WHITE,
          align: "left",
          lh: 1.06,
          shadow: 18,
        },
      },
      {
        text: !sq ? p.sub : "",
        gap: 6,
        style: {
          w,
          lines: 1,
          size: 36,
          min: 34,
          wrap: 2,
          font: sansFont,
          color: SOFT,
          align: "left",
          shadow: 14,
        },
      },
      {
        text: whoLine(p.name, p.date),
        gap: 8,
        style: {
          w: 900,
          lines: 1,
          size: 38,
          min: 34,
          wrap: 2,
          font: sansBold,
          color: WHITE,
          align: "left",
          shadow: 14,
        },
      },
      {
        text: p.memory,
        gap: 14,
        style: noteStyle(ctx, p.memory, 820, 2, WHITE, "left", 48),
      },
    ];
    const by = brandY(p);
    const bottom = by - 44;
    const ruleH = 34;
    const h = stackHeight(ctx, rows) + ruleH;
    scrim(
      ctx,
      0,
      Math.max(0, bottom - h - 170),
      W,
      H - Math.max(0, bottom - h - 170),
      "bottom",
      k.deep,
      0.46,
    );
    scrim(ctx, 0, 0, W, 260, "top", k.deep, 0.14);
    // a feathered patch behind the caption, darker when the photo there is bright (cream or snowy fur)
    textHalo(ctx, photos[0], s, 40, bottom - h - 70, W - 80, h + 110, k.deep);
    seasonDecor(ctx, t, k, p);
    // slim paper mat on all four sides (the photograph stays about 95 percent of the piece)
    ctx.save();
    ctx.strokeStyle = t.palette.card;
    ctx.globalAlpha = 0.96;
    ctx.lineWidth = 56;
    ctx.strokeRect(0, 0, W, H);
    ctx.restore();
    // top-down in the same order, with the rule between the title block and the name line
    const first = rows.slice(0, 3);
    const last = rows.slice(3);
    const lastTop = stackUp(ctx, last, cx, bottom);
    sparkleRule(ctx, cx + 65, lastTop - 20, 130, k.a, 0.9);
    stackUp(ctx, first, cx, lastTop - ruleH);
    brandMark(ctx, W / 2, by, "center");
  },
};

// ====================================================================== event-ticket

/** Story is a full-width ticket with larger type: a small stub reads as a caption on a phone screen. */
function ticketScale(p: Prep): number {
  return p.story ? 1.4 : 1;
}

function ticketSize(p: Prep): { w: number; h: number } {
  const f = ticketScale(p);
  return p.spec.size === "square" ? { w: 540, h: 188 } : { w: 580 * f, h: 196 * f };
}

function awning(ctx: Ctx, t: ThemeConfig): void {
  const n = 12;
  const sw = W / n;
  ctx.save();
  ctx.globalAlpha = 0.92;
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = i % 2 ? t.palette.card : t.palette.accent;
    ctx.fillRect(i * sw, 0, sw + 1, 40);
    ctx.beginPath();
    ctx.arc(i * sw + sw / 2, 40, sw / 2, 0, Math.PI);
    ctx.fill();
  }
  ctx.restore();
}

function ticketDecor(ctx: Ctx, t: ThemeConfig, k: Tint, p: Prep): void {
  const H = p.H;
  if (t.frame === "filmstrip") {
    sprockets(ctx, 20, 50, H - 50, 20, 28, 56, WHITE, 0.5);
    sprockets(ctx, W - 40, 50, H - 50, 20, 28, 56, WHITE, 0.5);
  } else if (t.frame === "marquee") {
    bulbs(ctx, 70, 40, W - 70, 40, 17, 8, k.b, 0.9);
    bulbs(ctx, 70, H - 40, W - 70, H - 40, 17, 8, k.a, 0.9);
  } else if (t.pattern === "stripes" && t.frame === "none") {
    awning(ctx, t);
  } else if (t.pattern === "dots") {
    twinkles(ctx, 40, 40, W - 80, 160, 7, 9, k.b, 0.8);
  }
  if (t.frame !== "filmstrip" && t.frame !== "marquee" && t.frame !== "none")
    edgeFrame(ctx, t, 32, 32, W - 64, H - 64, k.a, 0.5);
  const top = p.story ? 268 : 120;
  tiltedMotif(ctx, t, "motif", W - 110, top, 76, 0.3, k.a, k.b, 0.85);
  if (t.variant === "pass") {
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = k.a;
    ctx.fillRect(W / 2 - 22, 0, 44, p.story ? 190 : 120);
    ctx.fillStyle = k.deep;
    circle(ctx, W / 2, p.story ? 190 : 120, 13);
    ctx.fill();
    ctx.restore();
  }
}

export const eventTicket: FamilyDef = {
  slots(p) {
    return [fullSlot(p)];
  },
  draw(ctx, p, photos, slots) {
    const { t, H } = p;
    const c = t.palette;
    const k = tintOf(t);
    const s = slots[0] as Slot;
    const z = zoneOf(p);
    const sq = p.spec.size === "square";
    paintPhoto(ctx, t, s, photos[0], 0);
    finish(ctx, s, k.deep, 0.22);

    const tk = ticketSize(p);
    const f = ticketScale(p);
    const stubX = tk.w - 172 * f;
    const mw = stubX - 52 * f;
    const ink = inkOn(c.card, t);
    const mute = readable(c.card, c.accent, c.ink, softOn(c.card, t));
    // every ticket line shrinks first, then wraps; the ticket grows a little for each extra line
    const evSt: TextStyle = {
      w: mw,
      lines: 1,
      size: 26 * f,
      min: 22 * f,
      wrap: 2,
      font: sansBold,
      color: mute,
    };
    const nameSt: TextStyle = {
      w: mw,
      lines: 1,
      size: (sq ? 54 : 58) * f,
      min: 34 * f,
      wrap: 2,
      font: displayFont(800),
      color: ink,
      lh: 1.08,
    };
    const headSt: TextStyle = {
      w: mw,
      lines: 1,
      size: 34 * f,
      min: 30 * f,
      wrap: 2,
      font: sansFont,
      color: ink,
    };
    const dateSt: TextStyle = {
      w: mw,
      lines: 1,
      size: 28 * f,
      min: 22 * f,
      font: sansBold,
      color: mute,
    };
    // abbreviated month on the stub so "NIGHT OF \u00b7 Nov 2026" never wraps onto a second line
    const shortDate = p.date.replace(/^([A-Za-z]{3})[A-Za-z]+/, "$1");
    const dateText = p.date ? `${word(p, "date", "DATE")} \u00b7 ${shortDate}` : "";
    const evText = word(p, "event", "ADMIT ONE");
    const nameText = cased(p, p.name);
    for (const [txt, st] of [
      [evText, evSt],
      [nameText, nameSt],
      [p.head, headSt],
      [dateText, dateSt],
    ] as const) {
      if (!txt) continue;
      const L = layout(ctx, txt, st);
      tk.h += (L.lines.length - 1) * L.lh;
    }
    const by = brandY(p);
    const tx = 52;
    // the stub hugs the foot of the frame, clear of the muzzle: lower than the brand line, which sits beside it
    const ty = by - (p.story ? 34 : 6) - tk.h;

    // handwriting above the ticket
    const noteW = p.story ? 900 : 760;
    const rows: Row[] = [
      {
        // priority: ticket, then the note, then the handwritten subhead (only when nothing else competes)
        text: p.story && !p.memory ? p.sub : "",
        style: {
          w: noteW,
          lines: 1,
          size: p.story ? 66 : 58,
          min: 44,
          font: handFont,
          color: k.a,
          align: "left",
          shadow: 14,
        },
      },
      {
        text: p.memory,
        gap: 6,
        style: noteStyle(ctx, p.memory, noteW, 2, WHITE, "left", p.story ? 54 : 46),
      },
    ];
    const noteBottom = ty - 26;
    const noteH = stackHeight(ctx, rows);
    const sTop = Math.max(0, Math.min(noteBottom - noteH, ty) - 120);
    scrim(ctx, 0, sTop, W, H - sTop, "bottom", k.deep, 0.5);
    scrim(ctx, 0, 0, W, 240, "top", k.deep, 0.2);
    if (noteH > 0)
      textHalo(ctx, photos[0], s, tx - 20, noteBottom - noteH - 30, 840, noteH + 60, k.deep);
    ticketDecor(ctx, t, k, p);
    stackUp(ctx, rows, tx + 4, noteBottom);

    // the ticket: a small paper stub with a tinted tear-off end
    ctx.save();
    ctx.translate(tx + tk.w / 2, ty + tk.h / 2);
    ctx.rotate(-0.032);
    ctx.translate(-(tx + tk.w / 2), -(ty + tk.h / 2));
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ticketPath(ctx, tx + 6, ty + 10, tk.w, tk.h, 20, stubX, 22);
    ctx.fill();
    ctx.fillStyle = c.card;
    ticketPath(ctx, tx, ty, tk.w, tk.h, 20, stubX, 22);
    ctx.fill();
    ctx.save();
    ticketPath(ctx, tx, ty, tk.w, tk.h, 20, stubX, 22);
    ctx.clip();
    ctx.fillStyle = c.accent;
    ctx.fillRect(tx + stubX, ty, tk.w - stubX, tk.h);
    ctx.fillStyle = c.accent2;
    ctx.fillRect(tx, ty, 12, tk.h);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = rgba(c.card, 0.9);
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 9]);
    ctx.beginPath();
    ctx.moveTo(tx + stubX, ty + 30);
    ctx.lineTo(tx + stubX, ty + tk.h - 30);
    ctx.stroke();
    ctx.restore();

    const mx = tx + 32 * f;
    let y = ty + 16 * f;
    y = draw(ctx, evText, mx, y, evSt);
    y = draw(ctx, nameText, mx, y - 2, nameSt);
    y = draw(ctx, p.head, mx, y, headSt);
    if (dateText) draw(ctx, dateText, mx, y + 2, dateSt);
    // the tear-off end
    const sx = tx + stubX + 22 * f;
    const sw = tk.w - stubX - 44 * f;
    const onAcc = inkOn(c.accent, t);
    draw(ctx, word(p, "admit", "ADMIT ONE").replace(/-/g, " "), sx + sw / 2, ty + 26 * f, {
      w: sw,
      lines: 3,
      size: 26 * f,
      min: 18 * f,
      font: displayFont(800),
      color: onAcc,
      align: "center",
      lh: 1.08,
    });
    barcode(ctx, sx + 6, ty + tk.h - 62 * f, sw - 12, 36 * f, p.name + p.head, onAcc);
    ctx.restore();

    brandMark(ctx, W - 56, by, "right");
  },
};

// ====================================================================== then-and-now

// base strip heights include a thin line at the foot for the brand mark, so it never sits on a photograph
const STRIP_BASE = { story: 150, portrait: 140, square: 144 } as const;

/** Rough line count of the handwritten note, so caption strips can be sized from the text alone. */
function noteLines(m: string): number {
  return m ? (m.length <= 48 ? 1 : m.length <= 96 ? 2 : 3) : 0;
}

/** Which optional handwritten lines the then-and-now strip carries: both when stacked, one when side by side. */
function thenNowNotes(p: Prep): { sub: boolean; memory: boolean } {
  const sq = p.spec.size === "square";
  // a short subhead only, and never next to the customer's own note: the two photographs carry the piece
  return {
    sub: Boolean(p.sub) && p.sub.length <= 40 && !p.memory && !sq,
    memory: Boolean(p.memory),
  };
}

/** Strip height from the text alone (geometry has no canvas): title and name, plus the notes. */
function thenNowStrip(p: Prep): number {
  const size = p.spec.size;
  const n = thenNowNotes(p);
  return (
    STRIP_BASE[size] +
    (whoLine(p.name, p.date).length > 40 ? 44 : 0) +
    (n.sub ? (p.sub.length > 52 ? 100 : 50) : 0) +
    (n.memory ? noteLines(p.memory) * 50 + 10 : 0)
  );
}

/**
 * Wide, short frames cover-crop a portrait photo from its middle and cut the head off. Until the person has moved the
 * photo themselves, show it from the top (head in frame); their own pan is always respected.
 */
function headBiased(
  photo: PlacedPhoto | null | undefined,
  s: Slot,
): PlacedPhoto | null | undefined {
  if (!photo || photo.panY !== 0 || s.w <= s.h * 0.9) return photo;
  return { ...photo, panY: -0.4 };
}

export const thenAndNow: FamilyDef = {
  slots(p) {
    const strip = thenNowStrip(p);
    if (p.spec.size === "square") {
      const h = 1080 - strip;
      return [
        { x: 0, y: 0, w: 534, h },
        { x: 546, y: 0, w: 534, h },
      ];
    }
    const each = Math.floor((p.H - strip) / 2);
    return [
      { x: 0, y: 0, w: W, h: each },
      { x: 0, y: each + strip, w: W, h: p.H - each - strip },
    ];
  },
  draw(ctx, p, photos, slots) {
    const { t, H } = p;
    const c = t.palette;
    const k = tintOf(t);
    const a = slots[0] as Slot;
    const b = slots[1] as Slot;
    const sq = p.spec.size === "square";
    const z = zoneOf(p);
    ctx.fillStyle = c.bg;
    ctx.fillRect(0, 0, W, H);
    paintPhoto(ctx, t, a, headBiased(photos[0], a), 0);
    paintPhoto(ctx, t, b, headBiased(photos[1], b), 1);
    finish(ctx, a, k.deep, 0.18);
    finish(ctx, b, k.deep, 0.18);

    // the caption strip sits exactly on the seam between the photographs; every line of text lives on it
    const sy = a.y + a.h;
    const sh = sq ? H - a.h : b.y - sy;
    const ink = inkOn(c.bg, t);
    const cx = W / 2;
    if (sq) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = c.accent2;
      ctx.fillRect(a.w, 0, 12, a.h);
      ctx.restore();
    }
    const notes = thenNowNotes(p);
    const accentInk = readable(c.bg, c.accent, softOn(c.bg, t), ink);
    const rows: Row[] = [
      {
        text: p.head,
        style: {
          w: 940,
          lines: 1,
          size: p.story ? 48 : 46,
          min: 34,
          wrap: 2,
          font: displayFont(700),
          color: ink,
          align: "center",
        },
      },
      {
        text: whoLine(p.name, p.date),
        gap: 2,
        style: {
          w: 900,
          lines: 1,
          size: 34,
          min: 34,
          wrap: 2,
          font: sansBold,
          color: accentInk,
          align: "center",
        },
      },
      {
        text: notes.sub ? p.sub : "",
        gap: 4,
        style: {
          w: 900,
          lines: 1,
          size: 50,
          min: 44,
          wrap: 2,
          font: handFont,
          color: accentInk,
          align: "center",
        },
      },
      {
        text: notes.memory ? p.memory : "",
        gap: 4,
        style: {
          ...noteStyle(ctx, p.memory, 900, noteLines(p.memory) + 1, ink, "center", 46),
          shadow: 0,
        },
      },
    ];
    const hh = stackHeight(ctx, rows);
    stackUp(ctx, rows, cx, sy + sh - Math.max(8, (sh - hh) / 2) - 12);
    brandMark(ctx, cx, sy + sh - 8, "center", rgba(ink, 0.62));

    // labels: small handwriting with a swash, in the outer corners of each photograph
    const label = (text: string, s: Slot, atBottom: boolean) => {
      const y0 = atBottom ? s.y + s.h - 200 : s.y;
      scrim(ctx, s.x, y0, s.w, 200, atBottom ? "bottom" : "top", k.deep, 0.4);
      const ty = atBottom ? s.y + s.h - 118 : s.y + 24;
      draw(ctx, text, s.x + 40, ty, {
        w: 420,
        lines: 1,
        size: 80,
        min: 60,
        font: handFont,
        color: WHITE,
        shadow: 16,
        rot: -0.03,
      });
      swash(ctx, s.x + 42, s.x + 40 + Math.min(260, 120 + text.length * 22), ty + 88, k.a, 0.95, 5);
    };
    const thenWord = sentence(word(p, "then", "then"));
    const nowWord = sentence(word(p, "now", "now"));
    if (sq) {
      label(thenWord, a, false);
      label(nowWord, b, false);
      arrowBadge(ctx, a.w + 6, a.h / 2, 32, false, c.accent, inkOn(c.accent, t));
    } else {
      label(thenWord, a, true);
      label(nowWord, b, false);
    }
  },
};

// ====================================================================== collage

const SEASONS = [
  { name: "spring", motif: "leaf" as const, color: "#8fd18f" },
  { name: "summer", motif: "sun" as const, color: "#f6d45a" },
  { name: "autumn", motif: "pumpkin" as const, color: "#f0a04a" },
  { name: "winter", motif: "snowflake" as const, color: "#bfe3ff" },
];

function gutterOf(p: Prep): number {
  return p.t.variant === "quad" || p.t.frame === "bold" ? 14 : 10;
}

/** Height of the slim paper caption strip that sits between the photographs (collages of two or more). */
function captionHeight(p: Prep): number {
  const n = noteLines(p.memory);
  return (
    (p.story ? 176 : p.spec.size === "square" ? 150 : 156) +
    (whoLine(p.name, p.date).length > 40 ? 44 : 0) +
    (p.sub ? (p.sub.length > 52 ? 100 : 50) : 0) +
    (n ? n * 50 + 10 : 0)
  );
}

interface Grid {
  tiles: Slot[];
  /** Paper strip for the caption; null for a single full-bleed photograph (the caption overlays it). */
  strip: { y: number; h: number } | null;
}

function grid(p: Prep, n: number): Grid {
  const H = p.H;
  const g = gutterOf(p);
  const sq = p.spec.size === "square";
  const half = (v: number) => (v - g) / 2;
  if (n <= 1) return { tiles: [{ x: 0, y: 0, w: W, h: H }], strip: null };
  const cap = captionHeight(p);
  if (sq) {
    const ah = H - cap;
    const strip = { y: ah, h: cap };
    if (n === 2)
      return {
        strip,
        tiles: [
          { x: 0, y: 0, w: half(W), h: ah },
          { x: half(W) + g, y: 0, w: half(W), h: ah },
        ],
      };
    if (n === 3) {
      const lw = Math.round(W * 0.6);
      const rw = W - lw - g;
      return {
        strip,
        tiles: [
          { x: 0, y: 0, w: lw, h: ah },
          { x: lw + g, y: 0, w: rw, h: half(ah) },
          { x: lw + g, y: half(ah) + g, w: rw, h: half(ah) },
        ],
      };
    }
    return {
      strip,
      tiles: [0, 1, 2, 3].map((i) => ({
        x: (i % 2) * (half(W) + g),
        y: Math.floor(i / 2) * (half(ah) + g),
        w: half(W),
        h: half(ah),
      })),
    };
  }
  // tall formats: the strip sits between two rows, so the caption stays in the middle of the piece
  const avail = H - cap;
  if (n === 2) {
    const r = Math.floor(avail / 2);
    return {
      strip: { y: r, h: cap },
      tiles: [
        { x: 0, y: 0, w: W, h: r },
        { x: 0, y: r + cap, w: W, h: avail - r },
      ],
    };
  }
  const r1 = n === 3 ? Math.round(avail * (p.story ? 0.5 : 0.54)) : Math.floor(avail / 2);
  const r2 = avail - r1;
  const strip = { y: r1, h: cap };
  const top: Slot[] =
    n === 3
      ? [{ x: 0, y: 0, w: W, h: r1 }]
      : [
          { x: 0, y: 0, w: half(W), h: r1 },
          { x: half(W) + g, y: 0, w: half(W), h: r1 },
        ];
  const bottom: Slot[] = [
    { x: 0, y: r1 + cap, w: half(W), h: r2 },
    { x: half(W) + g, y: r1 + cap, w: half(W), h: r2 },
  ];
  return { strip, tiles: [...top, ...bottom] };
}

export const collage: FamilyDef = {
  slots(p, count) {
    // one photo is shown as a strip of three crops of it, so the piece is honestly a collage
    const n = p.t.variant === "quad" ? 4 : count <= 1 ? 3 : Math.min(4, count);
    const inset = p.t.variant === "stamps" ? 16 : 0;
    return grid(p, n).tiles.map((s) => ({
      x: s.x + inset,
      y: s.y + inset,
      w: s.w - inset * 2,
      h: s.h - inset * 2,
    }));
  },
  draw(ctx, p, photosIn, slots) {
    const { t, H } = p;
    const c = t.palette;
    const k = tintOf(t);
    const v = t.variant ?? "";
    const z = zoneOf(p);
    const cx = W / 2;
    const real = photosIn.filter(Boolean) as PlacedPhoto[];
    const photos: readonly (PlacedPhoto | null | undefined)[] =
      real.length === 1
        ? [
            real[0],
            clampPlacement({
              ...(real[0] as PlacedPhoto),
              zoom: (real[0] as PlacedPhoto).zoom * 1.5,
              panX: 0.35,
              panY: 0.25,
            }),
            clampPlacement({
              ...(real[0] as PlacedPhoto),
              zoom: (real[0] as PlacedPhoto).zoom * 1.5,
              panX: -0.2,
              panY: -0.1,
            }),
            clampPlacement({
              ...(real[0] as PlacedPhoto),
              zoom: (real[0] as PlacedPhoto).zoom * 2.0,
              panX: 0,
              panY: 0,
            }),
          ]
        : photosIn;
    // ground shows only in the thin gutters
    ctx.fillStyle = c.bg;
    ctx.fillRect(0, 0, W, H);
    if (v === "" && t.frame === "bold") {
      ctx.fillStyle = rgba(c.ink, 0.1);
      for (let y = 8; y < H; y += 22)
        for (let x = (y / 22) % 2 ? 19 : 8; x < W; x += 22) {
          circle(ctx, x, y, 3.2);
          ctx.fill();
        }
    }
    slots.forEach((s, i) => {
      if (v === "stamps") {
        // a small paper stamp edge: white margin with punched holes
        const px = s.x - 16;
        const py = s.y - 16;
        const pw = s.w + 32;
        const ph = s.h + 32;
        ctx.fillStyle = "#fffdf7";
        ctx.fillRect(px, py, pw, ph);
        ctx.fillStyle = c.bg;
        for (let x = px + 12; x < px + pw; x += 26) {
          circle(ctx, x, py, 7);
          ctx.fill();
          circle(ctx, x, py + ph, 7);
          ctx.fill();
        }
        for (let y = py + 12; y < py + ph; y += 26) {
          circle(ctx, px, y, 7);
          ctx.fill();
          circle(ctx, px + pw, y, 7);
          ctx.fill();
        }
      }
      paintPhoto(ctx, t, s, photos[i], i);
      finish(ctx, s, k.deep, 0.14);
    });

    const first = slots[0] as Slot;
    // per-variant details, kept to the corners of the tiles
    if (v === "map") {
      ctx.save();
      ctx.strokeStyle = WHITE;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.setLineDash([2, 16]);
      ctx.beginPath();
      slots.forEach((s, i) => {
        const px = s.x + 50;
        const py = s.y + 64;
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
      slots.forEach((s) => motif(ctx, "pin", s.x + 50, s.y + 54, 62, k.a, WHITE));
    } else if (v === "swatch") {
      slots.forEach((s, i) => {
        [c.accent, c.accent2, mix(c.ink, c.bg, 0.2)].forEach((col, j) => {
          ctx.save();
          ctx.fillStyle = WHITE;
          circle(ctx, s.x + 40 + j * 34, s.y + 40 + (i === 0 && p.story ? 0 : 0), 15);
          ctx.fill();
          ctx.fillStyle = col;
          circle(ctx, s.x + 40 + j * 34, s.y + 40, 12);
          ctx.fill();
          ctx.restore();
        });
      });
    } else if (v === "quad") {
      slots.forEach((s, i) => {
        const se = SEASONS[i % 4] as (typeof SEASONS)[number];
        scrim(ctx, s.x, s.y, s.w, 170, "top", k.deep, 0.34);
        motif(ctx, se.motif, s.x + 62, s.y + 62, 54, se.color, WHITE);
        draw(ctx, se.name, s.x + 104, s.y + 28, {
          w: s.w - 130,
          lines: 1,
          size: 56,
          min: 44,
          font: handFont,
          color: WHITE,
          shadow: 12,
        });
      });
    } else if (v === "comic" || (v === "" && t.frame === "bold")) {
      ctx.save();
      ctx.translate(first.x + 40, first.y + 40);
      ctx.rotate(-0.025);
      const lw = Math.min(first.w - 120, 440);
      ctx.fillStyle = c.bg;
      ctx.fillRect(0, 0, lw, 64);
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, lw, 64);
      draw(ctx, word(p, "kicker", "THE ADVENTURE ISSUE"), 18, 8, {
        w: lw - 36,
        lines: 1,
        size: 34,
        min: 28,
        font: displayFont(800),
        color: c.ink,
      });
      ctx.restore();
    } else if (v === "stamps") {
      ctx.save();
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = 3;
      const last = slots[slots.length - 1] as Slot;
      circle(ctx, last.x + last.w - 70, last.y + 70, 40);
      ctx.stroke();
      circle(ctx, last.x + last.w - 70, last.y + 70, 32);
      ctx.stroke();
      ctx.restore();
      sparkle(ctx, first.x + 56, first.y + 56, 16, WHITE, 0.9);
    } else if (t.frame === "double") {
      edgeFrame(ctx, t, 28, 28, W - 56, H - 56, k.a, 0.65);
    } else {
      // default: a few twinkles in the outer top-right corner; the kicker lives in the caption, never on a face
      twinkles(ctx, W - 150, 34, 110, 90, 3, 8, WHITE, 0.8);
    }

    // caption: on the paper strip between the photographs, or over a soft scrim for a single photograph
    const by = brandY(p);
    const G = grid(p, slots.length);
    const headSt: TextStyle = {
      w: 940,
      lines: 1,
      size: p.story ? 56 : 52,
      min: 34,
      wrap: 2,
      font: displayFont(700),
      color: inkOn(c.bg, t),
      align: "center",
    };
    const whoSt: TextStyle = {
      w: 900,
      lines: 1,
      size: 36,
      min: 34,
      wrap: 2,
      font: sansBold,
      color: readable(c.bg, c.accent, softOn(c.bg, t), c.ink),
      align: "center",
    };
    if (G.strip) {
      const noteSt = noteStyle(ctx, p.memory, 900, noteLines(p.memory) + 1, c.ink, "center", 46);
      const rows: Row[] = [
        { text: p.head, style: headSt },
        { text: whoLine(p.name, p.date), gap: 2, style: whoSt },
        {
          text: p.sub,
          gap: 4,
          style: {
            w: 900,
            lines: 1,
            size: 50,
            min: 44,
            wrap: 2,
            font: handFont,
            color: readable(c.bg, c.accent, c.ink),
            align: "center",
          },
        },
        { text: p.memory, gap: 4, style: { ...noteSt, shadow: 0 } },
      ];
      const h = stackHeight(ctx, rows);
      // the brand mark lives on the paper strip, never over a photograph; the text stack sits just above it
      stackUp(ctx, rows, cx, G.strip.y + G.strip.h - 36);
      brandMark(ctx, cx, G.strip.y + G.strip.h - 10, "center", rgba(inkOn(c.bg, t), 0.62));
    } else {
      const bottom = by - 40;
      const rows: Row[] = [
        {
          text:
            v === "" && t.frame !== "bold" && t.frame !== "double"
              ? sentence(word(p, "kicker", "Favorite moments"))
              : "",
          style: {
            w: 700,
            lines: 1,
            size: 54,
            min: 44,
            font: handFont,
            color: k.a,
            align: "center",
            shadow: 14,
          },
        },
        {
          text: p.head,
          style: {
            ...headSt,
            color: WHITE,
            size: p.story ? 72 : 62,
            lines: 2,
            lh: 1.06,
            shadow: 18,
          },
        },
        {
          text: whoLine(p.name, p.date),
          gap: 6,
          style: { ...whoSt, color: WHITE, size: 38, shadow: 14 },
        },
        { text: p.sub, gap: 4, style: { ...whoSt, color: SOFT, shadow: 14 } },
        { text: p.memory, gap: 12, style: noteStyle(ctx, p.memory, 820, 2, WHITE, "center", 48) },
      ];
      const h = stackHeight(ctx, rows);
      scrim(ctx, 0, bottom - h - 150, W, H - (bottom - h - 150), "bottom", k.deep, 0.6);
      textHalo(ctx, photos[0], slots[0] as Slot, 40, bottom - h - 60, W - 80, h + 100, k.deep);
      stackUp(ctx, rows, cx, bottom);
      brandMark(ctx, cx, by, "center");
    }
  },
};

// ====================================================================== poster

type PosterKind = "bold" | "report" | "framed";

function kindOf(t: ThemeConfig): PosterKind {
  if (t.variant === "framed") return "framed";
  if (t.frame === "bold") return "bold";
  return "report";
}

export const poster: FamilyDef = {
  slots(p) {
    return [fullSlot(p)];
  },
  draw(ctx, p, photos, slots) {
    const { t, H } = p;
    const c = t.palette;
    const k = tintOf(t);
    const s = slots[0] as Slot;
    const z = zoneOf(p);
    const kind = kindOf(t);
    const sq = p.spec.size === "square";
    const left = kind !== "framed";
    paintPhoto(ctx, t, s, photos[0], 0);
    finish(ctx, s, k.deep, 0.22);

    const x = left ? z.left : W / 2;
    const align: CanvasTextAlign = left ? "left" : "center";
    const by = brandY(p);
    const bottom = by - 42;
    const line2 = [p.date, p.sub].filter(Boolean).join("  ·  ");
    const rows: Row[] = [
      {
        // framed prints keep their handwritten note in the caption, never over the photograph
        text: kind === "framed" ? sentence(word(p, "seal", "on show")) : "",
        style: {
          w: 700,
          lines: 1,
          size: 56,
          min: 44,
          font: handFont,
          color: k.a,
          align,
          shadow: 14,
        },
      },
      {
        text: word(p, "kicker", "POSTER"),
        style: {
          w: 900,
          lines: 1,
          size: 34,
          min: 30,
          font: sansBold,
          color: k.a,
          align,
          shadow: 14,
        },
      },
      {
        text: p.head.toUpperCase(),
        gap: 2,
        style: {
          w: 920,
          lines: 2,
          size: p.story ? 104 : sq ? 68 : 86,
          min: 52,
          font: displayFont(800),
          color: WHITE,
          align,
          lh: 1.02,
          shadow: 20,
        },
      },
      {
        text: `${word(p, "field1", "BY")}  ${cased(p, p.name)}`,
        gap: 8,
        style: {
          w: 920,
          lines: 1,
          size: p.story ? 44 : 44,
          min: p.story ? 34 : 34,
          wrap: 2,
          font: displayFont(700),
          color: WHITE,
          align,
          shadow: 14,
        },
      },
      {
        text: line2,
        gap: 2,
        style: {
          w: 920,
          lines: 1,
          size: 34,
          min: 34,
          wrap: 2,
          font: sansFont,
          color: SOFT,
          align,
          shadow: 14,
        },
      },
      {
        text: p.memory,
        gap: 12,
        style: noteStyle(ctx, p.memory, 860, 2, WHITE, align, 48),
      },
    ];
    const h = stackHeight(ctx, rows);
    scrim(ctx, 0, bottom - h - 170, W, H - (bottom - h - 170), "bottom", k.deep, 0.55);
    scrim(ctx, 0, 0, W, 240, "top", k.deep, 0.2);
    textHalo(ctx, photos[0], s, 40, bottom - h - 70, W - 80, h + 110, k.deep);

    // ornaments live in the outer corner margins (above the typical ear line), never beside the head
    const topY = p.story ? 150 : 84;
    const hasBunting = t.motif === "bunting" || t.motif2 === "bunting";
    if (kind === "bold") {
      if (hasBunting) bunting(ctx, 40, W - 40, 22, 26, 9, [c.accent, c.accent2, c.card], 0.92, 42);
      tiltedMotif(ctx, t, "motif", 108, topY + 20, 84, -0.25, k.a, k.b, 0.9);
      const rr = 62;
      const rx = W - rr - 40;
      const ry = topY + rr * 0.6;
      rosette(ctx, rx, ry, rr, c.accent, inkOn(c.accent, t));
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(-0.16);
      draw(ctx, word(p, "seal", "BEST IN SHOW"), 0, -34, {
        w: rr * 1.35,
        lines: 2,
        size: 24,
        min: 20,
        font: displayFont(800),
        color: inkOn(c.accent, t),
        align: "center",
        lh: 1.05,
      });
      ctx.restore();
      edgeFrame(ctx, t, 30, 30, W - 60, H - 60, k.a, 0.45);
    } else if (kind === "report") {
      ruler(ctx, 34, topY, H - topY - 160, true, 28, k.a, 0.7);
      ruler(ctx, 80, 34, W - 160, false, 28, k.a, 0.7);
      tiltedMotif(ctx, t, "motif", 118, topY + 40, 80, -0.2, k.a, k.b, 0.88);
      if (t.variant === "ground") {
        // blades of grass along the foot of the piece: the view from the floor
        ctx.save();
        ctx.fillStyle = k.b;
        ctx.globalAlpha = 0.6;
        for (let gx = 0; gx < W; gx += 20) {
          const gh = 12 + ((gx * 7) % 5) * 4;
          ctx.beginPath();
          ctx.moveTo(gx, H);
          ctx.lineTo(gx + 5, H - gh);
          ctx.lineTo(gx + 12, H);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else if (t.id.includes("trench")) {
        // a faint survey grid over the whole photograph
        ctx.save();
        ctx.strokeStyle = WHITE;
        ctx.globalAlpha = 0.26;
        ctx.lineWidth = 2;
        ctx.setLineDash([14, 12]);
        ctx.beginPath();
        for (const gx of [W / 3, (2 * W) / 3]) {
          ctx.moveTo(gx, 40);
          ctx.lineTo(gx, H - 40);
        }
        for (const gy of [H / 3, (2 * H) / 3]) {
          ctx.moveTo(40, gy);
          ctx.lineTo(W - 40, gy);
        }
        ctx.stroke();
        ctx.restore();
      } else {
        tiltedMotif(ctx, t, "motif2", 232, topY + 52, 54, 0.3, k.b, k.a, 0.8);
      }
      stampFrame(ctx, W - 130, topY + 24, 200, 88, 0.07, WHITE, 0.8);
      ctx.save();
      ctx.translate(W - 130, topY + 24);
      ctx.rotate(0.07);
      draw(ctx, word(p, "seal", "FOUND"), 0, -28, {
        w: 170,
        lines: 2,
        size: 28,
        min: 22,
        font: displayFont(800),
        color: WHITE,
        align: "center",
        lh: 1,
      });
      ctx.restore();
    } else {
      edgeFrame(ctx, t, 36, 36, W - 72, H - 72, WHITE, 0.55);
      keyline(ctx, 54, 54, W - 108, H - 108, 4, k.a, 0.45, 1.5);
      tiltedMotif(ctx, t, "motif", 118, topY + 30, 76, -0.2, k.a, k.b, 0.85);
    }
    stackUp(ctx, rows, x, bottom);
    brandMark(ctx, left ? z.left : W / 2, by, left ? "left" : "center");
  },
};
