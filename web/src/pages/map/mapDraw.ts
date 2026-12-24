import type { MapMovement, MapMovementLine, MapVillage } from '../../api/queries/map';
import type { Coords } from '../../game/coords';
import { bannerRollBackAt } from '../../game/farm';
import {
  chevronOffsets,
  foldedBadges,
  lineEnds,
  lineHostile,
  lineKind,
  linePosition,
  lineTouches,
  mergeTouchingBadges,
} from '../../game/mapLines';
import {
  MARKER_PATHS,
  markerCount,
  movementMarkers,
  returnMarker,
  type Marker,
  type MarkerKind,
} from '../../game/mapMovements';
import {
  AXIS_STEP,
  axisValues,
  clipSegment,
  dashRuns,
  growRect,
  HOUSES_MIN_TILE,
  intersectRect,
  mediumLabels,
  toScreen,
  isFriendly,
  villageKind,
  villageSize,
  villageStage,
  visibleFields,
  type Camera,
  type FieldRange,
  type Point,
  type Rect,
  type Size,
  type VillageKind,
} from '../../game/mapView';
import { landOf, riverFields, riversOf, type Land } from '../../game/terrain';
import {
  drawHill,
  drawKeep,
  drawMountain,
  drawPennant,
  drawTree,
  drawUsedBanner,
  drawVillage,
  pathOf,
  picturesOf,
  readMapInks,
  type HillShape,
  type MapInks,
  type TreeShape,
} from './mapDrawings';
import { RIPPLE } from './mapParts';

/*
 * Draws the map onto a canvas (05-frontend §6). Plain canvas calls, no React: MapPage calls
 * drawMap() after every change of the camera, the data or the theme. Sizes are CSS pixels; the
 * caller has already scaled the context for the device pixel ratio.
 */

/**
 * Long shapes (the rivers, the map edge, movement lines) are cut to the canvas and this much around
 * it (CSS px, more than any line is wide) before they are drawn, so the GPU never gets points
 * thousands of px off the canvas (1.3.1: the likely cause of streaks flashing across the map on a
 * phone while it moved). Nothing on the canvas changes.
 */
const DRAW_MARGIN = 64;

/** Height of the axis band at the top and width of the one on the left (CSS px); overlays keep clear of them. */
export const AXIS_TOP = 20;
export const AXIS_LEFT = 28;

/** From this field size on, village names are written below the villages. */
const LABEL_MIN_TILE = 44;
const LABEL_MAX_CHARS = 16;
/**
 * From this field size on (up to LABEL_MIN_TILE), the player's own villages show their name and
 * foreign ones their owner's; the selected and the hovered village show their whole name on a plate.
 */
const MEDIUM_LABEL_MIN_TILE = 26;
/** Far out: side of the square of a small, medium and large village, in fields. */
const SQUARE_SIDE = [0.55, 0.7, 0.85] as const;
/** Below this field size only the lines every 5 fields are drawn (the others would be a blur). */
const THIN_GRID_MIN_TILE = 16;
/** Selection rings never get smaller than this (half their side, px), so they stay visible far out. */
const RING_MIN_HALF = 7;
const FONT = '"Bricolage Grotesque", system-ui, sans-serif';
const PLATE_NAME_FONT = `700 13px ${FONT}`;
const PLATE_OWNER_FONT = `500 11.5px ${FONT}`;
/** Movement badges: their radius is this share of a field, within these bounds (CSS px). */
const BADGE_SHARE = 0.2;
const BADGE_MIN_RADIUS = 5;
const BADGE_MAX_RADIUS = 12;
/** Smaller badges have no number: it would be unreadable. */
const BADGE_COUNT_MIN_RADIUS = 7;
/** Movement lines: their width is this share of a field, within these bounds (CSS px). */
const LINE_SHARE = 0.06;
const LINE_MIN_WIDTH = 1.5;
const LINE_MAX_WIDTH = 3.5;
/** Lines that don't belong to the selected village or line fade to this. */
const LINE_FADED = 0.25;
/** A pale edge under every line, like the names have: this much wider (CSS px) and this strong. */
const LINE_EDGE = 3;
const LINE_EDGE_ALPHA = 0.7;
/** An attack on the player: this many times as wide as the other lines, in long dashes (in widths), on a wider edge. */
const HOSTILE_WIDTH = 1.7;
const HOSTILE_DASH = [2.6, 1.6] as const;
const HOSTILE_EDGE = 5;
const HOSTILE_EDGE_ALPHA = 0.9;
/** The dots of the way ahead: this many widths apart (from one dot's middle to the next). */
const DOT_SPACING = 2.8;
/**
 * Dashes and solid pieces shorter than this (CSS px) are left out: phone GPUs draw such slivers with
 * round caps as streaks across the map. The troops' badge covers a trail this short anyway.
 */
const MIN_PIECE = 1;
/**
 * The arrows along the lines: this far apart and this far from the ends (CSS px, or the share of a
 * field when that is more), none on a line shorter than ARROW_MIN_LENGTH, and none within this many
 * badge radii of the troops.
 */
const ARROW_MIN_SPACING = 70;
const ARROW_SPACING_SHARE = 3;
const ARROW_MIN_MARGIN = 18;
const ARROW_MARGIN_SHARE = 0.75;
const ARROW_MIN_LENGTH = 28;
const ARROW_BADGE_GAP = 1.8;
/** Badges of one way closer than this many radii merge into one with their number. */
const BADGE_MERGE_REACH = 1.4;

/** The colours of the current theme: the --map-* tokens in tokens.css. */
export interface MapColors {
  grass: string;
  grassAlt: string;
  grid: string;
  gridStrong: string;
  outside: string;
  edge: string;
  kinds: Record<VillageKind, string>;
  outline: string;
  marker: string;
  label: string;
  labelHalo: string;
  axis: string;
  axisText: string;
  /** Movement badges by kind, and the colour of the swords and arrow on them. */
  badges: Record<MarkerKind, string>;
  badgeInk: string;
  badgeInkNoble: string;
  /** The faded banner of a village whose banner chance the player used. */
  bannerUsed: string;
  /** The sheet of paper on a village with the player's own note. */
  note: string;
  /** A village of an enemy of the player's guild, whoever owns it, and the ring around it. */
  enemy: string;
  /** The landscape: broadleaf crowns, their shade and light, and firs. */
  tree: string;
  treeShade: string;
  treeLight: string;
  conifer: string;
  /** Hilly fields far out. */
  hillFar: string;
  water: string;
  /** The small waves on it. */
  ripple: string;
  /** Wooded fields far out. */
  forestFar: string;
  /** Walls, wood and stone of the drawings. */
  inks: MapInks;
}

/**
 * An enemy's village is red instead of its owner's colour, and an allied lord's is green like a guild
 * mate's. A mark wins over the guild, as in the village panel.
 */
export function villageColor(kind: VillageKind, enemy: boolean, friendly: boolean, colors: MapColors): string {
  if (enemy) {
    return colors.enemy;
  }
  return colors.kinds[friendly ? 'mate' : kind];
}

export function readMapColors(element: Element): MapColors {
  const style = getComputedStyle(element);
  const color = (name: string) => style.getPropertyValue(`--map-${name}`).trim();
  return {
    grass: color('grass'),
    grassAlt: color('grass-alt'),
    grid: color('grid'),
    gridStrong: color('grid-strong'),
    outside: color('outside'),
    edge: color('edge'),
    kinds: {
      own: color('own'),
      mate: color('mate'),
      player: color('player'),
      npc: color('npc'),
      barbarian: color('barbarian'),
    },
    outline: color('outline'),
    marker: color('marker'),
    label: color('label'),
    labelHalo: color('label-halo'),
    axis: color('axis'),
    axisText: color('axis-text'),
    badges: { attack: color('attack'), noble: color('noble'), support: color('support'), return: color('return') },
    badgeInk: color('badge-ink'),
    badgeInkNoble: color('badge-ink-noble'),
    bannerUsed: color('banner-used'),
    note: color('note'),
    enemy: color('enemy'),
    tree: color('tree'),
    treeShade: color('tree-shade'),
    treeLight: color('tree-light'),
    conifer: color('conifer'),
    hillFar: color('hill-far'),
    water: color('water'),
    ripple: color('ripple'),
    forestFar: color('forest-far'),
    inks: readMapInks(style),
  };
}

