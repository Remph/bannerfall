/**
 * The last turn whose summary opened by itself on this device (or was passed over because the player was
 * typing). Per world and player: another round starts at turn 1 again.
 */
const STORAGE_KEY = 'bannerfall.turnSeen';

interface Seen {
  world: string;
  player: number;
  turn: number;
}

/** null: nothing seen of this round here yet. */
export function loadSummarySeen(world: string, player: number): number | null {
  try {
    const seen = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Seen> | null;
    return seen?.world === world && seen.player === player && typeof seen.turn === 'number' ? seen.turn : null;
  } catch {
    return null; // storage blocked, or not ours: the summary opens again after a reload
  }
}

export function saveSummarySeen(world: string, player: number, turn: number): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ world, player, turn } satisfies Seen));
  } catch {
    // private mode: it opens again after a reload
  }
}
