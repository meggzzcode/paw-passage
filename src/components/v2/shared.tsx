// Small pieces shared by the part 2 screens. Everything renders inside `.pp2` (tokens from W5a) and adds only the p2- classes in
// src/design/v2/screens.css.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AppLink } from "@/components/shell/AppLink";
import { LogoMark } from "@/components/shell/Logo";
import { V2Icon } from "@/components/ui/v2/icons";
import { P2MetaRow } from "@/components/ui/v2/AdventureCard";
import type { AdventureImage } from "@/components/ui/v2/adventure-projection";
import type { CardView } from "@/passport/v2-ui/view-model";
import { loadEntitled, type EntitledData } from "@/passport/v2-ui/api";
import "@/design/v2/tokens.css";
import "@/design/v2/components.css";
import "@/design/v2/site.css";
import "@/design/v2/screens.css";

export function Page({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`pp2 p2-page ${className}`.trim()}>
      <div className="p2-wrap p2-screen">{children}</div>
    </div>
  );
}

/** Polite status line for filter counts, saves and copies (spec section 7). */
export function Status({ children }: { children?: ReactNode }) {
  return (
    <p className="p2-sr" role="status" aria-live="polite">
      {children}
    </p>
  );
}

/** The picture for an adventure, or a neutral collection tile when no accurate picture exists. Never claims art it does not have. */
export function Pic({
  image,
  collectionTitle,
  className,
  eager,
}: {
  image: AdventureImage | null;
  collectionTitle?: string;
  className: string;
  eager?: boolean;
}) {
  if (!image)
    return (
      <div className={`p2-tile-img ${className}`} aria-hidden="true">
        <LogoMark size={32} />
        {collectionTitle && <span>{collectionTitle}</span>}
      </div>
    );
  return (
    <img
      className={className}
      src={image.src}
      alt={image.alt}
      width={640}
      height={480}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
    />
  );
}

export type CardState = "saved" | "completed" | "picked";
const STATE_LABEL: Record<CardState, string> = {
  saved: "Saved",
  completed: "Completed",
  picked: "Picked for you",
};

/** Browse card (spec component 6). One tab stop (the title is the stretched link). Public fields only. */
export function BrowseCard({
  view,
  href,
  states = [],
  note,
}: {
  view: CardView;
  href: string;
  states?: CardState[];
  note?: ReactNode;
}) {
  return (
    <article className="p2-card">
      <Pic image={view.image} collectionTitle={view.collectionTitle} className="p2-card-img" />
      <div className="p2-card-body">
        {states.length > 0 && (
          <div className="p2-pills">
            {states.map((s) => (
              <span key={s} className={`p2-pill${s === "completed" ? " p2-pill-done" : ""}`}>
                <V2Icon name={s === "completed" ? "check" : s === "saved" ? "heart" : "star"} />
                {STATE_LABEL[s]}
              </span>
            ))}
          </div>
        )}
        <h3>
          <AppLink to={href} className="p2-stretch">
            {view.title}
          </AppLink>
        </h3>
        <p className="p2-hook">{view.hook}</p>
        <P2MetaRow practical={view.practical} />
        {note && <p className="p2-card-note">{note}</p>}
      </div>
    </article>
  );
}

/** Inline **bold** only (the library marks material lines that way). No HTML is ever injected. */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return (
    <>
      {parts.map((p, i) => (i % 2 === 1 ? <strong key={i}>{p}</strong> : <span key={i}>{p}</span>))}
    </>
  );
}

/**
 * Native modal dialog (spec component 23): Cancel (the element marked `data-initial`) gets focus first, Esc closes, focus returns to
 * the control that opened it, and the page behind is inert while it is open.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  id,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  id: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      opener.current = document.activeElement;
      if (typeof d.showModal === "function") d.showModal();
      else d.setAttribute("open", "");
      (d.querySelector("[data-initial]") as HTMLElement | null)?.focus();
    } else if (!open && d.open) {
      d.close?.();
      d.removeAttribute("open");
      (opener.current as HTMLElement | null)?.focus?.();
    }
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="p2-dialog"
      aria-labelledby={`${id}-h`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (open) onClose();
      }}
    >
      <h2 id={`${id}-h`}>{title}</h2>
      {children}
    </dialog>
  );
}

export type EntitledState =
  | { status: "loading" }
  | { status: "ready"; data: EntitledData }
  | { status: "paused" | "unavailable" | "not_entitled" };

/** Loads the entitled library once the caller says the account is paid. Memory only; a late answer for another account is dropped. */
export function useEntitledData(enabled: boolean): EntitledState & { retry: () => void } {
  const [s, setS] = useState<EntitledState>({ status: "loading" });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    setS({ status: "loading" });
    void loadEntitled().then((r) => {
      if (!live) return;
      if (r.ok) setS({ status: "ready", data: r.data });
      else if (r.reason === "stale")
        setN((x) => (x < 4 ? x + 1 : x)); // the account scope changed mid-request: ask again
      else setS({ status: r.reason });
    });
    return () => {
      live = false;
    };
  }, [enabled, n]);
  return { ...s, retry: () => setN((x) => x + 1) };
}

export function Heading1({ children, id }: { children: ReactNode; id?: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  return (
    <h1 id={id} ref={ref} tabIndex={-1}>
      {children}
    </h1>
  );
}

/** "Skip" and similar quiet text buttons. */
export function QuietButton({ children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className="p2-quiet" {...rest}>
      {children}
    </button>
  );
}

export function useMedia(query: string): boolean {
  const [m, setM] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia(query);
    setM(mq.matches);
    const h = () => setM(mq.matches);
    mq.addEventListener?.("change", h);
    return () => mq.removeEventListener?.("change", h);
  }, [query]);
  return m;
}

/**
 * Featured recommendation (spec component 7, 07A correction). Same two-column desktop / landscape-image-first mobile design as W5a's
 * card, but sized so the title AND the primary action are inside the first viewport (1440x900 and 390x844), and with the neutral
 * collection tile instead of "Illustration to come" when no accurate picture exists.
 */
export function FeaturedV2({
  id,
  kicker,
  collectionTitle,
  title,
  synopsis,
  practical,
  image,
  reasons = [],
  need,
  actions,
}: {
  id: string;
  kicker: string;
  collectionTitle: string;
  title: string;
  synopsis: string;
  practical: { duration: string; setting: string; cost: string; preparation?: string | undefined };
  image: AdventureImage | null;
  reasons?: readonly string[];
  need?: string | undefined;
  actions: ReactNode;
}) {
  return (
    <article className="p2-fx" aria-labelledby={`fx-${id}`}>
      <Pic image={image} collectionTitle={collectionTitle} className="p2-fx-img" eager />
      <div className="p2-fx-body">
        <p className="p2-feat-kicker">
          <b>{kicker}</b>
          {collectionTitle ? ` · ${collectionTitle}` : ""}
        </p>
        <h2 id={`fx-${id}`}>{title}</h2>
        <p className="p2-fx-syn">{synopsis}</p>
        <P2MetaRow practical={practical} />
        {reasons.length > 0 && (
          <ul className="p2-ticks p2-fx-why">
            {reasons.slice(0, 2).map((r) => (
              <li key={r}>
                <V2Icon name="check" />
                <span>{r}</span>
              </li>
            ))}
          </ul>
        )}
        {need && (
          <p className="p2-feat-need">
            <b>What you'll need:</b> {need}
          </p>
        )}
        <div className="p2-actions p2-fx-actions">{actions}</div>
      </div>
    </article>
  );
}
