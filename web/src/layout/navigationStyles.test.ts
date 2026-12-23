import { describe, expect, it } from 'vitest';
import appLayoutCss from './AppLayout.module.css?raw';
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

describe('the frame during a page change', () => {
  it('gives the phone’s sky its new size at once: Firefox squashes a header that still grows', () => {
    expect(appLayoutCss).toMatch(
      /:root:is\(:active-view-transition, [^{]*\.topBar, \.orb, \.hills\) \{\s*transition: none;/,
    );
  });

  it('captures the strips on their own at every width, or they stand there twice under a sky of another height', () => {
    expect(appLayoutCss).toMatch(/^\.strips \{\s*view-transition-name: strips;/m);
  });
});

describe('strips above the page', () => {
  it('move aside for the Now column and stand in the same place on the map, the victory clock (a link) too', () => {
    // with only the asides moved, the clock ran on under the Now column
    const rules = [...appLayoutCss.matchAll(/\.strips > ([^{]+)\{[^}]*margin-right/g)].map(([, what = '']) =>
      what.trim(),
    );
    expect(rules).toEqual([':is(aside, a)', ':is(aside, a)']);
  });
});
