import type { VillageSummary } from '../api/queries/villages';
import type { components } from '../api/schema';

export type VillageTagColor = NonNullable<components['schemas']['VillageTagDto']['color']>;

/**
 * The colours a tag can have, in the order the server hands them out. No red, yellow or green: those mean
 * war, the main button and friends.
 */
export const villageTagColors = [
  'ORANGE',
  'PURPLE',
  'BLUE',
  'PINK',
  'CYAN',
  'GREY',
] as const satisfies readonly VillageTagColor[];

export interface VillageTagLook {
  tag: string;
  color: VillageTagColor;
}

/**
 * The player's own village tags (02-game-rules §26): 1 to 5 capital letters or digits, private.
 * The server decides; the web app shapes the input the same way before it sends it.
 */
export const VILLAGE_TAG_MAX_LENGTH = 5;

/** What the field keeps while typing: capitals and digits only (the server accepts A-Z and 0-9), at most 5. */
export function cleanVillageTag(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, VILLAGE_TAG_MAX_LENGTH);
}

/** The tags the villages use, each once, in alphabetical order. */
export function usedVillageTags(villages: readonly VillageSummary[]): string[] {
  const tags = new Set<string>();
  for (const village of villages) {
    if (village.tag !== null) {
      tags.add(village.tag);
    }
  }
  return [...tags].sort((a, b) => a.localeCompare(b));
}

/** The villages with this tag; `null` (the "All" chip) keeps them all. */
export function villagesWithTag(villages: readonly VillageSummary[], tag: string | null): VillageSummary[] {
  return tag === null ? [...villages] : villages.filter((village) => village.tag === tag);
}

/** The tag of one of the player's villages, by id; null for no tag or a village that isn't his. */
export function tagOfVillage(villages: readonly VillageSummary[], villageId: number): VillageTagLook | null {
  const village = villages.find((entry) => entry.id === villageId);
  return village === undefined ? null : tagLook(village);
}

/** The village's tag with its colour, null without one. */
export function tagLook(village: Pick<VillageSummary, 'tag' | 'tagColor'>): VillageTagLook | null {
  return village.tag === null ? null : { tag: village.tag, color: village.tagColor ?? 'GREY' };
}

/**
 * The colour the editor offers for `tag` on a village: the one the word has already, else the first one no
 * other tag uses (the server picks the same way when no colour is sent).
 */
export function suggestedTagColor(
  villages: readonly VillageSummary[],
  villageId: number,
  tag: string,
): VillageTagColor {
  const used = new Map<string, VillageTagColor>();
  for (const village of villages) {
    const look = tagLook(village);
    if (look !== null && (village.id !== villageId || look.tag === tag)) {
      used.set(look.tag, look.color);
    }
  }
  const known = used.get(tag);
  if (known !== undefined) {
    return known;
  }
  const uses = (color: VillageTagColor) => [...used.values()].filter((other) => other === color).length;
  return villageTagColors.reduce<VillageTagColor>((best, color) => (uses(color) < uses(best) ? color : best), 'ORANGE');
}

const FILTER_KEY = 'bannerfall.villageTagFilter';

/** The chip chosen in the village switcher, for this browser session (sessionStorage, like the village). */
export function loadVillageTagFilter(): string | null {
  try {
    return sessionStorage.getItem(FILTER_KEY);
  } catch {
    return null;
  }
}

export function saveVillageTagFilter(tag: string | null): void {
  try {
    if (tag === null) {
      sessionStorage.removeItem(FILTER_KEY);
    } else {
      sessionStorage.setItem(FILTER_KEY, tag);
    }
  } catch {
    // ignore: the switcher then opens on "All"
  }
}
