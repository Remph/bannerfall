// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Icon } from './Icon';
import { MEDIEVAL_ICONS } from './medievalIcons';
import { PLAIN_SIGNS } from './plainSigns';

describe('Icon', () => {
  afterEach(cleanup);

  it('shows the medieval silhouette in the text colour', () => {
    const { container } = render(<Icon name="BARRACKS" />);
    const path = container.querySelector('svg path');
    expect(path?.getAttribute('d')).toBe(MEDIEVAL_ICONS.BARRACKS);
    expect(path?.getAttribute('fill')).toBe('currentColor');
  });

  it('keeps the resource colours', () => {
    const { container } = render(<Icon name="wood" />);
    expect(container.querySelector('path')?.getAttribute('fill')).toBe('#9a6a3a');
  });

  it('draws the plain signs (chevrons, close …) as lines', () => {
    const { container } = render(<Icon name="chevronRight" />);
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(container.querySelector('path')?.getAttribute('stroke')).toBe('currentColor');
  });

  it('has no name twice: a medieval icon would hide a plain sign', () => {
    expect(Object.keys(PLAIN_SIGNS).filter((name) => name in MEDIEVAL_ICONS)).toEqual([]);
  });
});
