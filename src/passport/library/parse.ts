// Stage 1: deterministic structural parser for the final adventure library Markdown. No fuzzy matching: every structure is found by
// an exact heading or fence pattern; a missing structure is reported as an error, never guessed. Pure function of its input.

export interface RawStep {
  n: number;
  heading: string | null;
  body: string;
}
export interface RawEdition {
  code: string; // E1..E5
  name: string;
  id: string;
  headingHeld: boolean;
  /** Numbered steps found in the edition's own text (the actual authored instruction sequence). */
  steps: RawStep[];
  /** Non-numbered text of the edition block (compatibility, safety, stopping point, inheritance statements). */
  prose: string[];
  /** True when the edition declares that it takes the core experience steps (section D) with its own specifics. */
  inheritsCoreSteps: boolean;
  /** Text after "with these specifics" etc. when inheritance is declared. */
  specifics: string | null;
  /** A single-line "Resolved sequence: a, b, c." edition (compact format used by some collections); null when numbered steps exist. */
  proseSequence: string | null;
  safety: string | null;
  meta: Record<string, unknown> | null;
}
export interface RawCore {
  ref: string;
  title: string;
  headingSuffix: string;
  id: string;
  collectionName: string;
  secondaryNames: string[];
  statusText: string;
  sections: Record<string, string[]>; // A..J -> raw lines
  fieldsA: Record<string, string>;
  stepsD: RawStep[];
  editions: RawEdition[];
  meta: Record<string, unknown> | null;
  metaEditionOrphans: Record<string, unknown>[];
}
export interface RawLegacyRow {
  legacyId: string;
  title: string;
  access: string;
  successorRef: string | null;
  successorId: string | null;
  relationship: string;
  countsText: string;
  legacyOnlyText: string;
  safetyFlags: string[];
}
export interface ParsedLibrary {
  cores: RawCore[];
  indexRows: {
    ref: string;
    title: string;
    collection: string;
    id: string;
    status: string;
    editions: string;
    pool: string;
    replacement: string;
  }[];
  previewPoolRefs: string[];
  stampTable: Record<string, string[]>; // slug -> refs
  keepsakeRows: { ref: string; family: string; theme: string | null }[];
  legacyRows: RawLegacyRow[];
  errors: string[];
}

const stepRe = /^(\d+)\.\s+(.*)$/;
function splitHeading(text: string): { heading: string | null; body: string } {
  const m = /^\*\*([^*]+?)\.?\*\*\s*(.*)$/.exec(text);
  return m
    ? { heading: m[1]!.trim(), body: (m[2] ?? "").trim() }
    : { heading: null, body: text.trim() };
}
function parseJsonLine(
  line: string,
  errors: string[],
  where: string,
): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(line);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    errors.push(`unparsable JSON in ${where}`);
    return null;
  }
}
const cell = (s: string) => s.trim().replace(/^`|`$/g, "");

