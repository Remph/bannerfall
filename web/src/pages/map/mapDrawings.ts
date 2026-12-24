import type { Point } from '../../game/mapView';
import type { Ink, PartArt } from '../village/scene/Part';
import { BUILDING_PARTS } from '../village/scene/buildingParts';
import { PLANT_PARTS } from '../village/scene/plantParts';
import { MAP_PARTS } from './mapParts';
import type { MapColors } from './mapDraw';

/*
 * The drawings on the map: villages, keeps, flags, trees, hills and mountains, put together from the shapes in
 * mapParts.ts, buildingParts.ts and plantParts.ts. Each is drawn once per size and colour into a picture of its
 * own, because its many paths are too slow for every frame of a pan. The picture is made for the exact number of
 * device pixels and laid on whole ones: scaled or shifted by half a pixel it would be blurred.
 */

/** What the drawings are made of, except what takes the owner's colour: the village picture's own colours. */
const INK_TOKENS = {
  dark: 'dark',
  gold: 'gold',
  plaster: 'plaster',
  rock: 'rock',
  stone: 'stone',
  stoneDark: 'rock-side',
  stoneSide: 'stone-side',
  window: 'window',
  wood: 'wood',
  woodDark: 'wood-dark',
} as const satisfies Partial<Record<Ink, string>>;

export type MapInks = Record<keyof typeof INK_TOKENS, string>;

export function readMapInks(style: CSSStyleDeclaration): MapInks {
  return Object.fromEntries(
    Object.entries(INK_TOKENS).map(([ink, token]) => [ink, style.getPropertyValue(`--village-${token}`).trim()]),
  ) as MapInks;
}

type Paint = Partial<Record<Ink, string>>;

/** A drawing on a field: its foot from the field's middle and its width, in fields. */
interface Placed {
  of: PartArt;
  x: number;
  y: number;
  w: number;
  flip?: boolean;
  paint?: Paint;
}

/** How far the outline stands out and the line between two shapes, in fields; at least this many device px. */
const OUTLINE = { share: 0.021, min: 0.6 } as const;
const LINE = { share: 0.026, min: 0.7 } as const;
/** Neighbouring shapes overlap by this much of the line, so no ground shows through between them. */
const HAIR = 0.2;

const paths = new Map<string, Path2D>();

export function pathOf(d: string): Path2D {
  let path = paths.get(d);
  if (path === undefined) {
    path = new Path2D(d);
    paths.set(d, path);
  }
  return path;
}

/**
 * An artist's drawing on its foot. The gaps of the original are closed by growing the shapes down to an even
 * `line`, and `outline` runs round it, both in the context's units, so small and large drawings match.
 */
function drawPart(
  ctx: CanvasRenderingContext2D,
  { of, x, y, w, flip = false, paint = {} }: Placed,
  colors: MapColors,
  outline: number,
  line: number,
): void {
  const scale = w / of.w;
  const grown = Math.max(0, of.gap - line / scale);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip ? -scale : scale, scale);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = colors.outline;
  ctx.lineWidth = grown + (2 * outline) / scale;
  ctx.stroke(pathOf(of.edge));
  for (const [ink, grows, d] of of.layers) {
    const color = paint[ink] ?? (colors.inks as Paint)[ink] ?? colors.outline;
    ctx.fillStyle = color;
    ctx.fill(pathOf(d));
    // a line of 0 would keep the width of the one before it
    if (grows && line > 0) {
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(grown, (line * HAIR) / scale);
      ctx.stroke(pathOf(d));
    }
  }
  ctx.restore();
}

/**
 * The village drawings by points (villageStage): what stands on the field, how wide the patch of the owner's
 * colour is, and the height at which a lord's flag stands on a roof or on the ground; in fields from the middle.
 */
