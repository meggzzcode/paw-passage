// Cutover guard for the approved interface (docs/PHASE6-UI.md). The old site stays live until coordinated release, so each
// surface decides for itself which interface to render. The build variable VITE_UI_V2 holds "all", "1", or a comma list of
// surfaces (shell, home, unlock, welcome). Empty or absent means the existing interface everywhere. It is read at build time,
// so a given build renders one interface per surface and server HTML always matches the first client render.
export type UiSurface =
  | "shell"
  | "home"
  | "unlock"
  | "welcome"
  // part 2 (W5b): quiz, preview and paid Explore/library on /discover; public browse and collections; adventure detail; My Passport; Memories
  | "discover"
  | "previews"
  | "adventure"
  | "passport"
  | "memories";

export function uiV2(surface: UiSurface): boolean {
  const raw = String(import.meta.env?.["VITE_UI_V2"] ?? "")
    .trim()
    .toLowerCase();
  if (!raw || raw === "0" || raw === "off" || raw === "false") return false;
  if (raw === "1" || raw === "all" || raw === "true") return true;
  return raw
    .split(",")
    .map((s) => s.trim())
    .includes(surface);
}
