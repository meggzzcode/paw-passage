import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { DISCOVER_MODES, type DiscoverMode } from "@/components/passport/DiscoverTabs";
import { DiscoverPage } from "@/components/passport/DiscoverPage";
import { pageHead } from "@/lib/seo";
import { parseCtx, type CtxKey } from "@/passport/journal-context";
import { uiV2 } from "@/design/ui-flag";
import { DiscoverV2 } from "@/components/v2/DiscoverV2";

export const Route = createFileRoute("/discover")({
  // Canonical is always plain /discover; a ctx or mode variant is a starting point, not a page to index.
  head: ({ match }) =>
    pageHead({
      title: "Find an adventure for your dog",
      description:
        "Tell us about your dog and the kind of day you're having. Find a personalized adventure to enjoy together. Your first one is free — no account needed.",
      path: "/discover",
      noindex: !!(match.search.ctx || match.search.mode || match.search.step || match.search.view),
    }),
  validateSearch: (
    s: Record<string, unknown>,
  ): { mode?: DiscoverMode; ctx?: CtxKey; step?: string; view?: string } => {
    const m = DISCOVER_MODES.find((x) => x.id === s["mode"]);
    const ctx = parseCtx(s["ctx"]); // unknown values are ignored
    const step =
      typeof s["step"] === "string" && /^(match|[1-5])$/.test(s["step"]) ? s["step"] : undefined;
    const view =
      s["view"] === "all" || s["view"] === "saved" || s["view"] === "picked"
        ? s["view"]
        : undefined;
    return {
      ...(m ? { mode: m.id } : {}),
      ...(ctx ? { ctx } : {}),
      ...(step ? { step } : {}),
      ...(view ? { view } : {}),
    };
  },
  component: DiscoverRoute,
});

function DiscoverRoute() {
  return uiV2("discover") ? <DiscoverV2Route /> : <LegacyDiscoverRoute />;
}

function DiscoverV2Route() {
  const { step, view } = Route.useSearch();
  const navigate = useNavigate({ from: "/discover" });
  return (
    <DiscoverV2
      search={{ step, view }}
      onSearch={(s, replace) =>
        void navigate({
          search: {
            ...(s.step ? { step: s.step } : {}),
            ...(s.view ? { view: s.view } : {}),
          } as never,
          replace: !!replace,
        })
      }
    />
  );
}

function LegacyDiscoverRoute() {
  const { mode, ctx } = Route.useSearch();
  const navigate = useNavigate({ from: "/discover" });
  return (
    <DiscoverPage
      mode={mode ?? "made"}
      onMode={(m) => void navigate({ search: { mode: m, ...(ctx ? { ctx } : {}) }, replace: true })}
      {...(ctx ? { ctx } : {})}
      onClearCtx={() => void navigate({ search: mode ? { mode } : {}, replace: true })}
    />
  );
}
