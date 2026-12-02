// The ONE cutover flag for the new adventure library (docs/PHASE6-INTEGRATION.md section 2). Default OFF: with the flag absent
// the live (old) library, previews, engine and tests behave exactly as before. The same variable name is read by the browser build
// (Vite inlines VITE_*) and by the server function (process.env at run time), so one setting switches both. Values: "1", "on",
// "true" or "all". Pure and browser-safe.
export const LIBRARY_V2_FLAG = "VITE_LIBRARY_V2";

export function libraryV2On(value: unknown): boolean {
  const v = String(value ?? "")
    .trim()
    .toLowerCase();
  return v === "1" || v === "on" || v === "true" || v === "all";
}

/** Browser build: read at build time. */
export const libraryV2OnInBuild = (): boolean => libraryV2On(import.meta.env?.[LIBRARY_V2_FLAG]);
