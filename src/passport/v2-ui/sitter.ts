// Copy-only sitter instructions (Prompt 09 section 34). Text only: no account, no link service, no printable. It carries the
// selected version's instructions, familiar materials, owner-approved rewards, restrictions, supervision and stopping conditions
// and NOTHING about the account, memories or any other adventure.
import type { PremiumEdition } from "./api";
import { withDogName } from "./wording";

export function sitterText(opts: {
  title: string;
  edition: PremiumEdition;
  dogName?: string | undefined;
  rewards: string[];
  supervision: string;
  restrictions: string[];
  pause: string[];
}): string {
  const ins = opts.edition.instructions;
  const n = (s: string) => withDogName(s, opts.dogName);
  const lines: string[] = [];
  lines.push(`${opts.title} (${opts.edition.name})`);
  lines.push("");
  lines.push(`Supervision: ${opts.supervision}`);
  if (opts.edition.materials.length) {
    lines.push("", "What to have ready (familiar items only):");
    for (const m of opts.edition.materials) lines.push(`- ${n(m)}`);
  }
  if (opts.rewards.length)
    lines.push("", `Rewards the owner has approved: ${opts.rewards.join(", ")}`);
  if (ins?.steps.length) {
    lines.push("", "Steps:");
    for (const s of ins.steps)
      lines.push(`${s.n}. ${s.heading ? `${s.heading}: ` : ""}${n(s.body)}`);
  }
  if (opts.restrictions.length) {
    lines.push("", "Please keep in mind:");
    for (const r of opts.restrictions) lines.push(`- ${n(r)}`);
  }
  if (ins?.safety) lines.push("", n(ins.safety));
  if (opts.pause.length) {
    lines.push("", "Stop when:");
    for (const p of opts.pause) lines.push(`- ${n(p)}`);
  }
  if (ins?.ending) lines.push("", `Finish: ${n(ins.ending)}`);
  return lines.join("\n");
}
