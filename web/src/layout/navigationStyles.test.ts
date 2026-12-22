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

  it('lays the folded rail in the page when the window is too low for its 44 px entries', () => {
    // the folded rail (1024 to 1199 px) used to scroll by one entry beside the page at 1024x768
    const folded = navigationCss.slice(navigationCss.indexOf('@media (min-width: 1024px) and (max-width: 1199.98px)'));
    const low = folded.match(/@media \(max-height: (\d+)\.98px\)\s*\{\s*\.rail\s*\{([^}]*)\}/);
    expect(low).not.toBeNull();
    // 16 entries of 44 px, the gaps, a heading and the padding under a 92 px sky need about 815 px
    expect(Number(low![1])).toBeGreaterThanOrEqual(815);
    expect(low![2]).toMatch(/position:\s*static/);
  });
});
