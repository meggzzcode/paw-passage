import { flags } from "@/config/commercial";
import { BRAND } from "@/config/brand";
import { useState } from "react";
import {
  Bookmark,
  Download,
  FolderHeart,
  ArchiveRestore,
  Trash2,
  ChevronRight,
} from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { Container } from "@/components/shell/Container";
import { Button } from "@/components/shell/Button";
import { AppLink } from "@/components/shell/AppLink";
import { PassportCover, passportPrimaryLabel } from "@/components/passport/PassportCover";
import { PassportSection } from "@/components/passport/PassportSection";
import { StampsAndMilestones } from "@/components/passport/PassportRewards";
import { StoryTimeline } from "@/components/passport/StoryTimeline";
import { isLive, usePlans } from "@/lib/plans";
import { AccountPanel, SharedDeviceChoice } from "@/components/passport/AccessForms";
import {
  achievements as achDefs,
  collections,
  freeLibrary,
  stamps as stampDefs,
} from "@/passport/content";
import { hasLocalProgress } from "@/components/shell/SessionNotices";
import { useAdventureLibrary } from "@/components/passport/collections-shared";
import { TrustBlock } from "@/components/passport/TrustBlock";
import { SettingRow } from "@/components/passport/SettingRow";
import { SyncStatus } from "@/components/passport/SyncStatus";
import { isRevealed } from "@/passport/starter";
import { achievements, listCollections, has, members } from "@/passport/progress";
import { isSavedMystery } from "@/components/passport/RevealSurface";
import { dismissLapsedNotice, signOutPending } from "@/passport/premium-client";
import { clearLocal, exportJson, importJson } from "@/passport/local-store";
import { downloadBlob } from "@/passport/keepsake/download";
import { loadMilestoneRenderer } from "@/components/passport/keepsake-loader";
import { useKeepsakeEntitled } from "@/passport/useKeepsakeEntitled";
import { KeepsakeUnlock } from "@/components/passport/KeepsakeUnlock";
import { usePassport } from "@/passport/usePassport";
import { track } from "@/passport/events";
import { pageHead } from "@/lib/seo";
import { uiV2 } from "@/design/ui-flag";
import { PassportV2 } from "@/components/v2/PassportV2";
import { useNavigate } from "@tanstack/react-router";
import { NotificationSettings } from "@/components/passport/NotificationSettings";
import { RestoreAccessCallout } from "@/components/passport/RestoreAccessCallout";
import { PrintablesCard } from "@/components/printables/PrintablesIndex";
import { InstallCard } from "@/components/site/InstallCard";
import { useNavMode } from "@/components/shell/useNavMode";
import { UpcomingAdventures } from "@/components/passport/UpcomingAdventures";

export const Route = createFileRoute("/passport")({
  head: () =>
    pageHead({
      title: "My Passport",
      description:
        "Your Passport: the adventures you've done together, your stamps, achievements and memories.",
      path: "/passport",
      noindex: true,
    }),
  validateSearch: (
    s: Record<string, unknown>,
  ): { view?: "upcoming"; plan?: string; edit?: string } => {
    const out: { view?: "upcoming"; plan?: string; edit?: string } = {};
    if (s["edit"] === "profile") out.edit = "profile";
    if (s["view"] === "upcoming") out.view = "upcoming";
    if (typeof s["plan"] === "string" && /^pl-[a-z0-9]{8}$/.test(s["plan"])) out.plan = s["plan"];
    return out;
  },
  component: PassportRoute,
});

function PassportRoute() {
  return uiV2("passport") ? <PassportV2Route /> : <PassportPage />;
}

