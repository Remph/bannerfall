import { describe, expect, it } from 'vitest';
import villageCss from './VillagePage.module.css?raw';

describe('village page styles', () => {
  it('keeps the attack notice, which is one big link, at least a touch target high', () => {
    // on one line (768 px and wider) it used to be only 38 px high
    const body = villageCss.match(/\n\.attacks\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(body).toMatch(/min-height:\s*var\(--touch-target\)/);
  });
});
