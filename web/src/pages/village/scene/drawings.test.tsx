// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { buildingTypes, type BuildingType } from '../../../game/gameData';
import { BUILDING_PARTS } from './buildingParts';
import { Casting } from './casting';
import { BuildingDrawing } from './drawings';
import { growthOf, maxLevels } from './growth';
import { Part, type PartArt } from './Part';
import { PLANT_PARTS } from './plantParts';
import css from './VillageScene.module.css?raw';

afterEach(cleanup);

function draw(type: BuildingType, level: number, casting = false): string {
  const { container } = render(
    <svg>
      <Casting value={casting}>
        <BuildingDrawing type={type} growth={growthOf(type, level)} />
      </Casting>
    </svg>,
  );
  const html = container.innerHTML;
  cleanup();
  return html;
}

const parts: [string, PartArt][] = Object.entries({ ...BUILDING_PARTS, ...PLANT_PARTS });

describe('the drawings', () => {
  it('has a colour for everything a drawing is made of', () => {
    const inks = new Set(parts.flatMap(([, part]) => part.layers.map(([ink]) => ink)));
    expect([...inks].filter((ink) => !css.includes(`.${ink} {\n  --ink: var(--village-`))).toEqual([]);
  });

  it('never animates transform or opacity in a loop, which blurs the buildings in Chromium', () => {
    for (const loop of ['wave', 'puff', 'hammer']) {
      const frames = new RegExp(`@keyframes ${loop} \\{[\\s\\S]*?\\n\\}`).exec(css)?.[0] ?? '';
      expect(frames).toMatch(/--\w+: /);
      expect(frames).not.toMatch(/transform|opacity/);
    }
  });

  it.each(parts)('%s is a closed drawing standing on its spot', (_, part) => {
    for (const d of [part.edge, ...part.layers.map(([, , path]) => path)]) {
      expect(d.split(/(?=M)/).every((shape) => /z$/i.test(shape))).toBe(true);
    }
    expect(part.w).toBeGreaterThan(0);
    expect(part.h).toBeGreaterThan(0);
  });

  it.each(buildingTypes.filter((type) => maxLevels[type] >= 10))(
    '%s changes at least three times as it grows',
    (type) => {
      const looks = new Set(Array.from({ length: maxLevels[type] }, (_, index) => draw(type, index + 1)));
      expect(looks.size).toBeGreaterThanOrEqual(4);
    },
  );

  it('throws its shadow with its outline alone', () => {
    const { container } = render(
      <svg>
        <Casting value={true}>
          <Part of={BUILDING_PARTS.castle} w={100} />
        </Casting>
      </svg>,
    );
    expect(container.querySelectorAll('path')).toHaveLength(1);
  });

  it('draws the same outline round a small and a large drawing', () => {
    const width = (w: number) => {
      const { container } = render(
        <svg>
          <Part of={PLANT_PARTS.pine} w={w} />
        </svg>,
      );
      const scale = Number(/scale\(([\d.]+)/.exec(container.innerHTML)?.[1]);
      const stroke = Number.parseFloat(container.querySelector('path')?.style.strokeWidth ?? '');
      cleanup();
      return scale * stroke;
    };
    expect(width(20)).toBeCloseTo(width(60), 1);
  });
});
