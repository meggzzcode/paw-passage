// A small, quiet line about sync and access. Renders nothing for a free visitor.
import { AppLink } from "@/components/shell/AppLink";
import { useEntitlement } from "@/passport/useEntitlement";
import { useSyncState } from "@/passport/useSync";

export function SyncStatus() {
  const { status, message } = useEntitlement();
  const { label: raw } = useSyncState();
  // Plain words, not a bare "Saved" that reads like a link or button.
  const label = raw === "Saved" ? "Saved on this device" : raw;
  const note = status === "revoked" || status === "offline" ? message : null;
  if (!label && !note) return null;
  return (
    <p className="ed-meta sync-status" role="status" aria-live="polite">
      {label && <span data-sync>{label}</span>}
      {label && note ? " · " : ""}
      {note}
      {status === "revoked" && (
        <>
          {" "}
          <AppLink to="/contact">Contact support</AppLink>
        </>
      )}
    </p>
  );
}