/** Everything one picture of the map depends on. */
export interface MapScene {
  camera: Camera;
  size: Size;
  mapSize: number;
  villages: readonly MapVillage[];
  /** The player's own movements by target village (returns too); empty while the markers are switched off. */
  movements: readonly MapMovement[];
  /** The same movements one by one; empty while the lines are switched off. */
  lines: readonly MapMovementLine[];
  /** The tapped line (its bubble is open) or the one under the mouse. */
  selectedLineId: number | null;
  ownPlayerId: number;
  /** The player's guild: its other members' villages get the mate colour; null without one. */
  ownGuildId: number | null;
  /** The villages that belong to an enemy of the player's guild: red, with a dashed ring each. */
  enemyIds: ReadonlySet<number>;
  selectedId: number | null;
  hoveredId: number | null;
  /** A field to point out without a village on it (the target of "go to"). */
  marked: Coords | null;
  /** Mark the middle of the canvas (keyboard focus: Enter selects the village there). */
  crosshair: boolean;
  colors: MapColors;
  /** Server time of the picture: a used banner chance that is back by then is not drawn. */
  nowMs: number;
}

export function drawMap(ctx: CanvasRenderingContext2D, scene: MapScene): void {
  const { size, colors } = scene;
  ctx.fillStyle = colors.outside;
  ctx.fillRect(0, 0, size.width, size.height);
  const range = visibleFields(scene.camera, size, scene.mapSize);
  if (range !== undefined) {
    drawGround(ctx, scene, range);
    if (scene.marked !== null) {
      drawMarkedField(ctx, scene, scene.marked);
    }
    drawMovementLines(ctx, scene);
    drawVillages(ctx, scene, range);
    drawMovementMarkers(ctx, scene, range);
    drawLineBadges(ctx, scene);
    // the names above the troops on the lines, so a farm round doesn't hide them
    drawVillageLabels(ctx, scene, range);
    drawNamePlates(ctx, scene);
  }
  if (scene.crosshair) {
    drawCrosshair(ctx, { x: size.width / 2, y: size.height / 2 }, colors);
  }
  drawAxes(ctx, scene, range);
}

/** Grass in 5 × 5 blocks (every other one a little darker), grid lines, the map edge. */
function drawGround(ctx: CanvasRenderingContext2D, scene: MapScene, range: FieldRange): void {
  const { camera, size, mapSize, colors } = scene;
  const tile = camera.tile;
  const origin = toScreen(camera, size, { x: 0, y: 0 }); // where the map's corner (0|0) is on screen
  const left = (x: number) => origin.x + x * tile;
  const top = (y: number) => origin.y + y * tile;

  for (let blockY = Math.floor(range.minY / AXIS_STEP); blockY <= Math.floor(range.maxY / AXIS_STEP); blockY++) {
    for (let blockX = Math.floor(range.minX / AXIS_STEP); blockX <= Math.floor(range.maxX / AXIS_STEP); blockX++) {
      const x = blockX * AXIS_STEP;
      const y = blockY * AXIS_STEP;
      ctx.fillStyle = (blockX + blockY) % 2 === 0 ? colors.grass : colors.grassAlt;
      ctx.fillRect(
        left(x),
        top(y),
        (Math.min(x + AXIS_STEP, mapSize) - x) * tile,
        (Math.min(y + AXIS_STEP, mapSize) - y) * tile,
      );
    }
  }

  drawTerrain(ctx, scene, range);

  // Lines between the fields, stronger every 5 fields. Two paths, so it's two strokes, not one per line.
  const thin = new Path2D();
  const strong = new Path2D();
  const yFrom = top(range.minY);
  const yTo = top(range.maxY + 1);
  const xFrom = left(range.minX);
  const xTo = left(range.maxX + 1);
  const showThin = tile >= THIN_GRID_MIN_TILE;
  for (let x = Math.max(range.minX, 1); x <= Math.min(range.maxX + 1, mapSize - 1); x++) {
    if (!showThin && x % AXIS_STEP !== 0) {
      continue;
    }
    const path = x % AXIS_STEP === 0 ? strong : thin;
    const screenX = crisp(left(x));
    path.moveTo(screenX, yFrom);
    path.lineTo(screenX, yTo);
  }
  for (let y = Math.max(range.minY, 1); y <= Math.min(range.maxY + 1, mapSize - 1); y++) {
    if (!showThin && y % AXIS_STEP !== 0) {
      continue;
    }
    const path = y % AXIS_STEP === 0 ? strong : thin;
    const screenY = crisp(top(y));
    path.moveTo(xFrom, screenY);
    path.lineTo(xTo, screenY);
  }
  ctx.lineWidth = 1;
  ctx.strokeStyle = colors.grid;
  ctx.stroke(thin);
  ctx.strokeStyle = colors.gridStrong;
  ctx.stroke(strong);

  // a side far off the canvas is moved to just outside it
  const edge = intersectRect(
    { left: left(0), top: top(0), width: mapSize * tile, height: mapSize * tile },
    drawArea(size),
  );
  ctx.lineWidth = 2;
  ctx.strokeStyle = colors.edge;
  ctx.strokeRect(edge.left, edge.top, edge.width, edge.height);
}

/** Far out, fields with at least this much forest or hill are tinted. */
const FAR_TINT_MIN = 0.2;
/** The land is worked out and kept in square pieces of this many fields, as they come into view. */
const LAND_PIECE = 20;
/** More pieces than this (a big map looked at all over) and the kept ones are dropped and made anew. */
const LAND_PIECES_KEPT = 400;

interface LandPiece {
  land: Land;
  /** The far-out tint of the piece, one pixel per field, for the colours in `key`. */
  tint?: { key: string; image: HTMLCanvasElement | undefined };
  /** The piece's hills and mountains, for the villages around it in `key`. */
  rises?: { key: string; list: Rise[] };
}

const landPieces = new Map<string, LandPiece>();
/** The rivers of a map size and the fields they run through. */
const waterCache = new Map<
  number,
  { rivers: Array<Array<{ x: number; y: number }>>; fields: Set<number>; ripples: Ripple[] }
>();

function landPiece(px: number, py: number): LandPiece {
  const key = `${px}|${py}`;
  let piece = landPieces.get(key);
  if (piece === undefined) {
    if (landPieces.size >= LAND_PIECES_KEPT) {
      landPieces.clear();
    }
    piece = { land: landOf(px * LAND_PIECE, py * LAND_PIECE, LAND_PIECE) };
    landPieces.set(key, piece);
  }
  return piece;
}

/** Woods in a forest green, hills in a dry green, stronger where they are thicker. */
function tintImage(land: Land, colors: MapColors): HTMLCanvasElement | undefined {
  const image = document.createElement('canvas');
  image.width = LAND_PIECE;
  image.height = LAND_PIECE;
  const ctx = image.getContext('2d');
  if (ctx === null) {
    return undefined;
  }
  land.forest.forEach((forest, index) => {
    const hills = land.hills[index] ?? 0;
    if (forest > FAR_TINT_MIN) {
      ctx.globalAlpha = 0.25 + forest * 0.3;
      ctx.fillStyle = colors.forestFar;
    } else if (hills > FAR_TINT_MIN) {
      ctx.globalAlpha = 0.25 + hills * 0.35;
      ctx.fillStyle = colors.hillFar;
    } else {
      return;
    }
    ctx.fillRect(index % LAND_PIECE, Math.floor(index / LAND_PIECE), 1, 1);
  });
  return image;
}

