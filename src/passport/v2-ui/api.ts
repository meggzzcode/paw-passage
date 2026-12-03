// Client for the endpoints W6 wires (docs/PHASE6-ENGINE.md section 7, src/server/passport/api.ts):
//   POST /api/discovery/match      public, stateless preview match (no account, nothing stored)
//   GET  /api/library/catalogue    public projection: list, or ?id=<core id> for one public card (no instructions, ever)
//   GET  /api/library/premium      ENTITLED: resolved premium projection ({ok, version, library: PremiumCore[]})
//   GET  /api/library/engine       ENTITLED: engine facts ({ok, engine: EngineLibrary}); the paid Explore pick, version
//                                  compatibility and the library filters run the v2 engine over it client-side
// Premium data lives in memory only (never localStorage/sessionStorage/IndexedDB/Cache API), is tied to a request epoch so a late
// answer for a previous account is dropped, and is emptied on sign-out through registerPrivateStore.
import type { PublicCard } from "@/passport/library/types";
import type { EngineLibrary } from "@/passport/v2/library";
import { serializeMatchRequest } from "./request";
import { beginRequest, endRequest, getScope, registerPrivateStore } from "@/passport/isolation";

// ---------------------------------------------------------------- preview match

export type MatchVersion = {
  editionId: string;
  label: string;
  setting: string;
  durationMin: [number, number];
  costUsd: [number, number];
  transport: string;
  supervision: string;
};
export type AskItem = {
  key: string;
  question: string;
  options: { value: string; label: string }[];
};
export type MatchOutcome =
  | {
      kind: "match";
      coreId: string;
      version: MatchVersion;
      card: PublicCard;
      reasons: string[];
      conditions: string[];
      alternativesRemaining: number;
    }
  | { kind: "ask"; ask: AskItem[] }
  | { kind: "no_match"; reason: string; relax: string[] }
  | { kind: "unavailable"; status: number };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";
const strs = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
const pair = (v: unknown, d: [number, number]): [number, number] =>
  Array.isArray(v) && typeof v[0] === "number" && typeof v[1] === "number" ? [v[0], v[1]] : d;

/** Parses the match response defensively; anything unexpected is "unavailable", never a made-up recommendation. */
export function parseMatch(status: number, body: unknown): MatchOutcome {
  if (status !== 200 || !isObj(body) || body["ok"] !== true) return { kind: "unavailable", status };
  const state = body["state"];
  if (state === "no_match")
    return {
      kind: "no_match",
      reason: String(body["reason"] ?? "none_eligible"),
      relax: strs(body["relax"]),
    };
  if (state === "needs_clarification" && Array.isArray(body["ask"])) {
    const ask: AskItem[] = [];
    for (const a of body["ask"]) {
      if (!isObj(a) || typeof a["key"] !== "string" || typeof a["question"] !== "string") continue;
      const options = Array.isArray(a["options"])
        ? a["options"]
            .filter((o): o is Record<string, unknown> => isObj(o))
            .map((o) => ({ value: String(o["value"]), label: String(o["label"]) }))
        : [];
      ask.push({ key: a["key"], question: a["question"], options });
    }
    return ask.length ? { kind: "ask", ask: ask.slice(0, 2) } : { kind: "unavailable", status };
  }
  const m = body["match"];
  if (state === "match" && isObj(m) && isObj(m["version"]) && isObj(m["card"])) {
    const v = m["version"];
    const card = m["card"] as unknown as PublicCard;
    if (typeof m["coreId"] !== "string" || typeof card.title !== "string")
      return { kind: "unavailable", status };
    return {
      kind: "match",
      coreId: m["coreId"],
      version: {
        editionId: String(v["editionId"]),
        label: String(v["label"] ?? ""),
        setting: String(v["setting"] ?? "either"),
        durationMin: pair(v["durationMin"], [0, 0]),
        costUsd: pair(v["costUsd"], [0, 0]),
        transport: String(v["transport"] ?? "none"),
        supervision: String(v["supervision"] ?? ""),
      },
      card,
      reasons: strs(m["reasons"]).slice(0, 3),
      conditions: strs(m["conditions"]),
      alternativesRemaining:
        typeof body["alternativesRemaining"] === "number" ? body["alternativesRemaining"] : 0,
    };
  }
  return { kind: "unavailable", status };
}

export async function postMatch(req: unknown, signal?: AbortSignal): Promise<MatchOutcome> {
  const body = serializeMatchRequest(req);
  if (!body) return { kind: "unavailable", status: 400 };
  try {
    const res = await fetch("/api/discovery/match", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      credentials: "omit",
      cache: "no-store",
      ...(signal ? { signal } : {}),
    });
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      /* not JSON */
    }
    return parseMatch(res.status, json);
  } catch {
    return { kind: "unavailable", status: 0 };
  }
}

// ---------------------------------------------------------------- public catalogue

