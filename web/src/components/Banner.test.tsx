// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { bannerTypes, isStandard, type BannerType } from '../game/gameData';
import { I18nContext } from '../i18n';
import { en } from '../i18n/en';
import { Banner } from './Banner';
import { EMBLEMS, POINTED, STAR, SWALLOWTAIL } from './bannerParts';

function draw(type: BannerType, tier: number): SVGSVGElement {
  const { container } = render(
    <I18nContext value={{ language: 'en', t: en, setLanguage: () => {} }}>
      <Banner type={type} tier={tier} />
    </I18nContext>,
  );
  return container.querySelector('svg')!;
}

const shapes = (svg: SVGSVGElement) => [...svg.querySelectorAll('path')].map((path) => path.getAttribute('d'));

describe('Banner', () => {
  afterEach(cleanup);

  it.each([1, 2, 3])('shows tier %i without colour: as many stars, and the tip on the bar only at the top', (tier) => {
    const drawn = shapes(draw('WAR', tier));
    expect(drawn.filter((d) => d === STAR)).toHaveLength(tier);
    expect(drawn.includes(SWALLOWTAIL.bar + SWALLOWTAIL.tip)).toBe(tier === 3);
  });

  it('hangs the standards as a pointed cloth and the village banners as a swallowtail', () => {
    for (const type of bannerTypes) {
      const drawn = shapes(draw(type, 1));
      expect(drawn).toContain(isStandard(type) ? POINTED.cloth : SWALLOWTAIL.cloth);
      expect(drawn).toContain(EMBLEMS[type]);
    }
  });

  it('has a symbol of its own for every type', () => {
    expect(new Set(Object.values(EMBLEMS)).size).toBe(bannerTypes.length);
  });

  it('is named with its type and tier', () => {
    draw('WAR', 2);
    expect(screen.getByRole('img', { name: 'War banner, tier II' })).toBeDefined();
  });
});
