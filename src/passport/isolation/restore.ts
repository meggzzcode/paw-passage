// Browser Back and bfcache. A page restored from the back/forward cache still holds the previous private DOM and memory. Before it may
// show anything private again, the identity must be re-confirmed with the server (enterAccount or a failed check -> sign-in screen).
import { markStale } from "./scope";

/** Installs pagehide/pageshow handlers. `revalidate` re-runs the identity check (GET /api/session) and the AuthGate decision. */
export function installPageRestoreGuard(opts: {
  revalidate: () => void | Promise<void>;
  win?: Window;
}): () => void {
  const w = opts.win ?? window;
  const onShow = (e: Event) => {
    if ((e as PageTransitionEvent).persisted) {
      markStale(); // hide private content immediately
      void opts.revalidate();
    }
  };
  w.addEventListener("pageshow", onShow);
  return () => w.removeEventListener("pageshow", onShow);
}