export type CatalogueItem = {
  id: string;
  title: string;
  collection: string;
  hook: string;
  duration: string;
  cost: string;
  setting: string;
  /** PUBLIC structured facts (when the server provides them): used only for the browse filters. */
  structured?: {
    setting: string;
    durationMin: [number, number];
    prepMin: number;
    costUsd: [number, number];
    transport: string;
  };
};
export type Catalogue = {
  items: CatalogueItem[];
  collections: { id: string; available: number }[];
};
export type CatalogueResult = { ok: true; data: Catalogue } | { ok: false; status: number };

let catalogueMemo: Promise<CatalogueResult> | null = null;
const cardMemo = new Map<string, Promise<PublicCard | null>>();

export function loadCatalogue(): Promise<CatalogueResult> {
  catalogueMemo ??= (async (): Promise<CatalogueResult> => {
    try {
      const res = await fetch("/api/library/catalogue", { credentials: "omit" });
      if (!res.ok) return { ok: false, status: res.status };
      const j = (await res.json()) as unknown;
      if (!isObj(j) || !Array.isArray(j["items"])) return { ok: false, status: 502 };
      const items = (j["items"] as unknown[])
        .filter((x): x is Record<string, unknown> => isObj(x) && typeof x["id"] === "string")
        .map((x) => ({
          id: String(x["id"]),
          title: String(x["title"] ?? ""),
          collection: String(x["collection"] ?? ""),
          hook: String(x["hook"] ?? ""),
          duration: String(x["duration"] ?? ""),
          cost: String(x["cost"] ?? ""),
          setting: String(x["setting"] ?? ""),
          ...(isObj(x["structured"]) && Array.isArray(x["structured"]["durationMin"])
            ? {
                structured: {
                  setting: String(x["structured"]["setting"] ?? "either"),
                  durationMin: pair(x["structured"]["durationMin"], [0, 0]),
                  prepMin: Number(x["structured"]["prepMin"] ?? 0),
                  costUsd: pair(x["structured"]["costUsd"], [0, 0]),
                  transport: String(x["structured"]["transport"] ?? "none"),
                },
              }
            : {}),
        }));
      const collections = Array.isArray(j["collections"])
        ? (j["collections"] as unknown[])
            .filter((x): x is Record<string, unknown> => isObj(x))
            .map((x) => ({ id: String(x["id"]), available: Number(x["available"] ?? 0) }))
        : [];
      return { ok: true, data: { items, collections } };
    } catch {
      return { ok: false, status: 0 };
    }
  })().then((r) => {
    if (!r.ok) catalogueMemo = null; // a failure is retried on the next call
    return r;
  });
  return catalogueMemo;
}

export function loadCard(id: string): Promise<PublicCard | null> {
  if (!/^lib-[a-z0-9-]{1,100}$/.test(id)) return Promise.resolve(null);
  let p = cardMemo.get(id);
  if (!p) {
    p = (async () => {
      try {
        const res = await fetch(`/api/library/catalogue?id=${encodeURIComponent(id)}`, {
          credentials: "omit",
        });
        if (!res.ok) return null;
        const j = (await res.json()) as unknown;
        return isObj(j) && isObj(j["card"]) ? (j["card"] as unknown as PublicCard) : null;
      } catch {
        return null;
      }
    })().then((c) => {
      if (!c) cardMemo.delete(id);
      return c;
    });
    cardMemo.set(id, p);
  }
  return p;
}

// ---------------------------------------------------------------- entitled data (memory only)

export type PremiumStep = { n: number; heading: string | null; body: string };
export type PremiumInstructions = {
  form: string;
  steps: PremiumStep[];
  specifics: string | null;
  safety: string | null;
  pause: string[];
  ending: string;
  capture: string;
};
export type PremiumEdition = {
  id: string;
  name: string;
  instructions: PremiumInstructions | null;
  materials: string[];
  clarify: { key: string; text: string }[];
};
export type PremiumCore = {
  id: string;
  collection: string;
  title: string;
  intro: string;
  before: string[];
  coreSteps: PremiumStep[];
  memoryPrompt: string[];
  editions: PremiumEdition[];
  /** Optional fields W6 may add (stamp ids and keepsake family for the core). Tolerated when absent. */
  stamps?: string[];
  keepsake?: { family: string; theme: string | null };
};

