import { use } from 'react';
import { Casting } from './casting';
import s from './VillageScene.module.css';

/** What a shape is made of: one colour class of the picture each (VillageScene.module.css). */
export type Ink =
  | 'bannerGold'
  | 'bannerRed'
  | 'barn'
  | 'brick'
  | 'brickSide'
  | 'brickTop'
  | 'clay'
  | 'clayDeep'
  | 'dark'
  | 'glow'
  | 'gold'
  | 'green'
  | 'hay'
  | 'metal'
  | 'ore'
  | 'plaster'
  | 'red'
  | 'rock'
  | 'roof'
  | 'roofSide'
  | 'slate'
  | 'slateLight'
  | 'slateSide'
  | 'stone'
  | 'stoneDark'
  | 'stoneSide'
  | 'thatch'
  | 'tree'
  | 'treeLight'
  | 'treeShade'
  | 'window'
  | 'wood'
  | 'woodDark'
  | 'woodSide'
  | 'woodTop';

/** One drawing by an artist in its own units: 0, 0 is the middle of its lower edge, up is negative y. */
export interface PartArt {
  w: number;
  h: number;
  /** How wide the artist's gaps between two shapes are. */
  gap: number;
  /** Every outer shape: what the outline runs round and what throws the shadow. */
  edge: string;
  /** From back to front: the colour, whether the shape grows into the gaps around it, and its path. */
  layers: readonly (readonly [Ink, boolean, string])[];
}

/** How far the dark outline stands out around a drawing, in the picture's units. */
const OUTLINE = 1;
/** How wide the dark line between two shapes of a drawing is left. */
const LINE = 1.5;
/** Neighbouring shapes overlap by a hair, so no background shows through between them. */
const HAIR = 0.3;

/**
 * An artist's drawing on the ground at x, y, as wide as `w` or as tall as `h`. The gaps of the original are
 * closed by growing the shapes, down to an even dark line, so a small and a large drawing have the same outline.
 */
export function Part({
  of,
  x = 0,
  y = 0,
  w,
  h,
  flip = false,
  inks = {},
}: {
  of: PartArt;
  x?: number;
  y?: number;
  flip?: boolean;
  /** Other colours than the drawing's own: a slate roof on the tiled house. */
  inks?: Partial<Record<Ink, Ink>>;
} & ({ w: number; h?: undefined } | { w?: undefined; h: number })) {
  const casting = use(Casting);
  const k = w === undefined ? h / of.h : w / of.w;
  const grown = Math.max(HAIR / k, of.gap - LINE / k);
  const outline = Math.max(0, of.gap - LINE / k) + (2 * OUTLINE) / k;
  return (
    <g
      transform={`translate(${round(x)} ${round(y)}) scale(${flip ? '-' : ''}${round(k)}${flip ? ` ${round(k)}` : ''})`}
    >
      {/* widths are styles, never attributes: the picture outline's rule beats an attribute (VillageScene.module.css) */}
      <path className={s.edge} style={{ strokeWidth: round(outline) }} d={of.edge} />
      {!casting &&
        of.layers.map(([ink, grows, d], index) => (
          <path
            key={index}
            className={`${s.ink} ${s[inks[ink] ?? ink]}`}
            style={{ strokeWidth: grows ? round(grown) : 0 }}
            d={d}
          />
        ))}
    </g>
  );
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
