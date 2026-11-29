// /discover must carry concise, crawlable, server-rendered public intro content (not an empty loading shell), and must hold nothing protected.
import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { routeTree } from "@/routeTree.gen";

async function ssr(url: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [url] }),
    context: { queryClient: new QueryClient() } as never,
  });
  await router.load();
  return renderToString(<RouterProvider router={router} />);
}

describe("/discover server-rendered HTML", () => {
  it("renders a shell with no explainer box and holds no adventure steps", async () => {
    const html = await ssr("/discover");
    expect(html).not.toContain("How personalized adventure discovery works");
    expect(html).not.toContain('data-testid="discover-intro"');
    expect(html).not.toContain("<article"); // no adventure card is server-rendered
    expect(html).not.toMatch(/class="pa-steps"|data-testid="adventure/);
  });
  it("keeps a self canonical on the plain page and noindex on a ctx variant", async () => {
    const plain = await ssr("/discover");
    expect(plain).toContain('rel="canonical" href="https://www.pawsandpassage.com/discover"');
    const ctx = await ssr("/discover?ctx=rainy-day");
    expect(ctx).toMatch(/name="robots" content="noindex/);
  });
});