function parseStep(x: unknown): PremiumStep | null {
  if (!isObj(x) || typeof x["body"] !== "string") return null;
  return {
    n: Number(x["n"] ?? 0),
    heading: typeof x["heading"] === "string" ? x["heading"] : null,
    body: x["body"],
  };
}
function parseInstructions(x: unknown): PremiumInstructions | null {
  if (!isObj(x)) return null;
  return {
    form: String(x["form"] ?? "numbered"),
    steps: (Array.isArray(x["steps"]) ? x["steps"] : [])
      .map(parseStep)
      .filter((s): s is PremiumStep => !!s),
    specifics: typeof x["specifics"] === "string" ? x["specifics"] : null,
    safety: typeof x["safety"] === "string" ? x["safety"] : null,
    pause: strs(x["pause"]),
    ending: String(x["ending"] ?? ""),
    capture: String(x["capture"] ?? ""),
  };
}
/** Keeps only well-formed cores. Never throws. */
export function parsePremium(raw: unknown): PremiumCore[] {
  if (!Array.isArray(raw)) return [];
  const out: PremiumCore[] = [];
  for (const c of raw) {
    if (!isObj(c) || typeof c["id"] !== "string" || !/^lib-[a-z0-9-]+$/.test(c["id"])) continue;
    const editions: PremiumEdition[] = [];
    for (const e of Array.isArray(c["editions"]) ? c["editions"] : []) {
      if (!isObj(e) || typeof e["id"] !== "string") continue;
      editions.push({
        id: e["id"],
        name: String(e["name"] ?? ""),
        instructions: parseInstructions(e["instructions"]),
        materials: strs(e["materials"]),
        clarify: (Array.isArray(e["clarify"]) ? e["clarify"] : [])
          .filter((q): q is Record<string, unknown> => isObj(q))
          .map((q) => ({ key: String(q["key"]), text: String(q["text"]) })),
      });
    }
    const kp = c["keepsake"];
    out.push({
      id: c["id"],
      collection: String(c["collection"] ?? ""),
      title: String(c["title"] ?? ""),
      intro: String(c["intro"] ?? ""),
      before: strs(c["before"]),
      coreSteps: (Array.isArray(c["coreSteps"]) ? c["coreSteps"] : [])
        .map(parseStep)
        .filter((s): s is PremiumStep => !!s),
      memoryPrompt: strs(c["memoryPrompt"]),
      editions,
      ...(Array.isArray(c["stamps"]) ? { stamps: strs(c["stamps"]) } : {}),
      ...(isObj(kp) && typeof kp["family"] === "string"
        ? {
            keepsake: {
              family: kp["family"],
              theme: typeof kp["theme"] === "string" ? kp["theme"] : null,
            },
          }
        : {}),
    });
  }
  return out;
}

export type EntitledData = { premium: PremiumCore[]; engine: EngineLibrary | null };
export type EntitledResult =
  | { ok: true; data: EntitledData }
  | { ok: false; reason: "not_entitled" | "paused" | "unavailable" | "stale" };

let entitledMemo: { tag: string | null; epoch: number; data: EntitledData } | null = null;
registerPrivateStore(() => {
  entitledMemo = null;
});
export const clearEntitledMemory = (): void => {
  entitledMemo = null;
};

/** Loads the premium library (and the engine facts when the server offers them). Result is dropped when the account changed meanwhile. */
export async function loadEntitled(): Promise<EntitledResult> {
  const t = beginRequest();
  const scope = getScope();
  if (entitledMemo && entitledMemo.tag === scope.tag && entitledMemo.epoch === scope.epoch) {
    endRequest(t);
    return { ok: true, data: entitledMemo.data };
  }
  try {
    const res = await fetch("/api/library/premium", {
      credentials: "same-origin",
      cache: "no-store",
      signal: t.signal,
    });
    if (res.status === 503) return { ok: false, reason: "paused" };
    if (res.status === 401 || res.status === 403) return { ok: false, reason: "not_entitled" };
    if (!res.ok) return { ok: false, reason: "unavailable" };
    const j = (await res.json()) as unknown;
    const premium = parsePremium(isObj(j) ? j["library"] : null);
    let engine: EngineLibrary | null = null;
    if (
      isObj(j) &&
      isObj(j["engine"]) &&
      Array.isArray((j["engine"] as Record<string, unknown>)["cores"])
    )
      engine = j["engine"] as unknown as EngineLibrary;
    else {
      try {
        const er = await fetch("/api/library/engine", {
          credentials: "same-origin",
          cache: "no-store",
          signal: t.signal,
        });
        if (er.ok) {
          const ej = (await er.json()) as unknown;
          if (
            isObj(ej) &&
            isObj(ej["engine"]) &&
            Array.isArray((ej["engine"] as Record<string, unknown>)["cores"])
          )
            engine = ej["engine"] as unknown as EngineLibrary;
        }
      } catch {
        /* the engine endpoint is optional until W6 adds it */
      }
    }
    const now = getScope();
    if (now.tag !== scope.tag || now.epoch !== scope.epoch) return { ok: false, reason: "stale" };
    const data = { premium, engine };
    entitledMemo = { tag: scope.tag, epoch: scope.epoch, data };
    return { ok: true, data };
  } catch {
    return { ok: false, reason: t.signal.aborted ? "stale" : "unavailable" };
  } finally {
    endRequest(t);
  }
}

/** Test helper. */
export function _resetApiForTests(): void {
  catalogueMemo = null;
  cardMemo.clear();
  entitledMemo = null;
}
