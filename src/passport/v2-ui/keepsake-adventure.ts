// The existing keepsake editor (src/components/passport/Keepsake.tsx) is reused UNCHANGED. It was written for the old Adventure shape,
// so this builds the few fields it reads (id, title, objective, stamps, keepsake family/theme/headline) from a library adventure.
import { KEEPSAKE_FAMILY_LIST } from "@/passport/keepsake/themes";
import type { Adventure } from "@/passport/schema";
import type { PremiumCore } from "./api";

export function keepsakeAdventure(
  core: PremiumCore,
  stamps: readonly string[] = core.stamps ?? [],
): Adventure {
  const fam = core.keepsake?.family ?? "";
  return {
    id: core.id,
    title: core.title,
    objective: core.intro,
    stamps: [...stamps],
    keepsake: {
      family: (KEEPSAKE_FAMILY_LIST as readonly string[]).includes(fam) ? fam : "travel-postcard",
      ...(core.keepsake?.theme ? { theme: core.keepsake.theme } : {}),
      headline: core.title,
      subhead: "",
    },
  } as unknown as Adventure;
}
