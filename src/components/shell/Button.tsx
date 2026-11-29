import type { ReactNode } from "react";
import { AppLink } from "./AppLink";

type Variant = "primary" | "secondary" | "ghost";
// Editorial classes (src/design/editorial.css). The legacy pp-btn* names stay as hooks for page rules that target them.
const EDITORIAL: Record<Variant, string> = {
  primary: "ed-btn-primary",
  secondary: "ed-btn-secondary",
  ghost: "ed-btn-quiet",
};

/** A link styled as a button (every call to action on this site is a link). Primary is 48px, everything else at least 44px. */
export function Button({
  to,
  children,
  variant = "primary",
  size = "md",
  className = "",
}: {
  to: string;
  children: ReactNode;
  variant?: Variant;
  size?: "md" | "sm";
  className?: string;
}) {
  const small = size === "sm" ? " ed-btn-sm pp-btn-sm" : "";
  const cls = `ed-btn ${EDITORIAL[variant]} pp-btn pp-btn-${variant}${small} ${className}`.trim();
  return (
    <AppLink to={to} className={cls}>
      {children}
    </AppLink>
  );
}
