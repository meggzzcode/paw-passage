import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import { AppLink } from "@/components/shell/AppLink";

type Variant = "primary" | "secondary";
const cls = (variant: Variant, large?: boolean, block?: boolean, extra?: string) =>
  [
    "p2-btn",
    `p2-btn-${variant}`,
    large ? "p2-btn-lg" : "",
    block ? "p2-btn-block" : "",
    extra ?? "",
  ]
    .filter(Boolean)
    .join(" ");

type Common = { variant?: Variant; large?: boolean; block?: boolean; className?: string };

/** A link that looks like a button (navigation is always a link). Primary is 48px tall, large 52px. */
export function P2LinkButton({
  to,
  variant = "primary",
  large,
  block,
  className,
  children,
  ...rest
}: Common & { to: string; children: ReactNode } & Omit<ComponentProps<typeof AppLink>, "to">) {
  return (
    <AppLink to={to} className={cls(variant, large, block, className)} {...rest}>
      {children}
    </AppLink>
  );
}

/** A real button for actions. `loading` shows a spinner, keeps the label for screen readers and sets aria-busy. */
export function P2Button({
  variant = "primary",
  large,
  block,
  className,
  loading,
  children,
  type = "button",
  ...rest
}: Common & { loading?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`${cls(variant, large, block, className)}${loading ? " is-loading" : ""}`}
      aria-busy={loading || undefined}
      disabled={rest.disabled || loading}
      {...rest}
    >
      {children}
    </button>
  );
}
