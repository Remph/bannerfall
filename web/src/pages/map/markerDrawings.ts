import { MEDIEVAL_ICONS } from '../../components/medievalIcons';
import { PLAIN_SIGNS } from '../../components/plainSigns';
import type { MarkerKind } from '../../game/mapMovements';

/** A sign on the map as the artist drew it: on a square canvas this wide, filled or as lines. */
interface MarkerDrawing {
  canvas: number;
  d: string;
  /** How wide the lines are; without it the shape is filled. */
  line?: number;
}

/**
 * The drawings of the movement badges. The canvas draws them with Path2D, the legend with an <svg>, so both look the
 * same. The crossed swords are the top bar's "troops" icon, the return is the rally point's "returning" arrow.
 */
export const MARKER_DRAWINGS: Record<MarkerKind, MarkerDrawing> = {
  attack: { canvas: 512, d: MEDIEVAL_ICONS.troops },
  noble: { canvas: 512, d: MEDIEVAL_ICONS.troops },
  support: { canvas: 512, d: MEDIEVAL_ICONS.sword },
  // wider than drawn: the badge is small
  return: { canvas: 24, d: PLAIN_SIGNS.returning, line: 3 },
};

/** How wide the drawing's canvas is in a badge, in the badge's radius. */
export const MARKER_SIZE = 1.4;

/**
 * The sheet of paper on a village with the player's own note, on a 24 × 24 canvas: file-text from Feather by Cole
 * Bemis (MIT, see plainSigns.ts), without its shortest line. `x`, `y`, `w`, `h`: the sheet's own box.
 */
export const NOTE_SHEET = {
  x: 4,
  y: 2,
  w: 16,
  h: 20,
  sheet: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z',
  fold: 'M14 2L14 8L20 8',
  writing: 'M16 13L8 13M16 17L8 17',
} as const;
