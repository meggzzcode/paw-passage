// What shows under an adventure once it has been marked done. One calm moment: the memory, the stamp, and either the
// keepsake maker (full Passport) or ONE static example with ONE invitation (free). It never sells to a paying customer.
import { useEffect, useRef, useState } from "react";
import { BookOpen, CircleCheck, Compass, Gift, ChevronDown } from "lucide-react";
import { AppLink } from "@/components/shell/AppLink";
import { KeepsakeExampleFigure } from "./KeepsakeUnlock";
import { KeepsakeGate } from "./KeepsakeGate";
import { COMPLETION_HEADING, PASSPORT_INVITE, PASSPORT_PAYMENT } from "./purchase-copy";
import { StampGrid } from "@/passport/art/stamps";
import { stamps } from "@/passport/content";
import { track } from "@/passport/events";
import { setMemory } from "@/passport/local-store";
import { usePassport } from "@/passport/usePassport";
import { useKeepsakeEntitled } from "@/passport/useKeepsakeEntitled";
import type { Adventure } from "@/passport/schema";

export function CompletionPanel({
  a,
  dogName,
  focus = false,
}: {
  a: Adventure;
  dogName?: string | undefined;
  /** Move focus to the heading (just completed). */
  focus?: boolean | undefined;
}) {
  const { save } = usePassport();
  const paid = useKeepsakeEntitled();
  const [memory, setMem] = useState(save.memories[a.id]?.text ?? "");
  const [showKeepsake, setShowKeepsake] = useState(false);
  const [memorySaved, setMemorySaved] = useState(false);
  const h = useRef<HTMLHeadingElement>(null);
  const kh = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) h.current?.focus();
  }, [focus]);
  // Opening the maker brings its own heading into view (smooth unless the visitor prefers less motion) and moves focus there.
  useEffect(() => {
    if (!showKeepsake) return;
    const el = kh.current;
    if (!el) return;
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    el.scrollIntoView?.({ behavior: calm ? "auto" : "smooth", block: "start" });
    el.focus({ preventScroll: true });
  }, [showKeepsake]);
  const names = a.stamps
    .map((s) => stamps.find((x) => x.slug === s)?.title ?? "")
    .filter(Boolean)
    .map((n) => `\u201c${n}\u201d`);

  const memoryField = (
    <label className="pa-field">
      <span>{a.memoryPrompt} (optional)</span>
      <textarea
        rows={2}
        maxLength={140}
        value={memory}
        onChange={(e) => {
          setMem(e.target.value);
          setMemorySaved(false);
        }}
        onBlur={() => {
          setMemory(a.id, memory);
          setMemorySaved(memory.trim() !== "");
        }}
      />
      <span className="pa-fine" role="status">
        {memorySaved ? "Saved" : ""}
      </span>
    </label>
  );

  return (
    <section className="ux-done qr-done" aria-labelledby={`${a.id}-done`} data-testid="completion">
      <div className="qr-done-head">
        {paid ? (
          <CircleCheck size={28} aria-hidden="true" className="pv11-done-icon" />
        ) : (
          <div className="qr-stamp-hero">
            <StampGrid earned={["first-adventure"]} slugs={["first-adventure"]} size={104} />
          </div>
        )}
        <h3 className="pa-h" id={`${a.id}-done`} tabIndex={-1} ref={h}>
          {COMPLETION_HEADING}
        </h3>
        <p className="qr-done-line">
          {paid
            ? `Added to your Passport${names.length ? `, and it counts toward ${names.join(", ")}` : ""}.`
            : "Your first stamp is in your Passport."}
        </p>
      </div>
      {memoryField}
      {paid ? (
        <div className="qr-next">
          <button
            type="button"
            className={`ed-btn ${showKeepsake ? "ed-btn-quiet" : "ed-btn-primary"}`}
            aria-expanded={showKeepsake}
            onClick={() => {
              setMemory(a.id, memory);
              setShowKeepsake((v) => !v);
            }}
          >
            <Gift size={18} aria-hidden="true" />
            {showKeepsake ? "Hide keepsake maker" : "Create a keepsake"}
            <ChevronDown
              size={16}
              aria-hidden="true"
              className={showKeepsake ? "pv11-flip" : undefined}
            />
          </button>
          {showKeepsake && (
            <section className="kp-make" aria-labelledby={`${a.id}-kp-h`}>
              <h3 className="ed-h2" id={`${a.id}-kp-h`} tabIndex={-1} ref={kh}>
                Make a keepsake
              </h3>
              <KeepsakeGate adventure={a} dogName={dogName} memory={memory} />
            </section>
          )}
          <nav className="ed-links" aria-label="What next">
            <AppLink to="/passport" hash="memories">
              <BookOpen size={16} aria-hidden="true" />
              &nbsp;See it in My Passport
            </AppLink>
            <AppLink to="/discover">
              <Compass size={16} aria-hidden="true" />
              &nbsp;Find another adventure
            </AppLink>
          </nav>
        </div>
      ) : (
        <>
          <div className="qr-next">
            <AppLink to="/passport" hash="memories" className="ed-btn ed-btn-primary">
              <BookOpen size={18} aria-hidden="true" />
              See it in My Passport
            </AppLink>
          </div>
          <aside className="qr-invite" data-testid="purchase-invite" aria-label="The full Passport">
            <p className="qr-invite-h">Want the full Passport?</p>
            <div className="qr-invite-row">
              <KeepsakeExampleFigure family={a.keepsake?.family} where="intro-complete" />
              <div className="qr-invite-copy">
                <p>{PASSPORT_INVITE}</p>
                <p className="pa-fine">
                  Keepsakes like this, made from your own photo, are included in the full Passport.{" "}
                  {PASSPORT_PAYMENT}
                </p>
                <AppLink
                  to="/unlock"
                  className="ed-btn ed-btn-quiet"
                  onClick={() => track("purchase_cta_clicked", { where: "intro-complete" })}
                >
                  See the full Passport
                </AppLink>
              </div>
            </div>
          </aside>
          <details className="pa-fold">
            <summary>Where is my progress kept?</summary>
            <div className="pa-fold-body">
              <p>
                Your free progress lives in this browser on this device and is never uploaded. Clear
                your site data or switch browsers and it won't be there, so save a backup from My
                Passport now and then.
              </p>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
