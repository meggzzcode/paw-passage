// Memory and repeat-event identities. A client generates the id ONCE when the event happens and re-sends the same id on every retry,
// so a retried request collapses into one entry. Derived ids are deterministic so migration is idempotent.
const B32 = "abcdefghijklmnopqrstuvwxyz234567";

/** "m-" + 16 base32 characters from a secure random source (injectable for tests). */
export function newMemoryId(rand: (n: number) => Uint8Array = secureBytes): string {
  const bytes = rand(16);
  let s = "m-";
  for (let i = 0; i < 16; i++) s += B32[(bytes[i] ?? 0) & 31];
  return s;
}
function secureBytes(n: number): Uint8Array {
  const a = new Uint8Array(n);
  globalThis.crypto.getRandomValues(a);
  return a;
}
export const legacyMemoryId = (adventure: string): string => `m-legacy-${adventure}`;
export const legacyRepeatId = (adventure: string, n: number): string =>
  `m-legacy-${adventure}-r${n}`;
