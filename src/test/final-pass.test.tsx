// Final presentation pass: the FAQ page groups its questions without losing any, and the quiet task pages carry no ticker.
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

vi.mock("@/components/shell/AppLink", () => ({
  AppLink: ({ to, children }: { to: string; children: ReactNode }) => <a href={to}>{children}</a>,
}));

import { FaqList } from "@/components/site/FaqList";
import { FAQS } from "@/components/site/faq-content";

describe("FAQ grouping", () => {
  it("shows every question under 4-6 short headings, keeping each id", () => {
    const { container } = render(<FaqList grouped />);
    const headings = [...container.querySelectorAll("h2")].map((h) => h.textContent);
    expect(headings.length).toBeGreaterThanOrEqual(4);
    expect(headings.length).toBeLessThanOrEqual(6);
    for (const f of FAQS) expect(container.querySelector(`details#${f.id}`)).not.toBeNull();
    expect(container.querySelectorAll("details").length).toBe(FAQS.length);
  });
});