function PassportV2Route() {
  const { edit } = Route.useSearch();
  const navigate = useNavigate({ from: "/passport" });
  return (
    <PassportV2
      edit={edit}
      onEdit={(e) => void navigate({ search: (e ? { edit: e } : {}) as never })}
    />
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function PassportPage() {
  const { ready, save, saveState, profile } = usePassport();
  const { view, plan } = Route.useSearch();
  const canMake = useKeepsakeEntitled();
  const [msg, setMsg] = useState("");
  const [askDelete, setAskDelete] = useState(false);
  const { all: lib, unlocked: entitled } = useAdventureLibrary();
  const { mode: accessMode, retry } = useNavMode();
  const accessError = accessMode === "error";
  const livePlans = usePlans().filter(isLive);
  // Collection Complete is judged against the WHOLE curated collection, so it only counts once the full library is
  // loaded for an entitled customer (never against the free pool alone, which would "complete" a larger collection early).
  const fullLibrary = entitled && lib.length > freeLibrary().length;
  const cols = fullLibrary
    ? Object.fromEntries(
        collections.map((c) => [
          c.slug,
          lib.filter((a) => a.collections.includes(c.slug)).map((a) => a.id),
        ]),
      )
    : {};
  const earned = achievements(save, lib, cols);
  // Without the full Passport the list holds only the visitor's own revealed intro adventure (public previews are
  // bookmarked on /previews and Saved).
  const mayList = (id: string) =>
    entitled || (save.starter?.id === id && save.starter.revealedAt !== undefined);
  const savedIds = [...new Set([...members(save.favorites), ...members(save.saved)])].filter(
    mayList,
  );
  const saved = savedIds.map((id) => lib.find((a) => a.id === id)).filter((a) => a !== undefined);

  function doExport() {
    downloadBlob(
      new Blob([exportJson()], { type: "application/json" }),
      "paw-and-passage-progress.json",
    );
    setMsg("Backup downloaded. Keep the file somewhere safe.");
  }

  if (!ready)
    return (
      <Container>
        <div className="pa-page" aria-busy="true" />
      </Container>
    );
  const name = profile.name || "Your dog";
  const facts = [
    profile.lifeStage && cap(profile.lifeStage),
    profile.size && `${cap(profile.size)} dog`,
    profile.energy && `${cap(profile.energy)} energy`,
    profile.home && cap(profile.home.replace(/-/g, " ")),
  ].filter((x): x is string => Boolean(x));
  const rewardTotal = stampDefs.length;
  // Collection Complete is one achievement, however many collections have been finished.
  const achievementsReached =
    earned.milestones.length + (earned.collectionsComplete.length > 0 ? 1 : 0);
  const nextAch = achDefs.find((x) => x.kind === "count" && x.threshold === earned.next);
  const listCount = listCollections(save).length;
  const hasProgress = hasLocalProgress(save);
  const showPlans = entitled || livePlans.length > 0 || view === "upcoming";

  return (
    <Container>
      <div className="pa-page pv8-page pv12-page ed-scope">
        <RestoreAccessCallout />
        {/* Up front, not inside the collapsed "Account and privacy" section: a different customer must see this choice. */}
        <SharedDeviceChoice />
        <PassportCover
          name={name}
          headline={BRAND.passportHeadline}
          adventures={earned.count}
          stamps={earned.stamps.length}
          earnedStamps={earned.stamps}
          facts={facts}
          access={accessError ? "unconfirmed" : entitled ? "paid" : "free"}
        >
          {accessError ? (
            <div className="pv12-notice" data-testid="access-check-failed" role="status">
              <p>
                We're having trouble opening your Passport right now. This is usually temporary, and
                nothing about your purchase has changed.
              </p>
              <div className="pv12-actions">
                <button type="button" className="pp-btn pp-btn-primary" onClick={retry}>
                  Retry
                </button>
                <AppLink to="/restore-access" className="pv12-link">
                  Sign in
                </AppLink>
                <AppLink to="/contact" className="pv12-link">
                  Contact support
                </AppLink>
              </div>
              {hasProgress && (
                <p className="ed-meta">Your adventures and progress on this device are safe.</p>
              )}
            </div>
          ) : (
            <div className="pv12-actions">
              <Button to="/discover">
                {passportPrimaryLabel(entitled, isRevealed(save), earned.count)}
              </Button>
              <AppLink
                to="/discover"
                search={{ mode: "made" } as never}
                hash="profile"
                className="pv12-link"
              >
                Personalize
              </AppLink>
            </div>
          )}
        </PassportCover>
        {saveState !== "saved" && (
          <p className="ed-meta" role="status">
            This browser couldn't save your progress, so it is only kept while this tab stays open.
            Back up your data from Account and privacy before you leave.
          </p>
        )}
        {!accessError && <SyncStatus />}

        <div className="pv8-chapters">
          <PassportSection
            id="bucket"
            anchors={["saved"]}
            title="Saved adventures"
            summary={
              saved.length > 0
                ? `${savedIds.length} saved for later`
                : "Adventures you'd like to try together"
            }
          >
            {saved.length > 0 ? (
              <ul className="pv8-plain">
                {saved.slice(0, 6).map((a) => (
                  <li key={a.id}>
                    {!has(save.done, a.id) && isSavedMystery(a.id)
                      ? "A mystery adventure, saved and not revealed yet"
                      : a.title}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pa-fine">
                Nothing saved yet. Tap “Save for later” on an adventure to keep it here.
              </p>
            )}
            <div className="pv11-links">
              <AppLink
                to="/collections"
                search={{ tab: "favorites" } as never}
                className="pv11-link"
              >
                <Bookmark size={18} aria-hidden="true" />
                <span>{saved.length > 0 ? "See all saved adventures" : "Browse adventures"}</span>
                <ChevronRight size={18} aria-hidden="true" />
              </AppLink>
            </div>
          </PassportSection>

          {entitled && (
            <PassportSection
              id="lists"
              title="My lists"
              summary={
                listCount > 0
                  ? `${listCount} ${listCount === 1 ? "list" : "lists"}`
                  : "Adventures you'd love to try together"
              }
            >
              <p className="pa-fine">
                {listCount > 0
                  ? "Your own lists of adventures to try together."
                  : "Make your own lists of adventures you'd love to try together."}
              </p>
              <div className="pv11-links">
                <AppLink to="/collections" search={{ tab: "mine" } as never} className="pv11-link">
                  <FolderHeart size={18} aria-hidden="true" />
                  <span>{listCount > 0 ? "Open my lists" : "Create a list"}</span>
                  <ChevronRight size={18} aria-hidden="true" />
                </AppLink>
              </div>
            </PassportSection>
          )}

          {earned.count === 0 ? (
            <section id="memories" className="pv13-empty" data-testid="memories-empty">
              <h2 className="ed-h2">Memories</h2>
              <p className="ed-meta">
                Your first memory is one adventure away. Finish an adventure and it lands here with
                the date and a line about the day.
              </p>
            </section>
          ) : (
            <PassportSection
              id="memories"
              defaultOpen
              title="Memories"
              summary={`${earned.count} ${earned.count === 1 ? "adventure" : "adventures"} completed`}
            >
              <StoryTimeline />
            </PassportSection>
          )}

          <PassportSection
            id="stamps-h"
            anchors={["stamps", "milestones"]}
            title="Stamps and milestones"
            summary={`${earned.stamps.length} of ${rewardTotal} stamps · ${achievementsReached} ${achievementsReached === 1 ? "milestone" : "milestones"}`}
          >
            <StampsAndMilestones
              earnedStamps={earned.stamps}
              earnedMilestones={earned.milestones}
              collectionsComplete={earned.collectionsComplete.length}
              entitled={entitled}
            />
            {earned.next && (
              <p className="ed-meta">
                Next achievement at {earned.next} adventures{nextAch ? `: ${nextAch.title}` : ""}.
              </p>
            )}
            {earned.milestones.length > 0 && !canMake && (
              <KeepsakeUnlock where="card" family="certificate" />
            )}
            {earned.milestones.length > 0 && canMake && (
              <div className="pa-row">
                <button
                  type="button"
                  className="pp-btn pp-btn-secondary"
                  onClick={async () => {
                    const { makeKeepsakeBlob } = await loadMilestoneRenderer();
                    const b = await makeKeepsakeBlob({
                      template: "milestone-card",
                      dogName: name,
                      title: `${earned.count} adventures`,
                      stampCount: earned.stamps.length,
                      stampSlugs: earned.stamps,
                      variant: "square",
                    });
                    downloadBlob(b, "paw-and-passage-milestone.png");
                    track("keepsake_created", { kind: "milestone" });
                  }}
                >
                  Download achievement card
                </button>
              </div>
            )}
          </PassportSection>

          {showPlans && (
            <PassportSection
              id="plans"
              anchors={["upcoming"]}
              defaultOpen={view === "upcoming"}
              title="Plans"
              summary={
                livePlans.length > 0
                  ? `${livePlans.length} ${livePlans.length === 1 ? "adventure" : "adventures"} planned`
                  : "Nothing planned yet"
              }
            >
              <UpcomingAdventures focus={view === "upcoming"} planId={plan} />
              {flags.notifications && <NotificationSettings />}
            </PassportSection>
          )}
        </div>

        <PrintablesCard />
        <InstallCard />

        <PassportSection
          id="account"
          anchors={["acct-h", "privacy"]}
          quiet
          defaultOpen={signOutPending() !== null}
          title="Account and privacy"
          summary="Backups, signing in and out, support"
        >
          <p role="status" className="ed-meta">
            {saveState === "saved"
              ? entitled
                ? "Your progress is saved in this browser and kept in sync with your purchase."
                : "Your progress is saved in this browser on this device. It isn't uploaded anywhere."
              : "This browser couldn't save your progress, so it is only kept while this tab stays open."}{" "}
            Photos are processed on your device and are not stored online, and photos and keepsake
            files you download are never part of your saved progress or backups.
          </p>
          <AccountPanel
            localRows={
              <>
                <SettingRow
                  title="Back up my Passport"
                  note="A file with your profile, completed and saved adventures, memories and lists, to keep safe or move to another device."
                >
                  <button type="button" className="pp-btn pp-btn-secondary" onClick={doExport}>
                    <Download size={18} aria-hidden="true" />
                    Back up my Passport
                  </button>
                </SettingRow>
                <SettingRow
                  title="Restore from backup"
                  note="Merges a file you downloaded earlier with what is already here. Signing in with your purchase code already brings back progress that synced."
                >
                  <label className="pp-btn pp-btn-secondary">
                    <ArchiveRestore size={18} aria-hidden="true" />
                    Restore from backup
                    <input
                      type="file"
                      accept="application/json"
                      className="sr-only"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const r = importJson(await f.text());
                        setMsg(r.ok ? "Backup merged into this passport." : r.error);
                      }}
                    />
                  </label>
                </SettingRow>
                <SettingRow
                  title="This device's data"
                  note="Removes your progress, memories and collections from this browser only. It does not sign you out, and your synced progress is not deleted. Back up first if you want to keep it."
                >
                  {!askDelete ? (
                    <button
                      type="button"
                      className="pp-btn pp-btn-secondary pv12-danger-btn"
                      onClick={() => setAskDelete(true)}
                    >
                      <Trash2 size={18} aria-hidden="true" />
                      Delete data on this device
                    </button>
                  ) : (
                    <>
                      <p role="alert" className="ed-meta">
                        <strong>
                          This removes your progress, memories and collections from this device.
                        </strong>{" "}
                        It cannot be undone.
                      </p>
                      <div className="pa-row">
                        <button
                          type="button"
                          className="pp-btn pp-btn-secondary pv12-danger-btn"
                          onClick={() => {
                            clearLocal();
                            dismissLapsedNotice();
                            setAskDelete(false);
                            setMsg("Progress deleted from this device.");
                          }}
                        >
                          Yes, delete everything on this device
                        </button>
                        <button
                          type="button"
                          className="pp-btn pp-btn-ghost"
                          onClick={() => setAskDelete(false)}
                        >
                          Keep it
                        </button>
                      </div>
                    </>
                  )}
                </SettingRow>
                {msg && (
                  <p role="status" className="pv-msg ed-meta">
                    {msg}
                  </p>
                )}
              </>
            }
          />
          <TrustBlock heading="Where your data lives" entitled={entitled} />
        </PassportSection>
      </div>
    </Container>
  );
}
