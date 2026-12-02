import type { ReactNode } from "react";

/** Native details/summary accordion (spec component 25). Never put essential safety or stopping conditions inside one. */
export function P2Accordion({
  question,
  children,
  id,
}: {
  question: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  return (
    <details className="p2-acc" id={id}>
      <summary>{question}</summary>
      <div className="p2-ans">{children}</div>
    </details>
  );
}
