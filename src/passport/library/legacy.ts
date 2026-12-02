// Legacy mapping table (Prompt 09 section 23, inventory only). All 117 legacy ids are retained. The Phase 3 proposed equivalences are
// NOT approved: `approvedCompletionEquivalence` is false for every row unless an explicit approval is supplied. Original completion,
// memory, favorites and rewards are always preserved by the consumer; no successor completion is ever awarded from this table alone.
import type { ParsedLibrary } from "./parse.ts";
import type { CoreRecord, Issue, LegacyRecord } from "./types.ts";
import { LEGACY_ID_RE } from "./vocab.ts";

export function buildLegacy(
  p: ParsedLibrary,
  cores: CoreRecord[],
  approvals: Readonly<Record<string, true>> = {},
): { rows: LegacyRecord[]; issues: Issue[] } {
  const issues: Issue[] = [];
  const byId = new Map(cores.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const rows: LegacyRecord[] = [];
  for (const r of p.legacyRows) {
    if (!LEGACY_ID_RE.test(r.legacyId))
      issues.push({ code: "legacy_id_format", detail: r.legacyId });
    if (seen.has(r.legacyId)) issues.push({ code: "legacy_duplicate", detail: r.legacyId });
    seen.add(r.legacyId);
    const rel = /^Equivalent \(edition-level\)/.test(r.relationship)
      ? "equivalent_edition_level"
      : /^Equivalent/.test(r.relationship)
        ? "equivalent"
        : /^Incorporated/.test(r.relationship)
          ? "incorporated"
          : /^Legacy-only/.test(r.relationship)
            ? "legacy_only"
            : null;
    if (!rel) {
      issues.push({ code: "legacy_relationship", detail: r.legacyId });
      continue;
    }
    const succ = r.successorId ? byId.get(r.successorId) : undefined;
    if (r.successorId && !succ)
      issues.push({ code: "legacy_successor_missing", detail: r.legacyId });
    if (rel === "legacy_only" && r.successorId)
      issues.push({ code: "legacy_only_with_successor", detail: r.legacyId });
    rows.push({
      legacyId: r.legacyId,
      title: r.title,
      access: r.access,
      relationship: rel,
      successorRef: r.successorRef,
      successorId: r.successorId,
      proposedCompletionEquivalence: rel === "equivalent" || rel === "equivalent_edition_level",
      approvedCompletionEquivalence:
        approvals[r.legacyId] === true &&
        (rel === "equivalent" || rel === "equivalent_edition_level"),
      keptOpenable: true, // original ids are never deleted; whether a restricted instruction is served is decided by restrictionFlags
      restrictionFlags: r.safetyFlags,
      successorCustomerVisible: succ ? succ.customerVisible : null,
    });
  }
  // cross-check the table against each core's own lineage lists
  for (const c of cores) {
    for (const id of c.legacy.equivalent) {
      const row = rows.find((x) => x.legacyId === id);
      if (!row || row.successorId !== c.id || !row.proposedCompletionEquivalence)
        issues.push({ code: "legacy_lineage_mismatch", detail: `${c.ref} equivalent ${id}` });
    }
    for (const id of c.legacy.incorporated) {
      const row = rows.find((x) => x.legacyId === id);
      if (!row || row.successorId !== c.id || row.relationship !== "incorporated")
        issues.push({ code: "legacy_lineage_mismatch", detail: `${c.ref} incorporated ${id}` });
    }
  }
  return { rows, issues };
}
