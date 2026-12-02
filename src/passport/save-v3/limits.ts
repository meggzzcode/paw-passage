// Record-size limits for Save v3. v2 capped a whole record at 60,000 characters. The journal and the mirrored v2 `memories`
// both carry memory text, so the v3 ceiling is higher; the request body ceiling is raised to match (config.MAX_BODY_BYTES is 64 KB).
export const MAX_RECORD_CHARS_V3 = 180_000;
export const MAX_SAVE_BODY_BYTES = 192 * 1024;
export const MAX_JOURNAL_LIVE = 200; // live (not tombstoned) entries
export const MAX_JOURNAL_RECORDS = 320; // live plus tombstones
export const TOMBSTONE_TTL_MS = 90 * 24 * 3600_000; // tombstones are compacted after 90 days
export const MAX_ENTRY_TEXT = 280;
export const MAX_PROFILE_CONTAINER_CHARS = 8_000;
export const MAX_ID_LEN = 80;
export const CANON_RE = /^(adv-[a-z0-9]{6}|lib-[a-z0-9-]{3,70})$/;
export const MEMORY_ID_RE =
  /^m-(?:[a-z2-7]{16}|legacy-(?:adv-[a-z0-9]{6}|lib-[a-z0-9-]{3,70})(?:-r[0-9]{1,5})?)$/;
export const MAX_REPEATS_PER_ADVENTURE = 10_000;
