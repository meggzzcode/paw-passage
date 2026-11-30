import { describe, expect, it } from "vitest";
import { Route } from "@/routes/printables.$slug";
import { PRINTABLES } from "@/components/printables/data";

type Opts = { loader: (a: { params: { slug: string } }) => unknown };
const opts = Route.options as unknown as Opts;

describe("/printables/$slug status", () => {
  it("throws notFound (a real HTTP 404) for an unknown printable", () => {
    let thrown: unknown;
    try {
      opts.loader({ params: { slug: "nope" } });
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeTruthy();
    expect(JSON.stringify(thrown)).toContain("isNotFound");
  });
  it("loads every listed printable", () => {
    for (const p of PRINTABLES)
      expect(() => opts.loader({ params: { slug: p.slug } })).not.toThrow();
  });
});
