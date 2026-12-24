// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapColors } from './mapDraw';
import {
  drawHill,
  drawKeep,
  drawMountain,
  drawPennant,
  drawTree,
  drawUsedBanner,
  drawVillage,
  picturesOf,
  readMapInks,
} from './mapDrawings';

/** Stands in for a canvas context (jsdom has none): keeps what is painted and where pictures are laid. */
class FakeContext {
  fillStyle = '';
  strokeStyle = '';
  lineWidth = 1;
  lineJoin = '';
  globalAlpha = 1;
  filled: string[] = [];
  laid: Array<{ x: number; y: number; width: number }> = [];
  private readonly ratio: number;
  constructor(ratio = 1) {
    this.ratio = ratio;
  }
  getTransform = () => ({ a: this.ratio });
  fill = () => this.filled.push(this.fillStyle);
  stroke() {}
  drawImage = (image: HTMLCanvasElement, x: number, y: number) => this.laid.push({ x, y, width: image.width });
  save() {}
  restore() {}
  translate() {}
  scale() {}
  setTransform() {}
  beginPath() {}
  ellipse() {}
}

const made: FakeContext[] = [];
const inks = readMapInks({ getPropertyValue: (name: string) => name } as unknown as CSSStyleDeclaration);
let look = 0;
/** Colours that no test before has used, so every picture is drawn anew. */
const newColors = () =>
  ({
    outline: 'outline',
    marker: 'marker',
    note: 'note',
    bannerUsed: 'bannerUsed',
    tree: 'tree',
    treeShade: 'treeShade',
    treeLight: 'treeLight',
    conifer: `conifer ${look++}`,
    inks,
  }) as unknown as MapColors;
const context = (ratio?: number) => {
  const fake = new FakeContext(ratio);
  return { fake, ctx: fake as unknown as CanvasRenderingContext2D };
};

beforeEach(() => {
  made.length = 0;
  vi.stubGlobal('Path2D', class {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
    const own = new FakeContext();
    made.push(own);
    return own as unknown as null;
  });
});

describe('the drawings on the map', () => {
  it('know a colour for every shape', () => {
    const colors = newColors();
    const kept = picturesOf(colors);
    const { ctx } = context();
    const at = { x: 50, y: 50 };
    for (let stage = 0; stage <= 5; stage++) {
      drawVillage(ctx, kept, at, 40, stage, 'owner', colors);
    }
    drawKeep(ctx, kept, at, 40, 'owner', colors);
    drawPennant(ctx, kept, at, 40, 0, colors);
    drawUsedBanner(ctx, kept, at, 40, colors);
    drawMountain(ctx, kept, at, 40, false, colors);
    for (const shape of ['double', 'round', 'low', 'pointed'] as const) {
      drawHill(ctx, kept, shape, at, 40, 1, false, colors);
    }
    for (const shape of ['fir', 'poplar', 'leafy'] as const) {
      drawTree(ctx, kept, shape, at, 8, colors);
    }
    expect(made).toHaveLength(17);
    for (const picture of made) {
      // a shape without a colour of its own is filled with the outline's
      expect(picture.filled).not.toContain('outline');
      expect(picture.filled.length).toBeGreaterThan(0);
    }
  });

  it('give every stage of a village its owner’s colour', () => {
    const colors = newColors();
    const { ctx } = context();
    for (let stage = 0; stage <= 5; stage++) {
      drawVillage(ctx, picturesOf(colors), { x: 0, y: 0 }, 40, stage, 'owner', colors);
      // the patch under it and at least one roof
      expect(made[stage]?.filled.filter((color) => color === 'owner').length).toBeGreaterThan(1);
    }
  });

  it('are drawn once per size and laid on whole device pixels in their own size', () => {
    const colors = newColors();
    const kept = picturesOf(colors);
    const { ctx, fake } = context(1.25);
    drawPennant(ctx, kept, { x: 10.3, y: 20.7 }, 33, 0, colors);
    drawPennant(ctx, kept, { x: 90.1, y: 20.7 }, 33, 0, colors);
    expect(made).toHaveLength(1);
    expect(fake.laid).toHaveLength(2);
    // 33 css px are 41 device px, and the picture reaches 0.8 fields to each side
    expect(fake.laid[0]).toEqual({ x: 13 - 33, y: 26 - 33, width: 66 });
    drawPennant(ctx, kept, { x: 10.3, y: 20.7 }, 40, 0, colors);
    expect(made).toHaveLength(2);
  });
});
