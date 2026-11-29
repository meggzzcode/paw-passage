import { createFileRoute, redirect } from "@tanstack/react-router";

// One story page: /about now lives at /our-story (the footer and menus link only there).
export const Route = createFileRoute("/about")({
  beforeLoad: () => {
    throw redirect({ to: "/our-story", statusCode: 301 });
  },
});