const STAGES: ReadonlyArray<{ patch: number; flag: number; parts: readonly Placed[] }> = [
  { patch: 0.3, flag: 0.3, parts: [{ of: MAP_PARTS.hut, x: 0, y: 0.28, w: 0.5 }] },
  { patch: 0.41, flag: -0.02, parts: [{ of: MAP_PARTS.hamlet, x: 0, y: 0.3, w: 0.76 }] },
  { patch: 0.46, flag: -0.06, parts: [{ of: MAP_PARTS.village, x: 0, y: 0.35, w: 0.84 }] },
  { patch: 0.46, flag: 0.1, parts: [{ of: MAP_PARTS.church, x: 0, y: 0.33, w: 0.76 }] },
  { patch: 0.48, flag: -0.06, parts: [{ of: BUILDING_PARTS.gatehouse, x: 0, y: 0.34, w: 0.8 }] },
  {
    patch: 0.49,
    flag: -0.06,
    parts: [
      { of: BUILDING_PARTS.castle, x: 0, y: 0.29, w: 0.84 },
      { of: MAP_PARTS.house, x: -0.32, y: 0.36, w: 0.3 },
      { of: MAP_PARTS.house, x: 0.32, y: 0.36, w: 0.3, flip: true },
    ],
  },
];
/** The ground patch in the owner's colour under a village: below the middle, this flat, this strong. */
const PATCH = { y: 0.25, flat: 0.44, alpha: 0.5 } as const;

/** Pictures reach this far from the middle of a field, in fields. */
const FIELD_REACH = 0.8;

type Draw = (ctx: CanvasRenderingContext2D, outline: number, line: number) => void;

interface Pictures {
  byKey: Map<string, HTMLCanvasElement | undefined>;
  pixels: number;
}
/** Per set of colours (theme and mode). */
const pictures = new Map<string, Pictures>();
/** While zooming every step needs new pictures; past this many pixels the kept ones are dropped. */
const PIXELS_KEPT = 8_000_000;

/** The set of pictures for these colours. Worked out once per picture of the map, not for every tree. */
export function picturesOf(colors: MapColors): Pictures {
  const key = [
    colors.outline,
    colors.marker,
    colors.note,
    colors.bannerUsed,
    colors.tree,
    colors.treeShade,
    colors.treeLight,
    colors.conifer,
    ...Object.values(colors.inks),
  ].join();
  let kept = pictures.get(key);
  if (kept === undefined || kept.pixels > PIXELS_KEPT) {
    kept = { byKey: new Map(), pixels: 0 };
    pictures.set(key, kept);
  }
  return kept;
}

/**
 * Draws the picture `key` with its middle at `middle`: `unit` is one field (or a tree's radius) in CSS px, and the
 * picture reaches `reach` units to each side. `draw` gets a context in those units, 0, 0 in the middle.
 */
function drawPicture(
  ctx: CanvasRenderingContext2D,
  kept: Pictures,
  key: string,
  middle: Point,
  unit: number,
  reach: number,
  draw: Draw,
): void {
  const ratio = ctx.getTransform().a;
  const pixels = Math.max(1, Math.round(unit * ratio));
  const half = Math.ceil(pixels * reach);
  const id = `${key} ${pixels}`;
  let picture = kept.byKey.get(id);
  if (picture === undefined && !kept.byKey.has(id)) {
    const image = document.createElement('canvas');
    image.width = half * 2;
    image.height = half * 2;
    const own = image.getContext('2d');
    if (own !== null) {
      own.translate(half, half);
      own.scale(pixels, pixels);
      draw(own, Math.max(OUTLINE.share, OUTLINE.min / pixels), Math.max(LINE.share, LINE.min / pixels));
      picture = image;
      kept.pixels += half * half * 4;
    }
    kept.byKey.set(id, picture);
  }
  if (picture !== undefined) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(picture, Math.round(middle.x * ratio) - half, Math.round(middle.y * ratio) - half);
    ctx.restore();
  }
}