/**
 * The landscape under the villages (game/terrain.ts): hills, two rivers and woods. Far out
 * tinted fields and thin rivers; closer in hills, a few mountains and trees, none on a village's field or
 * in a river. The land is worked out once per piece, and each hill, mountain and tree is drawn from
 * a ready picture.
 */
function drawTerrain(ctx: CanvasRenderingContext2D, scene: MapScene, range: FieldRange): void {
  const { camera, size, mapSize, colors } = scene;
  const tile = camera.tile;
  const far = tile < HOUSES_MIN_TILE;
  const corner = toScreen(camera, size, { x: 0, y: 0 });
  const pixelRatio = ctx.getTransform().a;
  let water = waterCache.get(mapSize);
  if (water === undefined) {
    const rivers = riversOf(mapSize);
    water = { rivers, fields: riverFields(mapSize, rivers), ripples: ripplesOn(rivers) };
    waterCache.set(mapSize, water);
  }
  const area = drawArea(size);
  const onMap = intersectRect({ left: corner.x, top: corner.y, width: mapSize * tile, height: mapSize * tile }, area);
  ctx.save();
  ctx.beginPath();
  ctx.rect(onMap.left, onMap.top, onMap.width, onMap.height);
  ctx.clip();

  const pieces = { minX: Math.floor(range.minX / LAND_PIECE), maxX: Math.floor(range.maxX / LAND_PIECE) };
  const trees: Array<{ shape: TreeShape; middle: Point; r: number }> = [];
  const rises: Rise[] = [];
  if (far) {
    // one small picture per piece, scaled up without smoothing; its edges on whole device pixels, so
    // two pieces meet without a seam
    const snap = (value: number) => Math.round(value * pixelRatio) / pixelRatio;
    const key = `${colors.forestFar} ${colors.hillFar}`;
    ctx.imageSmoothingEnabled = false;
    for (let py = Math.floor(range.minY / LAND_PIECE); py <= Math.floor(range.maxY / LAND_PIECE); py++) {
      for (let px = pieces.minX; px <= pieces.maxX; px++) {
        const piece = landPiece(px, py);
        if (piece.tint?.key !== key) {
          piece.tint = { key, image: tintImage(piece.land, colors) };
        }
        if (piece.tint.image !== undefined) {
          const left = snap(corner.x + px * LAND_PIECE * tile);
          const top = snap(corner.y + py * LAND_PIECE * tile);
          const right = snap(corner.x + (px + 1) * LAND_PIECE * tile);
          const bottom = snap(corner.y + (py + 1) * LAND_PIECE * tile);
          ctx.drawImage(piece.tint.image, left, top, right - left, bottom - top);
        }
      }
    }
    ctx.imageSmoothingEnabled = true;
  } else {
    // no trees or hills on a village's field or in a river
    const clear = new Set(water.fields);
    const villageFields = new Map<string, number[]>();
    for (const village of scene.villages) {
      const field = village.y * mapSize + village.x;
      clear.add(field);
      // it also keeps mountains off the fields around it, which can lie in the next piece
      for (let py = Math.floor(village.y / LAND_PIECE); py <= Math.floor((village.y + 1) / LAND_PIECE); py++) {
        for (let px = Math.floor((village.x - 1) / LAND_PIECE); px <= Math.floor((village.x + 1) / LAND_PIECE); px++) {
          const key = `${px}|${py}`;
          const fields = villageFields.get(key);
          if (fields === undefined) {
            villageFields.set(key, [field]);
          } else {
            fields.push(field);
          }
        }
      }
    }
    // a piece's hills are worked out again only when a village appears or goes there; a mountain just off the
    // canvas can reach into it, so the fields beside and below it count too
    const pieceOf = (field: number) => Math.floor(Math.min(Math.max(field, 0), mapSize - 1) / LAND_PIECE);
    for (let py = pieceOf(range.minY); py <= pieceOf(range.maxY + 1); py++) {
      for (let px = pieceOf(range.minX - 1); px <= pieceOf(range.maxX + 1); px++) {
        const piece = landPiece(px, py);
        const key = `${mapSize} ${(villageFields.get(`${px}|${py}`) ?? []).sort((a, b) => a - b).join(',')}`;
        if (piece.rises?.key !== key) {
          piece.rises = { key, list: risesOf(piece.land, px, py, mapSize, clear) };
        }
        for (const rise of piece.rises.list) {
          const foot = {
            x: corner.x + (px * LAND_PIECE + rise.foot.x) * tile,
            y: corner.y + (py * LAND_PIECE + rise.foot.y) * tile,
          };
          if (boxesMeet({ x: foot.x - tile, y: foot.y - tile * 1.3 }, { x: foot.x + tile, y: foot.y }, area)) {
            rises.push({ ...rise, foot });
          }
        }
      }
    }
    for (let y = range.minY; y <= range.maxY; y++) {
      const py = Math.floor(y / LAND_PIECE);
      const row = y - py * LAND_PIECE;
      const top = corner.y + y * tile;
      for (let px = pieces.minX; px <= pieces.maxX; px++) {
        const { land } = landPiece(px, py);
        for (const { x, tree } of land.trees[row] ?? []) {
          if (x < range.minX || x > range.maxX || clear.has(y * mapSize + x)) {
            continue;
          }
          const middle = { x: corner.x + (x + tree.dx) * tile, y: top + tree.dy * tile };
          const r = tile * tree.size;
          const shape = tree.conifer ? 'fir' : tree.dx > 0.5 ? 'poplar' : 'leafy';
          trees.push({ shape, middle, r });
        }
      }
    }
  }

  // rivers: the water in the drawings' dark outline, which is left out far away; only the stretches near the
  // canvas (a step of a river is less than a field). Each bends round its points from one middle between two of
  // them to the next: with straight steps the outline shows every corner.
  const riverPath = new Path2D();
  for (const river of water.rivers) {
    let from: Point | undefined;
    let drawing = false;
    river.forEach((point, index) => {
      const at = toScreen(camera, size, point);
      const next = river[index + 1];
      const to = next === undefined ? at : toScreen(camera, size, middleOf(point, next));
      if (from !== undefined && (boxesMeet(from, at, area) || boxesMeet(at, to, area))) {
        if (!drawing) {
          riverPath.moveTo(from.x, from.y);
          drawing = true;
        }
        riverPath.quadraticCurveTo(at.x, at.y, to.x, to.y);
      } else {
        drawing = false;
      }
      from = from === undefined ? at : to;
    });
  }
  const width = Math.max(far ? 1.5 : 3, tile * 0.26);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (!far) {
    ctx.lineWidth = width + 1 + tile * RIVER_OUTLINE;
    ctx.strokeStyle = colors.outline;
    ctx.stroke(riverPath);
  }
  ctx.lineWidth = width;
  ctx.strokeStyle = colors.water;
  ctx.stroke(riverPath);

  if (!far) {
    const inSight = new Path2D();
    for (const { at, path } of water.ripples) {
      const middle = toScreen(camera, size, at);
      if (boxesMeet(middle, middle, area)) {
        inSight.addPath(path);
      }
    }
    ctx.save();
    ctx.translate(corner.x, corner.y);
    ctx.scale(tile, tile);
    ctx.fillStyle = colors.ripple;
    ctx.fill(inSight);
    ctx.restore();
  }

  // hills, mountains and trees from their pictures, the back ones first
  const pictures = picturesOf(colors);
  rises.sort((a, b) => a.foot.y - b.foot.y);
  trees.sort((a, b) => a.middle.y - b.middle.y);
  let grown = 0;
  const drawTreesBehind = (y: number) => {
    for (let tree = trees[grown]; tree !== undefined && tree.middle.y < y; tree = trees[++grown]) {
      drawTree(ctx, pictures, tree.shape, tree.middle, tree.r, colors);
    }
  };
  for (const { shape, foot, flip, w } of rises) {
    drawTreesBehind(foot.y);
    if (shape === 'mountain') {
      drawMountain(ctx, pictures, foot, tile, flip, colors);
    } else {
      drawHill(ctx, pictures, shape, foot, tile, w, flip, colors);
    }
  }
  drawTreesBehind(Infinity);
  ctx.restore();
}

