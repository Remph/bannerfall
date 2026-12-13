import { describe, expect, it } from 'vitest';
import navigationCss from './navigation.module.css?raw';

/** The rules whose selector contains `selector`: their bodies. */
function bodies(css: string, selector: string): string[] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, selectors = '']) => selectors.includes(selector))
    .map(([, , body = '']) => body);
}

describe('navigation styles', () => {
  it('quiets a building entry not built yet by colour, never by opacity (newcomer fixes review 2026-12)', () => {
    // opacity takes the label below the contrast its muted colour is made for
    const rules = bodies(navigationCss, '[data-not-built]');
    expect(rules.length).toBeGreaterThan(0);
    for (const body of rules) {
      expect(body).not.toMatch(/opacity/);
      expect(body).toMatch(/--color-text-muted/);
    }
  });
});
