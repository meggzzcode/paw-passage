import type { ReactNode } from "react";
import { V2Icon } from "./icons";

/** Suitability / status note (spec component 10 and 22): always an icon plus text, never colour alone. Errors use role="alert". */
export function P2Notice({
  kind = "info",
  children,
  id,
}: {
  kind?: "info" | "caution" | "error";
  children: ReactNode;
  id?: string;
}) {
  return (
    <div
      id={id}
      className={`p2-suit${kind === "info" ? "" : ` p2-suit-${kind}`}`}
      role={kind === "error" ? "alert" : "note"}
    >
      <V2Icon name={kind === "info" ? "info" : kind === "caution" ? "warn" : "alert"} />
      <div>{children}</div>
    </div>
  );
}