function middleOf(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** The outline of a river in fields, on both sides together, on top of 1 px. */
const RIVER_OUTLINE = 0.045;
/** Waves on every so many points of a river (a point is less than a field from the next), this wide in fields. */
const RIPPLES = { every: 4, width: 0.46 } as const;

/** One small wave: its middle, and its shape in fields. */
interface Ripple {
  at: Point;
  path: Path2D;
}

/** Small waves along the middle of the rivers. Each is a path of its own: only those near the canvas are drawn. */
function ripplesOn(rivers: ReadonlyArray<readonly Point[]>): Ripple[] {
  return rivers.flatMap((river) =>
    river.flatMap((at, index) => {
      const next = river[index + 1];
      if (index % RIPPLES.every !== RIPPLES.every - 1 || next === undefined) {
        return [];
      }
      const path = new Path2D();
      const turn = new DOMMatrix()
        .translate(at.x, at.y)
        .rotate((Math.atan2(next.y - at.y, next.x - at.x) * 180) / Math.PI)
        .scale(RIPPLES.width);
      path.addPath(pathOf(RIPPLE), turn);
      return [{ at, path }];
    }),
  );
}

/** A hill or a mountain: where its foot stands, in fields; `w` is its width in fields, for a hill. */
interface Rise {
  foot: Point;
  flip: boolean;
  shape: HillShape | 'mountain';
  w: number;
}

/** How often each hill comes: as many pointed as round ones, and a few low ones. */
const HILL_SHAPES: ReadonlyArray<{ upTo: number; shape: HillShape }> = [
  { upTo: 0.44, shape: 'pointed' },
  { upTo: 0.68, shape: 'double' },
  { upTo: 0.88, shape: 'round' },
  { upTo: 1, shape: 'low' },
];

/**
 * The hills and mountains of a piece in fields from its corner, leaving out the fields in `clear` (villages,
 * rivers). A mountain is wider and taller than its field, so with one of them or the map's edge beside or above
 * it a hill stands instead.
 */
function risesOf(land: Land, px: number, py: number, mapSize: number, clear: ReadonlySet<number>): Rise[] {
  return land.mounds.flatMap((row, index) => {
    const y = py * LAND_PIECE + index;
    return row
      .filter(({ x }) => x < mapSize && y < mapSize && !clear.has(y * mapSize + x))
      .map(({ x, mound, mountain }) => {
        const taken =
          x === 0 ||
          y === 0 ||
          x === mapSize - 1 ||
          [-1, 0, 1].some((dx) => clear.has(y * mapSize + x + dx) || clear.has((y - 1) * mapSize + x + dx));
        return {
          foot: { x: x - px * LAND_PIECE + mound.cx, y: index + mound.cy },
          flip: mound.cx > 0.5,
          shape:
            mountain && !taken ? 'mountain' : (HILL_SHAPES.find(({ upTo }) => mound.kind < upTo)?.shape ?? 'round'),
          w: mound.w * 2,
        };
      });
  });
}

/** The villages in sight, and one field around (a house or name reaches into the next field). */
function villagesOnScreen(scene: MapScene, range: FieldRange): MapVillage[] {
  return scene.villages.filter(
    (village) =>
      village.x >= range.minX - 1 &&
      village.x <= range.maxX + 1 &&
      village.y >= range.minY - 1 &&
      village.y <= range.maxY + 1,
  );
}

function drawVillages(ctx: CanvasRenderingContext2D, scene: MapScene, range: FieldRange): void {
  const { camera, size, colors } = scene;
  const tile = camera.tile;
  const pictures = picturesOf(colors);
  for (const village of villagesOnScreen(scene, range)) {
    const middle = toScreen(camera, size, { x: village.x + 0.5, y: village.y + 0.5 });
    const kind = villageKind(village, scene.ownPlayerId, scene.ownGuildId);
    if (village.id === scene.selectedId) {
      drawFieldRing(ctx, middle, tile, colors, 'selected');
    } else if (village.id === scene.hoveredId) {
      drawFieldRing(ctx, middle, tile, colors, 'hovered');
    }
    const enemy = scene.enemyIds.has(village.id);
    const friendly = isFriendly(village, scene.ownPlayerId, scene.ownGuildId);
    const color = villageColor(kind, enemy, friendly, colors);
    if (enemy) {
      drawEnemyRing(ctx, middle, tile, colors);
    }
    if (village.keep) {
      drawKeepRing(ctx, middle, tile, colors);
    }
    if (tile < HOUSES_MIN_TILE) {
      // far out: a square; NPC lords get a gold edge instead of the pennant
      const edge = kind === 'npc' ? colors.marker : colors.outline;
      drawVillageSquare(ctx, middle, tile, villageSize(village.points), color, edge);
    } else if (village.keep) {
      // near: the keep's fort in the owner's colour instead of a village
      drawKeep(ctx, pictures, middle, tile, color, colors);
    } else {
      drawVillage(ctx, pictures, middle, tile, villageStage(village.points), color, colors);
      if (kind === 'npc') {
        drawPennant(ctx, pictures, middle, tile, villageStage(village.points), colors);
      }
      if (bannerRollBackAt(village.nextBannerRollAt, scene.nowMs) !== undefined) {
        drawUsedBanner(ctx, pictures, middle, tile, colors);
      }
    }
    if (village.keep && tile < HOUSES_MIN_TILE) {
      drawKeepStar(ctx, middle, tile, colors);
    }
    if (village.note !== null) {
      drawNoteMark(ctx, middle, tile, colors);
    }
  }
}

/** The red ring around an enemy village: radius in tiles (at least the minimum in px), fill and edge. */
const ENEMY_RING = {
  share: 0.5,
  minRadius: 7,
  fillAlpha: 0.14,
  edgeAlpha: 0.9,
  edgeShare: 0.06,
  minEdge: 2,
  dash: [5, 3],
} as const;

/** A dashed red ring on an enemy's field, at every zoom; dashed so it differs from the keeps' solid gold. */
function drawEnemyRing(ctx: CanvasRenderingContext2D, middle: Point, tile: number, colors: MapColors): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(middle.x, middle.y, Math.max(ENEMY_RING.minRadius, tile * ENEMY_RING.share), 0, Math.PI * 2);
  ctx.globalAlpha = ENEMY_RING.fillAlpha;
  ctx.fillStyle = colors.enemy;
  ctx.fill();
  ctx.globalAlpha = ENEMY_RING.edgeAlpha;
  ctx.lineWidth = Math.max(ENEMY_RING.minEdge, tile * ENEMY_RING.edgeShare);
  ctx.setLineDash([...ENEMY_RING.dash]);
  ctx.strokeStyle = colors.enemy;
  ctx.stroke();
  ctx.restore();
}

/** The gold ring on a keep's field: its radius in tiles (at least the minimum in px), fill and edge. */
const KEEP_RING = {
  share: 0.47,
  minRadius: 6,
  fillAlpha: 0.22,
  edgeAlpha: 0.85,
  edgeShare: 0.05,
  minEdge: 1.5,
} as const;

/** A soft gold ring on a keep's field, at every zoom. */
function drawKeepRing(ctx: CanvasRenderingContext2D, middle: Point, tile: number, colors: MapColors): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(middle.x, middle.y, Math.max(KEEP_RING.minRadius, tile * KEEP_RING.share), 0, Math.PI * 2);
  ctx.globalAlpha = KEEP_RING.fillAlpha;
  ctx.fillStyle = colors.marker;
  ctx.fill();
  ctx.globalAlpha = KEEP_RING.edgeAlpha;
  ctx.lineWidth = Math.max(KEEP_RING.minEdge, tile * KEEP_RING.edgeShare);
  ctx.strokeStyle = colors.marker;
  ctx.stroke();
  ctx.restore();
}

/** A keep on the overview map: a gold star over its square, a little larger than the square. */
export function drawKeepMark(ctx: CanvasRenderingContext2D, middle: Point, side: number, colors: MapColors): void {
  drawStar(ctx, middle, Math.max(4, side * 1.2), colors, 1);
}

