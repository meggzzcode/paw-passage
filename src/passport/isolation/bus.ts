// Multi-tab sign-out and account switch. BroadcastChannel where available, plus a `storage` event fallback (write then remove a bus
// key), so a tab that is hidden, frozen or not mounted still learns of it. Never depends on component unmount.
export type AuthMessage = { t: "signout" | "switch"; tag?: string | null; epoch: number };
type Wire = AuthMessage & { from: string; n: number };
const CHANNEL = "pp-auth";
export const BUS_KEY = "pp.auth.bus.v1";
const tabId = Math.random().toString(36).slice(2);
let channel: { postMessage(m: unknown): void; close(): void } | null = null;
let counter = 0;

type Factory = (name: string) => {
  postMessage(m: unknown): void;
  close(): void;
  onmessage: ((e: { data: unknown }) => void) | null;
};
let factory: Factory | null = null;

export function broadcast(msg: AuthMessage): void {
  const wire: Wire = { ...msg, from: tabId, n: ++counter };
  try {
    channel?.postMessage(wire);
  } catch {
    /* channel closed */
  }
  try {
    window.localStorage.setItem(BUS_KEY, JSON.stringify(wire));
    window.localStorage.removeItem(BUS_KEY);
  } catch {
    /* blocked storage */
  }
}

/** Starts listening. `onRemote` is called for messages from OTHER tabs only. Returns a stop function. */
export function startBus(
  onRemote: (m: AuthMessage) => void,
  opts: { channelFactory?: Factory } = {},
): () => void {
  const seen = new Set<string>();
  const deliver = (w: unknown) => {
    const x = w as Partial<Wire> | null;
    if (
      !x ||
      (x.t !== "signout" && x.t !== "switch") ||
      x.from === tabId ||
      typeof x.epoch !== "number"
    )
      return;
    const key = `${x.from}:${x.n}`;
    if (seen.has(key)) return; // both transports may deliver the same message
    seen.add(key);
    onRemote({ t: x.t, tag: x.tag ?? null, epoch: x.epoch });
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key !== BUS_KEY || !e.newValue) return;
    try {
      deliver(JSON.parse(e.newValue));
    } catch {
      /* ignore malformed */
    }
  };
  window.addEventListener("storage", onStorage);
  const make =
    opts.channelFactory ??
    factory ??
    (typeof BroadcastChannel !== "undefined"
      ? (((n: string) => new BroadcastChannel(n)) as unknown as Factory)
      : null);
  if (make) {
    const c = make(CHANNEL);
    c.onmessage = (e) => deliver(e.data);
    channel = c;
  }
  return () => {
    window.removeEventListener("storage", onStorage);
    try {
      channel?.close();
    } catch {
      /* already closed */
    }
    channel = null;
  };
}
export const _setChannelFactoryForTests = (f: Factory | null) => void (factory = f);
