import { growthOf } from './growth';
import type { SceneLayout } from './layouts';

/** Stake heights by the wall's look (growth.ts): taller as the wall grows. */
const STAKE_HEIGHTS = [13, 17, 20] as const;
const STAKE_WIDTH = 6.4;
/** About one stake every this many units along the wall; fewer on phones, where they would run together. */
const STAKE_SPACING = { wide: 10, compact: 13 } as const;
/** No stakes this far left and right of the gate. */
const GATE_HALF_WIDTH = 40;

/**
 * One stake, its tip and its shaft: from stakes-fence by Delapouite, https://game-icons.net, licensed under
 * CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). Changed: one stake of the fence, stretched to the
 * wall's heights. Corners from the middle of its foot, in shares of its width and height.
 */
const STAKE: readonly (readonly (readonly [number, number])[])[] = [
  [
    [0.125, -1.0],
    [-0.395, -0.57],
    [0.05, -0.436],
    [0.484, -0.561],
  ],
  [
    [-0.435, -0.482],
    [-0.5, 0.0],
    [0.457, -0.007],
    [0.5, -0.467],
    [0.045, -0.337],
  ],
];

/**
 * The palisade, one path per stake, the back half to draw behind the buildings and the front half in front of
 * them. Undefined while the wall is at level 0: then it is a dashed oval.
 */
export function palisade(layout: SceneLayout, level: number): { back: string[]; front: string[] } | undefined {
  if (level === 0) {
    return undefined;
  }
  const k = layout.scale;
  const height = STAKE_HEIGHTS[growthOf('WALL', level).look] * k;
  const { cx, cy, rx, ry } = layout.wall;
  const spacing = (k === 1 ? STAKE_SPACING.wide : STAKE_SPACING.compact) * k;
  const count = Math.floor((2 * Math.PI * Math.sqrt((rx * rx + ry * ry) / 2)) / spacing);
  const halves: { back: string[]; front: string[] } = { back: [], front: [] };
  // from the top round to the bottom, so each stake stands in front of the ones behind it
  const order = Array.from({ length: count }, (_, i) => (2 * Math.PI * i) / count).sort(
    (a, b) => Math.sin(a) - Math.sin(b),
  );
  for (const angle of order) {
    const x = cx + rx * Math.cos(angle);
    const y = cy + ry * Math.sin(angle);
    const inFront = y > cy;
    if (inFront && Math.abs(x - cx) < GATE_HALF_WIDTH * k) {
      continue;
    }
    halves[inFront ? 'front' : 'back'].push(
      STAKE.map(
        (corners) =>
          `M${corners.map(([sx, sy]) => `${f(x + sx * STAKE_WIDTH * k)} ${f(y + 3 + sy * height)}`).join('L')}Z`,
      ).join(''),
    );
  }
  return halves;
}

function f(value: number): string {
  return (Math.round(value * 100) / 100).toString();
}
