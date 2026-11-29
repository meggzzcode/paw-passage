import { createFileRoute } from "@tanstack/react-router";
import { BRAND } from "@/config/brand";
import { AppLink } from "@/components/shell/AppLink";
import { InfoPage } from "@/components/site/InfoPage";
import { ABOUT_BODY } from "@/components/site/about-content";
import { isRevealed } from "@/passport/starter";
import { members } from "@/passport/progress";
import { usePassport } from "@/passport/usePassport";
import { pageHead } from "@/lib/seo";

// Public "Our Story" is the ONE brand story page (/about redirects here). The personal timeline lives in My Passport.
export const Route = createFileRoute("/our-story")({
  head: () =>
    pageHead({
      title: "Our Story",
      description: "The story behind Paws & Passage and the Adventure Passport.",
      path: "/our-story",
    }),
  component: OurStory,
});

function OurStory() {
  const { ready, save } = usePassport();
  const hasProgress = ready && (members(save.done).length > 0 || isRevealed(save));
  return (
    <InfoPage
      title="Our Story"
      intro={BRAND.ourStory}
      body={ABOUT_BODY}
      lead={
        <figure className="pg-photo">
          <img
            src="/journal/activities-to-bond-with-your-dog.webp"
            alt="A woman smiling with a golden dog on a picnic blanket"
            width={1280}
            height={720}
            decoding="async"
          />
        </figure>
      }
    >
      {hasProgress && (
        <p className="mt-8">
          <AppLink to="/passport" hash="memories" className="pa-linkbtn">
            See your memories in My Passport
          </AppLink>
        </p>
      )}
    </InfoPage>
  );
}
