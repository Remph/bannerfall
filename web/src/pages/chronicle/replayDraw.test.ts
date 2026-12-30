import { describe, expect, it } from 'vitest';
import { replayStates } from '../../game/chronicle';
import { chronicleFixture, replayPagesFixture } from '../../testing/chronicleFixture';
import type { MapColors } from '../map/mapDraw';
import { drawReplay, sideColors, viewOf } from './replayDraw';

/** A 2D context that only records the squares it fills and the rings it strokes. */
function recorder() {
  const squares: { x: number; y: number; color: string }[] = [];
  let rings = 0;
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    fillRect(x: number, y: number) {
      squares.push({ x, y, color: String(ctx.fillStyle) });
    },
    strokeRect() {},
    save() {},
    restore() {},
    translate() {},
    scale() {},
    beginPath() {},
    rect() {},
    clip() {},
    fill() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    arc() {
      rings += 1;
    },
    stroke() {},
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, squares, rings: () => rings };
}

const colors = {
  grass: 'grass',
  edge: 'edge',
  outline: 'outline',
  marker: 'marker',
  kinds: { own: 'own', mate: 'mate', player: 'player', npc: 'npc', barbarian: 'barbarian' },
} as unknown as MapColors;

const guild = (id: number) => ({ kind: 'GUILD' as const, id, name: 'G', tag: 'G', npc: false, mine: false });

class FakePath {
  moveTo() {}
  arc() {}
}

describe('the replay map (2.1 I1)', () => {
  it('draws each village of a day in its owner colour, the reader in the own colour', () => {
    (globalThis as { Path2D?: unknown }).Path2D = FakePath;
    const states = replayPagesFixture.flatMap((frames) => replayStates(3, frames));
    const { ctx, squares } = recorder();

    drawReplay(ctx, {
      side: 100,
      map: chronicleFixture.map,
      state: states[0]!,
      colors,
      theme: 'light',
      highlight: null,
    });

    // the ground first, then one square per village (10 px fields, the middle at x + 5)
    const villages = squares.slice(1);
    expect(villages.map((square) => square.color)).toEqual(['own', expect.stringMatching(/^hsl/), 'barbarian']);
    expect(villages[0]).toMatchObject({ x: 20, y: 20 });
  });

  it('shows the conquest on the day after it and rings the picked village', () => {
    (globalThis as { Path2D?: unknown }).Path2D = FakePath;
    const states = replayPagesFixture.flatMap((frames) => replayStates(3, frames));
    const { ctx, squares, rings } = recorder();

    drawReplay(ctx, { side: 100, map: chronicleFixture.map, state: states[2]!, colors, theme: 'dark', highlight: 1 });

    expect(squares.slice(1, 4).map((square) => square.color)).toEqual(['own', 'own', 'own']);
    expect(rings()).toBeGreaterThan(0);
  });

  it('keeps every other side away from the own yellow', () => {
    for (let id = 1; id <= 60; id++) {
      for (const theme of ['light', 'dark'] as const) {
        const [color] = sideColors([guild(id)], colors, theme);
        const hue = Number(/hsl\((\d+)/.exec(color ?? '')?.[1]);
        expect(Math.abs(((hue - 45 + 540) % 360) - 180)).toBeGreaterThanOrEqual(32);
      }
    }
  });

  it('gives every guild a colour of its own, whatever their ids', () => {
    // 1 and 35 are nearly the same colour on the other maps
    const ids = [1, 35, 69, 2, 36, 3];
    const hues = sideColors(ids.map(guild), colors, 'dark').map((color) => Number(/hsl\((\d+)/.exec(color)?.[1]));
    hues.forEach((hue, i) =>
      hues.slice(i + 1).forEach((other) => {
        expect(Math.abs(((hue - other + 540) % 360) - 180)).toBeGreaterThanOrEqual(20);
      }),
    );
  });

  it('keeps the own yellow and the lords without a guild as on the maps', () => {
    const lord = { kind: 'PLAYER' as const, id: 9, name: 'Eckhart', tag: null, npc: true, mine: false };
    expect(sideColors([{ ...guild(1), mine: true }, lord], colors, 'light')).toEqual(['own', 'npc']);
  });

  it('zooms to the villages of the story with a margin, inside the map', () => {
    const villages = [
      { x: 180, y: 190, keep: false },
      { x: 210, y: 230, keep: false },
    ];
    expect(viewOf({ ...chronicleFixture.map, size: 400, villages })).toEqual({ x: 171, y: 186, span: 49 });
    expect(viewOf({ ...chronicleFixture.map, size: 400, villages: [{ x: 1, y: 398, keep: false }] })).toEqual({
      x: 0,
      y: 372,
      span: 28,
    });
  });
});