/** A five-pointed gold star with a dark edge around `centre`. */
function drawStar(
  ctx: CanvasRenderingContext2D,
  centre: Point,
  outer: number,
  colors: MapColors,
  lineWidth: number,
): void {
  const inner = outer * 0.45;
  ctx.beginPath();
  Array.from({ length: 10 }, (_, point) => {
    const radius = point % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (point * Math.PI) / 5;
    return { x: centre.x + radius * Math.cos(angle), y: centre.y + radius * Math.sin(angle) };
  }).forEach((point, index) => (index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y)));
  ctx.closePath();
  ctx.fillStyle = colors.marker;
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = colors.outline;
  ctx.stroke();
}

function drawVillageLabels(ctx: CanvasRenderingContext2D, scene: MapScene, range: FieldRange): void {
  const { camera, size, colors } = scene;
  const tile = camera.tile;
  const onScreen = villagesOnScreen(scene, range);
  // Further in, a short label under each village: the player's own villages show their name, foreign
  // ones their owner's (one per player and 5 × 5 block). The picked villages get a plate instead.
  const picked = new Set([scene.selectedId, scene.hoveredId].filter((id) => id !== null));
  if (tile >= MEDIUM_LABEL_MIN_TILE && tile < LABEL_MIN_TILE) {
    ctx.font = `600 ${Math.round(Math.max(10, Math.min(12, tile * 0.3)))}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    for (const { village, own } of mediumLabels(onScreen, scene.ownPlayerId, picked)) {
      const name = own ? village.name : village.playerName;
      if (name === null) {
        continue;
      }
      const middle = toScreen(camera, size, { x: village.x + 0.5, y: village.y + 0.5 });
      const text = shorten(name);
      const y = middle.y + tile * 0.42;
      ctx.strokeStyle = colors.labelHalo;
      ctx.strokeText(text, middle.x, y);
      ctx.fillStyle = colors.label;
      ctx.fillText(text, middle.x, y);
    }
  }
  // Names last, so no village is drawn over them.
  if (tile >= LABEL_MIN_TILE) {
    ctx.font = `600 ${Math.round(Math.min(13, tile * 0.22))}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    for (const village of onScreen) {
      if (village.name === null || picked.has(village.id)) {
        continue; // barbarians have no name; the picked ones get a plate (drawNamePlates)
      }
      const middle = toScreen(camera, size, { x: village.x + 0.5, y: village.y + 0.5 });
      const text = shorten(village.name);
      const y = middle.y + tile * 0.36;
      ctx.strokeStyle = colors.labelHalo;
      ctx.strokeText(text, middle.x, y);
      ctx.fillStyle = colors.label;
      ctx.fillText(text, middle.x, y);
    }
  }
}

/**
 * From medium zoom on, the selected and the hovered village show their whole name on a plate under
 * the field, a foreign village its owner's name below that. Drawn last, so no badge covers it.
 */
function drawNamePlates(ctx: CanvasRenderingContext2D, scene: MapScene): void {
  const { camera, size, colors } = scene;
  const tile = camera.tile;
  if (tile < MEDIUM_LABEL_MIN_TILE) {
    return;
  }
  for (const village of scene.villages) {
    if (village.name === null || (village.id !== scene.selectedId && village.id !== scene.hoveredId)) {
      continue;
    }
    const owner = village.playerId !== scene.ownPlayerId ? village.playerName : null;
    ctx.font = PLATE_OWNER_FONT;
    const ownerWidth = owner === null ? 0 : ctx.measureText(owner).width;
    ctx.font = PLATE_NAME_FONT;
    const width = Math.max(ctx.measureText(village.name).width, ownerWidth) + 14;
    const height = owner === null ? 20 : 34;
    const middle = toScreen(camera, size, { x: village.x + 0.5, y: village.y + 0.5 });
    const top = middle.y + Math.max(tile * 0.5, 12) + 2;
    ctx.beginPath();
    ctx.roundRect(middle.x - width / 2, top, width, height, 6);
    ctx.fillStyle = colors.labelHalo;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = village.id === scene.selectedId ? colors.marker : colors.gridStrong;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = colors.label;
    ctx.fillText(village.name, middle.x, top + 3);
    if (owner !== null) {
      ctx.font = PLATE_OWNER_FONT;
      ctx.fillText(owner, middle.x, top + 18);
    }
  }
}

/** One Path2D per badge kind, built when first drawn (the map redraws on every pan frame). */
const markerPaths = new Map<MarkerKind, Path2D>();

function markerPath(kind: MarkerKind): Path2D {
  let path = markerPaths.get(kind);
  if (path === undefined) {
    path = new Path2D(MARKER_PATHS[kind]);
    markerPaths.set(kind, path);
  }
  return path;
}

/**
 * The movement badges in the top left corner of the target's field, beside each other:
 * crossed swords for attacks (red, yellow with own nobles), a sword for supports (green), each with
 * its number if more than one is on the way. The player's own troops walking home get a blue
 * badge with the rally point's arrow in the top right corner, so it never crowds an attack badge on
 * a village that is attacked while its troops come back. Far out only coloured dots. Drawn from the
 * movement's own coordinates, so a marker shows even before the village's chunk has loaded.
 */
function drawMovementMarkers(ctx: CanvasRenderingContext2D, scene: MapScene, range: FieldRange): void {
  const { camera, size, colors } = scene;
  const tile = camera.tile;
  const far = tile < HOUSES_MIN_TILE;
  const radius = badgeRadius(tile);
  // numbers in a second pass, so the next badge doesn't cover them
  const counts: { text: string; x: number; y: number; halfWidth: number }[] = [];
  // a number sits in a small bubble on the badge's outer top corner, off the house's roof
  ctx.font = countFont(radius);
  const bubbleOffset = radius * 0.85;
  /** Half the width of a badge's number bubble; 0 without one. Where the return badge goes depends on it. */
  const bubbleHalf = (marker: Marker) => {
    const text = markerCount(marker.count);
    return far || text === '' || radius < BADGE_COUNT_MIN_RADIUS ? 0 : countBubbleHalf(ctx, text, radius);
  };
  // the left-hand badges' bubbles sit on their top right, the right-hand badge's on its top left
  const drawBadge = (marker: Marker, centre: Point, numberLeft = false) => {
    drawTroopBadge(ctx, centre, marker.kind, radius, far, colors);
    const halfWidth = bubbleHalf(marker);
    if (halfWidth > 0) {
      const x = numberLeft ? centre.x - bubbleOffset : centre.x + bubbleOffset;
      counts.push({ text: markerCount(marker.count), x, y: centre.y - radius * 0.8, halfWidth });
    }
  };
  for (const movement of scene.movements) {
    const outside =
      movement.x < range.minX - 1 ||
      movement.x > range.maxX + 1 ||
      movement.y < range.minY - 1 ||
      movement.y > range.maxY + 1;
    if (outside) {
      continue;
    }
    const corner = toScreen(camera, size, { x: movement.x, y: movement.y });
    const markers = movementMarkers(movement);
    markers.forEach((marker, index) => {
      drawBadge(marker, { x: corner.x + radius + 1 + index * (radius * 2 + 1), y: corner.y + radius + 1 });
    });
    const returning = returnMarker(movement);
    if (returning !== undefined) {
      // The return badge steps one row down instead of crowding the row on the left: when attacks
      // and supports together reach it (two badges are more than half a field wide), when a number
      // bubble would come closer than 3 px to the other side, and whenever both the left row's last
      // badge and the return badge carry a number: side by side the two bubbles face each other and
      // "2 2" reads as 22, at every zoom.
      const right = corner.x + tile - radius - 1;
      const last = markers.at(-1);
      const lastX = corner.x + radius + 1 + (markers.length - 1) * (radius * 2 + 1);
      const lastHalf = last === undefined ? 0 : bubbleHalf(last);
      const returnHalf = bubbleHalf(returning);
      const rowEnd = last === undefined ? corner.x : Math.max(lastX + radius, lastX + bubbleOffset + lastHalf);
      const returnStart = Math.min(right - radius, right - bubbleOffset - returnHalf);
      const row = (lastHalf > 0 && returnHalf > 0) || rowEnd + 3 > returnStart ? 1 : 0;
      drawBadge(returning, { x: right, y: corner.y + radius + 1 + row * (radius * 2 + 1) }, true);
    }
  }
  // the font is still the one set above
  for (const count of counts) {
    drawCountBubble(ctx, count.text, count, count.halfWidth, radius, colors);
  }
}