export function parseLibrary(md: string): ParsedLibrary {
  const errors: string[] = [];
  const lines = md.split(/\r?\n/);
  const out: ParsedLibrary = {
    cores: [],
    indexRows: [],
    previewPoolRefs: [],
    stampTable: {},
    keepsakeRows: [],
    legacyRows: [],
    errors,
  };
  // locate top-level sections
  const secStart = new Map<number, number>();
  lines.forEach((l, i) => {
    const m = /^## (\d+)\. /.exec(l);
    if (m) secStart.set(Number(m[1]), i);
  });
  const secRange = (n: number): [number, number] => {
    const s = secStart.get(n);
    const e = secStart.get(n + 1);
    if (s === undefined) {
      errors.push(`missing section ${n}`);
      return [0, 0];
    }
    return [s, e ?? lines.length];
  };
  // section 3: index
  {
    const [s, e] = secRange(3);
    for (let i = s; i < e; i++) {
      const l = lines[i]!;
      if (!/^\| A\d{2} \|/.test(l)) continue;
      const c = l
        .split("|")
        .slice(1, -1)
        .map((x) => x.trim());
      if (c.length < 8) {
        errors.push(`index row malformed: ${c[0]}`);
        continue;
      }
      out.indexRows.push({
        ref: c[0]!,
        title: c[1]!,
        collection: c[2]!,
        id: cell(c[3]!),
        status: c[4]!,
        editions: c[5]!,
        pool: c[6]!,
        replacement: c[7]!,
      });
    }
  }
  // section 6: preview pool refs
  {
    const [s, e] = secRange(6);
    for (let i = s; i < e; i++) {
      const m = /^\*\*(A\d{2}) .*?\*\* \(`(lib-[^`]+)`;/.exec(lines[i]!);
      if (m) out.previewPoolRefs.push(m[1]!);
    }
  }
  // section 8: stamps and keepsakes
  {
    const [s, e] = secRange(8);
    for (let i = s; i < e; i++) {
      const l = lines[i]!;
      let m = /^\| `([a-z-]+)` \| \d+ \(([^)]*)/.exec(l);
      if (m) {
        // The table truncates long lists with an ellipsis; the authoritative per-core mapping is `stamp_map` in META-CORE.
        out.stampTable[m[1]!] = m[2]!
          .split(",")
          .map((x) => x.trim())
          .filter((x) => /^A\d{2}$/.test(x));
        continue;
      }
      m = /^\| (A\d{2}) \| ([a-z-]+) \| (.*?) \|\s*$/.exec(l);
      if (m) {
        const t = m[3]!.trim();
        out.keepsakeRows.push({
          ref: m[1]!,
          family: m[2]!,
          theme: t.startsWith("null") ? null : cell(t),
        });
      }
    }
  }
  // section 9: legacy rows
  {
    const [s, e] = secRange(9);
    for (let i = s; i < e; i++) {
      const l = lines[i]!;
      if (!/^\| adv-/.test(l)) continue;
      const c = l
        .split("|")
        .slice(1, -1)
        .map((x) => x.trim());
      if (c.length < 8) {
        errors.push(`legacy row malformed: ${c[0]}`);
        continue;
      }
      const succ = /^(A\d{2}) .*?\(`(lib-[^`]+)`\)/.exec(c[3]!);
      out.legacyRows.push({
        legacyId: c[0]!,
        title: c[1]!,
        access: c[2]!,
        successorRef: succ ? succ[1]! : null,
        successorId: succ ? succ[2]! : null,
        relationship: c[4]!,
        countsText: c[5]!,
        legacyOnlyText: c[6]!,
        safetyFlags: /^none flagged$/i.test(c[7]!)
          ? []
          : c[7]!
              .split(";")
              .map((x) => x.trim())
              .filter(Boolean),
      });
    }
  }
  // section 5: cores
  const [s5, e5] = secRange(5);
  const coreStarts: number[] = [];
  for (let i = s5; i < e5; i++) if (/^#### A\d{2} — /.test(lines[i]!)) coreStarts.push(i);
  coreStarts.forEach((start, k) => {
    let end = k + 1 < coreStarts.length ? coreStarts[k + 1]! : e5;
    for (let i = start + 1; i < end; i++)
      if (/^### Collection /.test(lines[i]!)) {
        end = i;
        break;
      }
    const block = lines.slice(start, end);
    const h = /^#### (A\d{2}) — (.*?)(?: \(([A-Z ]+[A-Z ,]*)\))?\s*$/.exec(block[0]!);
    if (!h) {
      errors.push(`core heading unparsable: ${block[0]}`);
      return;
    }
    const ref = h[1]!;
    const idLine =
      /^`(lib-[^`]+)` · Collection: (.*?) · Secondary tags: (.*?) · Status: (.*)$/.exec(
        block[1] ?? "",
      );
    if (!idLine) {
      errors.push(`${ref}: identity line unparsable`);
      return;
    }
    const core: RawCore = {
      ref,
      title: h[2]!.trim(),
      headingSuffix: h[3] ?? "",
      id: idLine[1]!,
      collectionName: idLine[2]!.trim(),
      secondaryNames: idLine[3]!
        .split(",")
        .map((x) => x.trim())
        .filter((x) => x && x !== "none"),
      statusText: idLine[4]!.trim(),
      sections: {},
      fieldsA: {},
      stepsD: [],
      editions: [],
      meta: null,
      metaEditionOrphans: [],
    };
    // sections A..J
    let cur: string | null = null;
    let inFence = false;
    for (let i = 2; i < block.length; i++) {
      const l = block[i]!;
      if (l.startsWith("```")) inFence = !inFence;
      const sm = !inFence ? /^##### ([A-J])\. /.exec(l) : null;
      if (sm) {
        cur = sm[1]!;
        core.sections[cur] = [];
        continue;
      }
      if (cur) core.sections[cur]!.push(l);
    }
    for (const L of "ABCDEFGHIJ")
      if (!core.sections[L]) errors.push(`${ref}: missing section ${L}`);
    // section A fields
    for (const l of core.sections["A"] ?? []) {
      const m = /^- \*\*([^*]+?):\*\*\s*(.*)$/.exec(l);
      if (m) core.fieldsA[m[1]!.trim()] = m[2]!.trim();
    }
    // section D steps
    for (const l of core.sections["D"] ?? []) {
      const m = stepRe.exec(l);
      if (m) {
        const sh = splitHeading(m[2]!);
        core.stepsD.push({ n: Number(m[1]), ...sh });
      } else if (l.trim() && core.stepsD.length && !/^\s*$/.test(l) && !/^\*\*/.test(l))
        core.stepsD[core.stepsD.length - 1]!.body += " " + l.trim();
    }
    // section J metadata
    const jl = core.sections["J"] ?? [];
    let mode: "c" | "e" | null = null;
    let buf: string[] = [];
    const eds: Record<string, unknown>[] = [];
    for (const l of jl) {
      if (/^```json META-CORE/.test(l)) {
        mode = "c";
        buf = [];
        continue;
      }
      if (/^```json META-ED/.test(l)) {
        mode = "e";
        buf = [];
        continue;
      }
      if (mode && l.startsWith("```")) {
        if (mode === "c") core.meta = parseJsonLine(buf.join("\n"), errors, `${ref} META-CORE`);
        else
          for (const b of buf)
            if (b.trim()) {
              const o = parseJsonLine(b, errors, `${ref} META-ED`);
              if (o) eds.push(o);
            }
        mode = null;
        continue;
      }
      if (mode) buf.push(l);
    }
    // section E editions
    const el = core.sections["E"] ?? [];
    const estarts: number[] = [];
    el.forEach((l, i) => {
      if (/^###### E\d+ — /.test(l)) estarts.push(i);
    });
    estarts.forEach((si, ei) => {
      const eend = ei + 1 < estarts.length ? estarts[ei + 1]! : el.length;
      const eb = el.slice(si, eend);
      const eh = /^###### (E\d+) — (.+?)\s*\(`(lib-[^`]+)`\)(?: — (HELD))?\s*$/.exec(eb[0]!);
      if (!eh) {
        errors.push(`${ref}: edition heading unparsable: ${eb[0]!.slice(0, 60)}`);
        return;
      }
      const ed: RawEdition = {
        code: eh[1]!,
        name: eh[2]!.trim(),
        id: eh[3]!,
        headingHeld: eh[4] === "HELD",
        steps: [],
        prose: [],
        inheritsCoreSteps: false,
        specifics: null,
        proseSequence: null,
        safety: null,
        meta: null,
      };
      let inSteps = false;
      for (const l of eb.slice(1)) {
        const nm = /^\s{2,}(\d+)\.\s+(.*)$/.exec(l);
        if (nm) {
          const sh = splitHeading(nm[2]!);
          ed.steps.push({ n: Number(nm[1]), ...sh });
          inSteps = true;
          continue;
        }
        if (inSteps && /^\s{3,}\S/.test(l) && ed.steps.length) {
          ed.steps[ed.steps.length - 1]!.body += " " + l.trim();
          continue;
        }
        if (!l.trim()) continue;
        inSteps = false;
        ed.prose.push(l.replace(/^- /, "").trim());
      }
      ed.safety = ed.prose.find((p) => /^(\*\*)?Safety( conditions)?[:.]/.test(p)) ?? null;
      const inh = ed.prose.find(
        (p) =>
          /section D|as in the experience|steps? in D\b/i.test(p) &&
          /sequence|steps|firsts|as in/i.test(p),
      );
      if (inh && ed.steps.length === 0) {
        ed.inheritsCoreSteps = true;
        ed.specifics = inh;
      } else if (ed.steps.length === 0) {
        const ps = ed.prose.map((p) => /^Resolved sequence[:.]\s*(\S.*)$/.exec(p)).find((m) => m);
        if (ps) ed.proseSequence = ps[1]!;
      }
      core.editions.push(ed);
    });
    // metadata of editions: attach by id
    for (const m of eds) {
      const ed = core.editions.find((x) => x.id === m["id"]);
      if (ed) ed.meta = m;
      else core.metaEditionOrphans.push(m);
    }
    out.cores.push(core);
  });
  if (out.cores.length === 0) errors.push("no cores found");
  return out;
}