/** A village: the drawing of its stage with the roofs in the owner's colour, on a patch of that colour. */
export function drawVillage(
  ctx: CanvasRenderingContext2D,
  kept: Pictures,
  middle: Point,
  tile: number,
  stage: number,
  color: string,
  colors: MapColors,
): void {
  drawPicture(ctx, kept, `village ${stage} ${color}`, middle, tile, FIELD_REACH, (own, outline, line) => {
    const { patch, parts } = STAGES[stage] ?? STAGES[0]!;
    own.globalAlpha = PATCH.alpha;
    own.fillStyle = color;
    own.beginPath();
    own.ellipse(0, PATCH.y, patch, patch * PATCH.flat, 0, 0, Math.PI * 2);
    own.fill();
    own.globalAlpha = 1;
    for (const placed of parts) {
      // the castle has no roofs to its towers: their tops take the colour
      const paint: Paint = { roof: color, slate: color };
      if (placed.of === BUILDING_PARTS.castle) {
        paint.stoneSide = color;
      }
      drawPart(own, { ...placed, paint }, colors, outline, line);
    }
  });
}

/** A flag on its pole; the pole's foot is at x, y. */
function drawFlag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  colors: MapColors,
  outline: number,
  line: number,
): void {
  const { pole, cloth } = BUILDING_PARTS;
  drawPart(ctx, { of: pole, x, y, w: (height / pole.h) * pole.w }, colors, outline, line);
  const paint = { green: colors.marker };
  drawPart(
    ctx,
    { of: cloth, x: x + height * 0.5, y: y - height * 0.42, w: height * 0.9, paint },
    colors,
    outline,
    line,
  );
}

/** A banner keep: a fort on a hill in the owner's colour under a gold flag, instead of the village's houses. */
export function drawKeep(
  ctx: CanvasRenderingContext2D,
  kept: Pictures,
  middle: Point,
  tile: number,
  color: string,
  colors: MapColors,
): void {
  drawPicture(ctx, kept, `keep ${color}`, middle, tile, FIELD_REACH, (own, outline, line) => {
    const paint = { ...hillPaint(colors), gold: color, roof: color, plaster: color };
    drawPart(own, { of: MAP_PARTS.hillFort, x: 0, y: 0.35, w: 0.8, paint }, colors, outline, line);
    drawFlag(own, -0.13, -0.385, 0.19, colors, outline, line);
  });
}

/** The NPC lord's marker: a gold flag on the right of his village. */
export function drawPennant(
  ctx: CanvasRenderingContext2D,
  kept: Pictures,
  middle: Point,
  tile: number,
  stage: number,
  colors: MapColors,
): void {
  const { flag } = STAGES[stage] ?? STAGES[0]!;
  drawPicture(ctx, kept, `pennant ${flag}`, middle, tile, FIELD_REACH, (own, outline, line) =>
    drawFlag(own, 0.33, flag, 0.32, colors, outline, line),
  );
}

/**
 * A village whose banner chance the player used (the farm list's "Banner from …" pill): the game's banner, small
 * and faded, at the top left of the field, across from the lord's flag. Only on the detailed map; the village
 * panel says when the chance is back.
 */
export function drawUsedBanner(
  ctx: CanvasRenderingContext2D,
  kept: Pictures,
  middle: Point,
  tile: number,
  colors: MapColors,
): void {
  drawPicture(ctx, kept, 'used banner', middle, tile, FIELD_REACH, (own, outline, line) => {
    const { pole, banner } = BUILDING_PARTS;
    const paint = { bannerGold: colors.note, bannerRed: colors.bannerUsed };
    drawPart(own, { of: pole, x: -0.36, y: 0.12, w: 0.022 }, colors, outline, line);
    drawPart(own, { of: banner, x: -0.36, y: -0.07, w: 0.22, paint }, colors, outline, line);
  });
}

/** Two broadleaf trees, so a wood isn't one stamp. */
export type TreeShape = 'fir' | 'poplar' | 'leafy';