/** The font of the numbers on the badges. */
function countFont(radius: number): string {
  return `700 ${Math.max(10, Math.round(radius * 0.95))}px ${FONT}`;
}

/** Half the height of a number bubble on a badge of this radius. */
function countBubbleRadius(radius: number): number {
  return Math.max(7, radius * 0.62);
}

/** Half the width of the number bubble for `text`, with the count font set. */
function countBubbleHalf(ctx: CanvasRenderingContext2D, text: string, radius: number): number {
  return Math.max(countBubbleRadius(radius), (ctx.measureText(text).width + 6) / 2);
}

/** A movement badge: a circle in the kind's colour with its swords, sword or arrow; far out a dot. */
function drawTroopBadge(
  ctx: CanvasRenderingContext2D,
  centre: Point,
  kind: MarkerKind,
  radius: number,
  far: boolean,
  colors: MapColors,
): void {
  ctx.beginPath();
  ctx.arc(centre.x, centre.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = colors.badges[kind];
  ctx.fill();
  ctx.lineWidth = far ? 1 : 1.5;
  ctx.strokeStyle = colors.outline;
  ctx.stroke();
  if (far) {
    return;
  }
  // the swords or the arrow: the 24 × 24 icon path scaled into the circle
  const scale = (radius * 1.3) / 24;
  ctx.save();
  ctx.translate(centre.x - 12 * scale, centre.y - 12 * scale);
  ctx.scale(scale, scale);
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = kind === 'noble' ? colors.badgeInkNoble : colors.badgeInk;
  ctx.stroke(markerPath(kind));
  ctx.restore();
}

/** A badge's number in its bubble, centred on `at`; the count font must be set. */
function drawCountBubble(
  ctx: CanvasRenderingContext2D,
  text: string,
  at: Point,
  halfWidth: number,
  radius: number,
  colors: MapColors,
): void {
  const bubbleRadius = countBubbleRadius(radius);
  ctx.beginPath();
  ctx.roundRect(at.x - halfWidth, at.y - bubbleRadius, halfWidth * 2, bubbleRadius * 2, bubbleRadius);
  ctx.fillStyle = colors.outline;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = colors.badgeInk;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colors.badgeInk;
  ctx.fillText(text, at.x, at.y + 0.5);
}

/**
 * The radius of a movement badge at this zoom (CSS px). Far out a plain dot, bigger than the badge
 * share, so it stands out against the village squares.
 */
export function badgeRadius(tile: number): number {
  return tile < HOUSES_MIN_TILE
    ? Math.max(3, tile * 0.3)
    : Math.min(BADGE_MAX_RADIUS, Math.max(BADGE_MIN_RADIUS, tile * BADGE_SHARE));
}

/**
 * How strongly a line is drawn: fully while nothing is picked, and for the picked line or the
 * lines of the selected village; the others fade, so the picked ones stand out on a busy map.
 */
function lineAlpha(line: MapMovementLine, scene: MapScene): number {
  if (scene.selectedLineId !== null) {
    return line.id === scene.selectedLineId ? 1 : LINE_FADED;
  }
  if (scene.selectedId !== null) {
    return lineTouches(line, scene.selectedId) ? 1 : LINE_FADED;
  }
  return 1;
}

/**
 * The movement lines, under the villages: dotted from start to target (the way ahead),
 * solid with a dark edge from the start to where the troops are now (the way behind), on a pale
 * edge like the names have, with arrows towards the target. Another player's attack on the player
 * has no position (its start time is hidden): it is the one line that stands out, wider and in long
 * dashes all the way. A way shared by several movements gets its dots and arrows once.
 */
function drawMovementLines(ctx: CanvasRenderingContext2D, scene: MapScene): void {
  if (scene.lines.length === 0) {
    return;
  }
  const { camera, size, colors } = scene;
  const area = drawArea(size);
  const width = Math.min(LINE_MAX_WIDTH, Math.max(LINE_MIN_WIDTH, camera.tile * LINE_SHARE));
  const dotted = new Set<string>();
  const arrows: Arrows[] = [];
  const strokes: LineStroke[] = [];
  ctx.save();
  ctx.lineCap = 'round';
  // the pale edges first, all of them: drawn line by line, the edge of a later movement on the same
  // way would cover the dots or dashes of an earlier one
  ctx.strokeStyle = colors.labelHalo;
  for (const line of scene.lines) {
    const ends = lineEnds(line);
    const from = toScreen(camera, size, ends.from);
    const to = toScreen(camera, size, ends.to);
    if (clipSegment(from, to, area) === undefined) {
      continue;
    }
    const alpha = lineAlpha(line, scene);
    const color = colors.badges[lineKind(line)];
    const position = linePosition(line, scene.nowMs);
    const at = position === undefined ? undefined : toScreen(camera, size, position);
    const hostile = lineHostile(line);
    const way = `${line.from.id}>${line.to.id}:${lineKind(line)}:${alpha}:${hostile}`;
    let wayWidth: number | undefined;
    if (!dotted.has(way) || at === undefined) {
      dotted.add(way);
      wayWidth = at === undefined ? width * 1.15 : width;
      if (hostile) {
        wayWidth = width * HOSTILE_WIDTH;
      }
      ctx.globalAlpha = alpha * (hostile ? HOSTILE_EDGE_ALPHA : LINE_EDGE_ALPHA);
      ctx.lineWidth = wayWidth + (hostile ? HOSTILE_EDGE : LINE_EDGE);
      strokeSegment(ctx, from, to, area);
      arrows.push({ from, to, color, alpha, width: wayWidth, badge: at });
    }
    strokes.push({ from, to, at, alpha, color, hostile, wayWidth });
  }
  // then the lines, an attack on the player last, so it stays on top of a shared way
  const ordered = [...strokes.filter((stroke) => !stroke.hostile), ...strokes.filter((stroke) => stroke.hostile)];
  for (const { from, to, at, alpha, color, hostile, wayWidth } of ordered) {
    if (wayWidth !== undefined) {
      ctx.globalAlpha = alpha * (at === undefined ? 1 : 0.85);
      if (hostile) {
        ctx.strokeStyle = color;
        ctx.lineWidth = wayWidth;
        strokeDashes(ctx, from, to, area, HOSTILE_DASH[0] * wayWidth, HOSTILE_DASH[1] * wayWidth);
      } else {
        ctx.fillStyle = color;
        fillDots(ctx, from, to, area, width * DOT_SPACING, wayWidth / 2);
      }
    }
    if (at === undefined) {
      continue;
    }
    ctx.globalAlpha = alpha * 0.55;
    ctx.strokeStyle = colors.outline;
    ctx.lineWidth = width + 2;
    strokeSegment(ctx, from, at, area);
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    strokeSegment(ctx, from, at, area);
  }
  drawArrows(ctx, arrows, camera.tile, colors, area);
  ctx.restore();
}

/** One movement line on screen, between drawing the edges and the lines. */
interface LineStroke {
  from: Point;
  to: Point;
  /** Where the troops are now; undefined where it is hidden. */
  at: Point | undefined;
  alpha: number;
  color: string;
  hostile: boolean;
  /** The dotted or dashed way's width; undefined when another movement of the same way drew it. */
  wayWidth: number | undefined;
}

/** The part of a line near the canvas, solid; nothing when it is shorter than MIN_PIECE. */
function strokeSegment(ctx: CanvasRenderingContext2D, from: Point, to: Point, area: Rect): void {
  const part = clipSegment(from, to, area);
  if (part === undefined || Math.hypot(part.to.x - part.from.x, part.to.y - part.from.y) < MIN_PIECE) {
    return;
  }
  ctx.beginPath();
  ctx.moveTo(part.from.x, part.from.y);
  ctx.lineTo(part.to.x, part.to.y);
  ctx.stroke();
}

/**
 * The part of a line near the canvas in dashes `on` px long and `off` px apart, as one path. The
 * dashes stay where they would be on the whole line, so they don't crawl while the map moves.
 */
function strokeDashes(
  ctx: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  area: Rect,
  on: number,
  off: number,
): void {
  const part = clipSegment(from, to, area);
  if (part === undefined) {
    return;
  }
  const along = alongSegment(part.from, part.to);
  ctx.beginPath();
  for (const [start, end] of dashRuns(along.length, part.skipped, on, off)) {
    if (end - start >= MIN_PIECE) {
      const a = along.at(start);
      const b = along.at(end);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
  }
  ctx.stroke();
}

/** The part of a line near the canvas as dots `spacing` px apart, filled circles in one path (see strokeDashes). */
function fillDots(
  ctx: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  area: Rect,
  spacing: number,
  radius: number,
): void {
  const part = clipSegment(from, to, area);
  if (part === undefined) {
    return;
  }
  const along = alongSegment(part.from, part.to);
  ctx.beginPath();
  for (const [start] of dashRuns(along.length, part.skipped, 0, spacing)) {
    const dot = along.at(start);
    ctx.moveTo(dot.x + radius, dot.y);
    ctx.arc(dot.x, dot.y, radius, 0, Math.PI * 2);
  }
  ctx.fill();
}

/** A segment's length and the point `distance` px along it. */
function alongSegment(from: Point, to: Point): { length: number; at: (distance: number) => Point } {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const ux = length === 0 ? 0 : (to.x - from.x) / length;
  const uy = length === 0 ? 0 : (to.y - from.y) / length;
  return { length, at: (distance) => ({ x: from.x + ux * distance, y: from.y + uy * distance }) };
}

/** The arrows of one way, on screen. */
interface Arrows {
  from: Point;
  to: Point;
  color: string;
  alpha: number;
  /** The line's width. */
  width: number;
  /** The troops' badge, if shown: no arrow under it. */
  badge: Point | undefined;
}

/** Small open arrows along each way, pointing at the target, on the same pale edge as the line. */
function drawArrows(
  ctx: CanvasRenderingContext2D,
  arrows: readonly Arrows[],
  tile: number,
  colors: MapColors,
  area: Rect,
): void {
  const margin = Math.max(ARROW_MIN_MARGIN, tile * ARROW_MARGIN_SHARE);
  const spacing = Math.max(ARROW_MIN_SPACING, tile * ARROW_SPACING_SHARE);
  const badgeGap = badgeRadius(tile) * ARROW_BADGE_GAP;
  ctx.lineJoin = 'round';
  for (const arrow of arrows) {
    const dx = arrow.to.x - arrow.from.x;
    const dy = arrow.to.y - arrow.from.y;
    const length = Math.hypot(dx, dy);
    const half = Math.max(3.5, arrow.width * 1.6);
    const stroke = Math.max(1.6, arrow.width * 0.9);
    for (const along of chevronOffsets(length, margin, spacing, ARROW_MIN_LENGTH)) {
      const x = arrow.from.x + (dx * along) / length;
      const y = arrow.from.y + (dy * along) / length;
      if (!boxesMeet({ x, y }, { x, y }, area)) {
        continue;
      }
      if (arrow.badge !== undefined && Math.hypot(arrow.badge.x - x, arrow.badge.y - y) < badgeGap) {
        continue;
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(dy, dx));
      ctx.beginPath();
      ctx.moveTo(-half * 0.6, -half);
      ctx.lineTo(half * 0.5, 0);
      ctx.lineTo(-half * 0.6, half);
      ctx.globalAlpha = arrow.alpha;
      ctx.strokeStyle = colors.labelHalo;
      ctx.lineWidth = stroke + LINE_EDGE;
      ctx.stroke();
      ctx.strokeStyle = arrow.color;
      ctx.lineWidth = stroke;
      ctx.stroke();
      ctx.restore();
    }
  }
}

/**
 * The troops on the lines: the markers' badge (swords, sword, arrow) where they are now, above the
 * villages. Far out a dot. A farm round just sent folds into one badge with its number at the bottom
 * left of its village, and badges of one way that touch merge into one with their number
 * (`foldedBadges`, `mergeTouchingBadges`). The picked line's badge gets a gold ring and is drawn
 * last, on top.
 */
function drawLineBadges(ctx: CanvasRenderingContext2D, scene: MapScene): void {
  if (scene.lines.length === 0) {
    return;
  }
  const { camera, size, colors } = scene;
  const far = camera.tile < HOUSES_MIN_TILE;
  const radius = badgeRadius(camera.tile);
  const folded = foldedBadges(scene.lines, scene.nowMs, { lineId: scene.selectedLineId, villageId: scene.selectedId });
  const foldedIds = new Set(folded.flatMap((badge) => badge.lines.map((line) => line.id)));
  ctx.save();
  for (const badge of folded) {
    const corner = toScreen(camera, size, { x: badge.start.x, y: badge.start.y });
    // bottom left: the top row holds the markers and the right edge their return badge, which
    // steps down a row while attacks or supports come in too
    const centre = { x: corner.x + radius + 1, y: corner.y + camera.tile - radius - 1 };
    ctx.globalAlpha = Math.max(...badge.lines.map((line) => lineAlpha(line, scene)));
    drawLineBadge(ctx, centre, badge.kind, badge.lines.length, radius, far, colors);
  }
  const shown = scene.lines.flatMap((line) => {
    const position = foldedIds.has(line.id) ? undefined : linePosition(line, scene.nowMs);
    if (position === undefined) {
      return [];
    }
    const at = toScreen(camera, size, position);
    const outside = at.x < -radius || at.y < -radius || at.x > size.width + radius || at.y > size.height + radius;
    return outside ? [] : [{ line, at }];
  });
  const placed = mergeTouchingBadges(shown, radius * BADGE_MERGE_REACH, scene.selectedLineId);
  const picked = placed.filter((badge) => badge.line.id === scene.selectedLineId);
  for (const { line, at, count } of [...placed.filter((badge) => badge.line.id !== scene.selectedLineId), ...picked]) {
    ctx.globalAlpha = lineAlpha(line, scene);
    if (line.id === scene.selectedLineId) {
      ctx.beginPath();
      ctx.arc(at.x, at.y, radius + 3.5, 0, Math.PI * 2);
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = colors.outline;
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = colors.marker;
      ctx.stroke();
    }
    drawLineBadge(ctx, at, lineKind(line), count, radius, far, colors);
  }
  ctx.restore();
}

/** A troop badge on a line, with its number in a bubble when it stands for more than one movement. */
function drawLineBadge(
  ctx: CanvasRenderingContext2D,
  centre: Point,
  kind: MarkerKind,
  count: number,
  radius: number,
  far: boolean,
  colors: MapColors,
): void {
  drawTroopBadge(ctx, centre, kind, radius, far, colors);
  const text = markerCount(count);
  if (far || text === '' || radius < BADGE_COUNT_MIN_RADIUS) {
    return;
  }
  // on the badge's outer top corner, like the village markers' numbers
  ctx.font = countFont(radius);
  const at = { x: centre.x + radius * 0.85, y: centre.y - radius * 0.8 };
  drawCountBubble(ctx, text, at, countBubbleHalf(ctx, text, radius), radius, colors);
}

/** The canvas and DRAW_MARGIN around it. */
function drawArea(size: Size): Rect {
  return growRect({ left: 0, top: 0, width: size.width, height: size.height }, DRAW_MARGIN);
}

/** False when the box around `from` and `to` is clear of `area`: then the segment between them is too. */
function boxesMeet(from: Point, to: Point, area: Rect): boolean {
  return (
    Math.max(from.x, to.x) >= area.left &&
    Math.min(from.x, to.x) <= area.left + area.width &&
    Math.max(from.y, to.y) >= area.top &&
    Math.min(from.y, to.y) <= area.top + area.height
  );
}

/** Far out: a village is a square in the owner's colour, bigger for bigger villages. */
function drawVillageSquare(
  ctx: CanvasRenderingContext2D,
  middle: Point,
  tile: number,
  size: 0 | 1 | 2,
  color: string,
  edge: string,
): void {
  const side = Math.max(4, tile * SQUARE_SIDE[size]);
  ctx.beginPath();
  ctx.roundRect(middle.x - side / 2, middle.y - side / 2, side, side, side * 0.2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = edge;
  ctx.stroke();
}

/** The note's sheet of paper, in tiles: right and bottom edge from the field's middle, its width. */
const NOTE_MARK = { edge: 0.46, width: 0.24, minWidth: 8, dot: 0.16, dotAt: 0.32 } as const;

/**
 * A village with the player's own note (02-game-rules §23): a small sheet of paper with a
 * folded corner at the bottom right of the field, the one corner nothing else uses (used banner
 * and movement badges top left, NPC pennant and return badge top right, folded line badges bottom
 * left). Far out, where villages are squares, a paper-coloured dot.
 */
function drawNoteMark(ctx: CanvasRenderingContext2D, middle: Point, tile: number, colors: MapColors): void {
  ctx.lineWidth = Math.max(1, tile / 40);
  ctx.strokeStyle = colors.outline;
  ctx.fillStyle = colors.note;
  if (tile < HOUSES_MIN_TILE) {
    ctx.beginPath();
    ctx.arc(
      middle.x + tile * NOTE_MARK.dotAt,
      middle.y + tile * NOTE_MARK.dotAt,
      Math.max(2, tile * NOTE_MARK.dot),
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.stroke();
    return;
  }
  const width = Math.max(NOTE_MARK.minWidth, tile * NOTE_MARK.width);
  const height = width * 1.2;
  const right = middle.x + tile * NOTE_MARK.edge;
  const bottom = middle.y + tile * NOTE_MARK.edge;
  const left = right - width;
  const top = bottom - height;
  const fold = width * 0.35;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(right - fold, top);
  ctx.lineTo(right, top + fold);
  ctx.lineTo(right, bottom);
  ctx.lineTo(left, bottom);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // the folded corner and two lines of writing
  ctx.beginPath();
  ctx.moveTo(right - fold, top);
  ctx.lineTo(right - fold, top + fold);
  ctx.lineTo(right, top + fold);
  for (const share of [0.5, 0.72]) {
    ctx.moveTo(left + width * 0.2, top + height * share);
    ctx.lineTo(right - width * 0.2, top + height * share);
  }
  ctx.stroke();
}

/**
 * A banner keep far out, where it is a square (02-game-rules §22): a gold star at the top of
 * the field, whoever owns it, so the ring of keeps around the centre shows on the whole map. Nearer,
 * the fort itself shows (drawKeep).
 */
function drawKeepStar(ctx: CanvasRenderingContext2D, middle: Point, tile: number, colors: MapColors): void {
  const outer = Math.max(3, tile * 0.13);
  const centre = { x: middle.x, y: middle.y - Math.max(outer, tile * 0.36) };
  drawStar(ctx, centre, outer, colors, Math.max(1, tile / 40));
}

/** Gold ring with a dark edge around the selected village's field; a faint ring under the mouse. */
function drawFieldRing(
  ctx: CanvasRenderingContext2D,
  middle: Point,
  tile: number,
  colors: MapColors,
  kind: 'selected' | 'hovered',
): void {
  const half = Math.max(RING_MIN_HALF, tile / 2 - 2);
  ctx.beginPath();
  ctx.roundRect(middle.x - half, middle.y - half, half * 2, half * 2, half * 0.36);
  if (kind === 'selected') {
    ctx.lineWidth = 5;
    ctx.strokeStyle = colors.outline;
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = colors.marker;
    ctx.stroke();
  } else {
    ctx.lineWidth = 2;
    ctx.strokeStyle = colors.gridStrong;
    ctx.stroke();
  }
}

/** Dashed ring on an empty field the player jumped to. */
function drawMarkedField(ctx: CanvasRenderingContext2D, scene: MapScene, field: Coords): void {
  const { camera, size, colors } = scene;
  const middle = toScreen(camera, size, { x: field.x + 0.5, y: field.y + 0.5 });
  const half = Math.max(RING_MIN_HALF, camera.tile / 2 - 3);
  ctx.beginPath();
  ctx.roundRect(middle.x - half, middle.y - half, half * 2, half * 2, half * 0.36);
  ctx.lineWidth = 4;
  ctx.strokeStyle = colors.outline;
  ctx.setLineDash([6, 4]);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = colors.marker;
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawCrosshair(ctx: CanvasRenderingContext2D, middle: Point, colors: MapColors): void {
  const path = new Path2D();
  path.arc(middle.x, middle.y, 7, 0, Math.PI * 2);
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    path.moveTo(middle.x + dx * 4, middle.y + dy * 4);
    path.lineTo(middle.x + dx * 13, middle.y + dy * 13);
  }
  ctx.lineWidth = 4;
  ctx.strokeStyle = colors.outline;
  ctx.stroke(path);
  ctx.lineWidth = 2;
  ctx.strokeStyle = colors.marker;
  ctx.stroke(path);
}

/** Bands along the top and the left edge with every fifth coordinate (05-frontend §6). */
function drawAxes(ctx: CanvasRenderingContext2D, scene: MapScene, range: FieldRange | undefined): void {
  const { camera, size, colors } = scene;
  ctx.fillStyle = colors.axis;
  ctx.fillRect(0, 0, size.width, AXIS_TOP);
  ctx.fillRect(0, AXIS_TOP, AXIS_LEFT, size.height - AXIS_TOP);
  // a thin line where the bands end: they have the land's colour, so without it a name or a tree
  // that slides under the numbers would be cut off in mid-air
  ctx.strokeStyle = colors.gridStrong;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(AXIS_LEFT, size.height);
  ctx.lineTo(AXIS_LEFT, AXIS_TOP);
  ctx.lineTo(size.width, AXIS_TOP);
  ctx.stroke();
  if (range === undefined) {
    return;
  }
  ctx.font = `600 11px ${FONT}`;
  ctx.fillStyle = colors.axisText;
  ctx.strokeStyle = colors.axisText;
  ctx.lineWidth = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const ticks = new Path2D();
  for (const x of axisValues(range.minX, range.maxX)) {
    const screenX = toScreen(camera, size, { x: x + 0.5, y: 0 }).x;
    if (screenX > AXIS_LEFT + 10 && screenX < size.width - 6) {
      ctx.fillText(String(x), screenX, AXIS_TOP / 2 - 1);
      ticks.moveTo(crisp(screenX), AXIS_TOP - 3);
      ticks.lineTo(crisp(screenX), AXIS_TOP);
    }
  }
  for (const y of axisValues(range.minY, range.maxY)) {
    const screenY = toScreen(camera, size, { x: 0, y: y + 0.5 }).y;
    if (screenY > AXIS_TOP + 8 && screenY < size.height - 6) {
      ctx.fillText(String(y), AXIS_LEFT / 2 - 1, screenY);
      ticks.moveTo(AXIS_LEFT - 3, crisp(screenY));
      ticks.lineTo(AXIS_LEFT, crisp(screenY));
    }
  }
  ctx.stroke(ticks);
}

/** Lines one pixel wide look sharp on half pixels. */
function crisp(value: number): number {
  return Math.round(value) + 0.5;
}

function shorten(name: string): string {
  return name.length > LABEL_MAX_CHARS ? `${name.slice(0, LABEL_MAX_CHARS - 1)}…` : name;
}
