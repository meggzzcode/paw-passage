import { PWA_ENABLED } from "@/lib/pwa";
import { ORG_ID, ORG_LOGO_PATH, absoluteUrl, jsonLd } from "@/lib/seo";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { site } from "../config/site";
import { SiteHeader } from "../components/shell/SiteHeader";
import { SiteFooter } from "../components/shell/SiteFooter";
import { SessionNotices } from "../components/shell/SessionNotices";
import { InstallRuntime } from "../components/site/InstallRuntime";
import { PassportRuntime } from "../passport/useSync";
import { HomePendingGate } from "../components/shell/HomePendingGate";
import { ConsentNotice } from "../components/site/ConsentNotice";

function NotFoundComponent() {
  return (
    <div className="ed-notfound ed-scope">
      <h1 className="ed-h1">We couldn't find that page.</h1>
      <p className="ed-lede">Let's get you back to your next adventure.</p>
      <p className="ed-notfound-actions">
        <Link to="/previews" className="ed-btn ed-btn-primary">
          Explore adventures
        </Link>
        <Link to="/" className="ed-btn ed-btn-secondary">
          Back to home
        </Link>
      </p>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="ed-notfound ed-scope">
      <h1 className="ed-h1">This page didn't load</h1>
      <p className="ed-lede">
        Something went wrong on our end. You can try again or head back home.
      </p>
      <p className="ed-notfound-actions">
        <button
          type="button"
          className="ed-btn ed-btn-primary"
          onClick={() => {
            router.invalidate();
            reset();
          }}
        >
          Try again
        </button>
        <a href="/" className="ed-btn ed-btn-secondary">
          Go home
        </a>
      </p>
    </div>
  );
}

/** True when the matched routes include one that resolved to "not found" (an unknown URL, or a stay/guide slug that does not exist). */
export function isNotFoundLane(
  matches:
    ReadonlyArray<{ status?: string; globalNotFound?: boolean; _notFound?: unknown }> | undefined,
): boolean {
  return !!matches?.some(
    (m) => m.status === "notFound" || m.globalNotFound === true || !!m._notFound,
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: (ctx) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      // A page that does not exist keeps its 404 status, gets its own title and stays out of search results.
      {
        title: isNotFoundLane(ctx?.matches)
          ? `Page not found | ${site.name}`
          : `${site.name} | ${site.tagline}`,
      },
      ...(isNotFoundLane(ctx?.matches) ? [{ name: "robots", content: "noindex, nofollow" }] : []),
      { name: "description", content: site.description },
      { property: "og:site_name", content: site.name },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#234D44" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Paws & Passage" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      // Impact (impact.com) site-ownership check. Impact issues this tag with a "value" attribute, not "content". The value is
      // settings.impactSiteVerification (content/settings.yml, Pages CMS "Business settings"): the buyer replaces it with their own, or clears it.
      ...(site.impactSiteVerification
        ? [{ name: "impact-site-verification", value: site.impactSiteVerification }]
        : []),
      // A private preview build (SHOW_DRAFTS=true) can show unpublished drafts, so keep ALL of it out of search engines.
      ...(site.showDraftGuides && !import.meta.env.DEV
        ? [{ name: "robots", content: "noindex, nofollow" }]
        : []),
    ],
    links: [
      // Self-hosted fonts (see src/styles.css). Both are used above the fold, so both are preloaded.
      {
        rel: "preload",
        href: "/fonts/figtree-latin-variable.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "preload",
        href: "/fonts/bricolage-grotesque-latin-variable.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
      { rel: "icon", href: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      ...(PWA_ENABLED ? [{ rel: "manifest", href: "/manifest.webmanifest" }] : []),
    ],
    scripts: [
      // Organization: one stable @id referenced by every article's author and publisher. url and name always; logo is the approved paw-print brand icon (public/icons/icon-512.png); sameAs lists only the Pinterest profile, and only once site.pinterestUrl is set.
      {
        type: "application/ld+json",
        children: jsonLd({
          "@context": "https://schema.org",
          "@type": "Organization",
          "@id": ORG_ID,
          name: site.name,
          ...(site.siteUrl ? { url: site.siteUrl, logo: absoluteUrl(ORG_LOGO_PATH) } : {}),
          slogan: site.tagline,
          description: site.description,
          ...(site.pinterestUrl ? { sameAs: [site.pinterestUrl] } : {}),
        }),
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
        {/* Some hosts (Netlify's free plan) add an HTML comment and a blank line to the top of every page's <head>. React treats an
            unexpected node there as a mismatch ("hydration error #418") and rebuilds the page in the browser.
            This tiny script runs while the page loads and removes any comments and blank text from <head> before React starts. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){var h=document.head;if(!h)return;var n=h.firstChild;while(n){var x=n.nextSibling;if(n.nodeType===8||(n.nodeType===3&&!/\\S/.test(n.nodeValue||'')))h.removeChild(n);n=x}})();",
          }}
        />
        {/* Returning customers: reads one local flag (pp.acct.v1) before first paint and sets a data attribute, so CSS can
            keep the purchase button and the free-visitor links out of sight until the page knows the access state. The
            header removes the attribute once it does. Nothing is sent anywhere; without storage nothing changes. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(window.localStorage.getItem('pp.acct.v1')){var d=document.documentElement;d.setAttribute('data-acct','1');d.setAttribute('data-home-pending','1')}}catch(e){}",
          }}
        />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <a href="#main" className="skip-link">
        Skip to main content
      </a>
      <PassportRuntime />
      <InstallRuntime />
      <HomePendingGate />
      <SiteHeader />
      <SessionNotices />
      <main id="main" tabIndex={-1}>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
      </main>
      <SiteFooter />
      <ConsentNotice />
    </QueryClientProvider>
  );
}
