import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Point } from '../../game/mapView';
import { drawMap, villageColor, type MapColors, type MapScene } from './mapDraw';

/** What the landscape lays on the map, in order: the drawing and where it stands. */
const laid = vi.hoisted(() => [] as Array<{ what: string; at: Point }>);
vi.mock('./mapDrawings', async (original) => ({
  ...(await original<typeof import('./mapDrawings')>()),
  drawTree: (_ctx: unknown, _kept: unknown, _shape: string, at: Point) => laid.push({ what: 'tree', at }),
  drawHill: (_ctx: unknown, _kept: unknown, _shape: string, at: Point) => laid.push({ what: 'hill', at }),
  drawMountain: (_ctx: unknown, _kept: unknown, at: Point) => laid.push({ what: 'mountain', at }),
}));

const colors = {
  enemy: 'red',
  kinds: { own: 'gold', mate: 'green', player: 'blue', npc: 'violet', barbarian: 'grey' },
} as unknown as MapColors;

describe('villageColor', () => {
  it('is the owner’s colour, and red for an enemy whoever owns the village', () => {
    expect(villageColor('npc', false, false, colors)).toBe('violet');
    expect(villageColor('mate', false, true, colors)).toBe('green');
    expect(villageColor('npc', true, false, colors)).toBe('red');
    expect(villageColor('player', true, false, colors)).toBe('red');
  });

  it('is green for an allied lord, unless his village is marked as an enemy', () => {
    expect(villageColor('npc', false, true, colors)).toBe('green');
    expect(villageColor('npc', true, true, colors)).toBe('red');
  });
});

describe('the landscape', () => {
  const MAP_SIZE = 100;
  const TILE = 40;
  /** Shapes put together from others, by how many. */
  let joined: FakePath[] = [];
  class FakePath {
    parts = 0;
    constructor() {
      joined.push(this);
    }
    moveTo() {}
    lineTo() {}
    quadraticCurveTo() {}
    addPath() {
      this.parts++;
    }
  }
  /** Takes every call and does nothing. */
  const context = new Proxy(
    {},
    { get: (_target, name) => (name === 'getTransform' ? () => ({ a: 1 }) : () => {}), set: () => true },
  ) as CanvasRenderingContext2D;
  /** Draws the fields from `from` on, `fields` in each direction. */
  const draw = (from: Point, fields: number) => {
    laid.length = 0;
    joined = [];
    const size = { width: fields * TILE, height: fields * TILE };
    const camera = { x: from.x + fields / 2, y: from.y + fields / 2, tile: TILE };
    const scene = { camera, size, mapSize: MAP_SIZE, villages: [], movements: [], lines: [], enemyIds: new Set() };
    drawMap(context, { ...scene, colors: { ...colors, inks: {}, badges: {} }, marked: null } as unknown as MapScene);
    return laid.map(({ what, at }) => ({ what, x: from.x + at.x / TILE, y: from.y + at.y / TILE }));
  };

  beforeEach(() => {
    vi.stubGlobal('Path2D', FakePath);
    vi.stubGlobal(
      'DOMMatrix',
      class {
        translate = () => this;
        rotate = () => this;
        scale = () => this;
      },
    );
  });

  it('has the back ones first, so no tree behind a mountain grows on it', () => {
    const all = draw({ x: 0, y: 0 }, MAP_SIZE);
    expect(new Set(all.map(({ what }) => what))).toEqual(new Set(['tree', 'hill', 'mountain']));
    expect(all.map(({ y }) => y)).toEqual(all.map(({ y }) => y).sort((a, b) => a - b));
  });

  it('keeps mountains off the map’s edge, which would cut them', () => {
    for (const { x, y } of draw({ x: 0, y: 0 }, MAP_SIZE).filter(({ what }) => what === 'mountain')) {
      expect(Math.min(x, y, MAP_SIZE - x)).toBeGreaterThan(1);
      expect(y).toBeLessThan(MAP_SIZE);
    }
  });

  it('shows a mountain that reaches into the canvas from the field below, also across two pieces of land', () => {
    const mountains = draw({ x: 0, y: 0 }, MAP_SIZE).filter(({ what }) => what === 'mountain');
    // at the top of a piece of land, with the piece above it on the canvas
    expect(mountains.some(({ y }) => Math.floor(y) % 20 === 0)).toBe(true);
    for (const { x, y } of mountains) {
      const seen = draw({ x: Math.floor(x) - 5, y: Math.floor(y) - 10 }, 10);
      expect(seen.some((one) => one.what === 'mountain' && Math.hypot(one.x - x, one.y - y) < 0.01)).toBe(true);
    }
  });

  it('draws only the river waves near the canvas: a phone’s GPU streaks shapes far off it', () => {
    const waves = () => Math.max(...joined.map(({ parts }) => parts));
    draw({ x: 0, y: 0 }, MAP_SIZE);
    const all = waves();
    draw({ x: 0, y: 0 }, 5);
    expect(all).toBeGreaterThan(10);
    expect(waves()).toBeLessThan(all / 4);
  });
});