/** Each tree's height in its radii. */
const TREES = {
  fir: { of: PLANT_PARTS.pine, height: 2.3 },
  poplar: { of: PLANT_PARTS.poplar, height: 2 },
  leafy: { of: PLANT_PARTS.leafy, height: 2 },
} as const satisfies Record<TreeShape, { of: PartArt; height: number }>;
/** The trunk stands this far below a tree's middle, and its picture reaches this far, in radii. */
const TREE_FOOT = 0.85;
const TREE_REACH = 1.7;
const TREE_OUTLINE = 0.07;
/** A tree's radius goes up in steps of about a seventh, so a wood needs few pictures, each in its exact size. */
const TREE_STEP = 1.15;

/** A tree with its shadow; `middle` is the middle of its crown, `r` its radius in CSS px. */
export function drawTree(
  ctx: CanvasRenderingContext2D,
  kept: Pictures,
  shape: TreeShape,
  middle: Point,
  r: number,
  colors: MapColors,
): void {
  const radius = TREE_STEP ** Math.round(Math.log(r) / Math.log(TREE_STEP));
  drawPicture(ctx, kept, shape, middle, radius, TREE_REACH, (own) => {
    drawShadow(own, 0.25, TREE_FOOT, 0.95, 0.3, colors);
    const { of, height } = TREES[shape];
    const fir = shape === 'fir';
    const paint = {
      tree: fir ? colors.conifer : colors.tree,
      treeShade: colors.treeShade,
      treeLight: fir ? colors.tree : colors.treeLight,
    };
    // no lines inside a tree this small
    drawPart(own, { of, x: 0, y: TREE_FOOT, w: (height / of.h) * of.w, paint }, colors, TREE_OUTLINE, 0);
  });
}

/** Four hills, so a hilly stretch isn't one stamp. */
export type HillShape = 'double' | 'round' | 'low' | 'pointed';

/** How wide each is drawn, as a share of its width on the land. */
const HILLS = {
  double: { of: MAP_PARTS.hills, width: 1.15 },
  round: { of: MAP_PARTS.hill, width: 0.85 },
  low: { of: MAP_PARTS.knoll, width: 0.8 },
  pointed: { of: MAP_PARTS.pointedHill, width: 0.8 },
} as const satisfies Record<HillShape, { of: PartArt; width: number }>;
/** Hills are drawn in widths this far apart (in fields), so they need few pictures. */
const HILL_STEP = 0.2;
const HILL_REACH = 1;

/** A hill on its foot; `w` is its width in fields. */
export function drawHill(
  ctx: CanvasRenderingContext2D,
  kept: Pictures,
  shape: HillShape,
  foot: Point,
  tile: number,
  w: number,
  flip: boolean,
  colors: MapColors,
): void {
  const step = Math.round(w / HILL_STEP);
  drawPicture(ctx, kept, `${shape} hill ${step} ${flip}`, foot, tile, HILL_REACH, (own, outline, line) => {
    const { of, width } = HILLS[shape];
    const wide = step * HILL_STEP * width;
    drawShadow(own, 0.05, -0.01, wide * 0.53, 0.07, colors);
    drawPart(own, { of, x: 0, y: 0, w: wide, flip, paint: hillPaint(colors) }, colors, outline, line);
  });
}

/** Green like the woods, a step lighter. */
function hillPaint(colors: MapColors): Paint {
  return { tree: colors.treeLight, treeShade: colors.tree };
}

/** A mountain's width in fields, and how far its picture reaches. */
const MOUNTAIN = { width: 1.32, reach: 1.3 } as const;

/** A lone mountain among the hills, on its foot. */
export function drawMountain(
  ctx: CanvasRenderingContext2D,
  kept: Pictures,
  foot: Point,
  tile: number,
  flip: boolean,
  colors: MapColors,
): void {
  drawPicture(ctx, kept, `mountain ${flip}`, foot, tile, MOUNTAIN.reach, (own, outline, line) => {
    drawShadow(own, 0.08, -0.02, MOUNTAIN.width * 0.54, 0.13, colors);
    drawPart(own, { of: MAP_PARTS.mountain, x: 0, y: 0, w: MOUNTAIN.width, flip }, colors, outline * 1.4, line * 1.6);
  });
}

function drawShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  colors: MapColors,
): void {
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = colors.treeShade;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}
