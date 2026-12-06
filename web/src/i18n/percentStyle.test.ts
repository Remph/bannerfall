import { describe, expect, it } from 'vitest';
import enSource from './en.ts?raw';
import lettersSource from './letters-en.ts?raw';

/**
 * English writes a percent without a space ("3.7% of 60%"), as `Intl` formats a share next to it
 * (2.1.1: one text was left with "35 %"). German keeps its space.
 */
describe('English percent style', () => {
  it.each([
    ['en.ts', enSource],
    ['letters-en.ts', lettersSource],
  ])('%s has no space before a percent sign', (_name, source) => {
    expect(source.length).toBeGreaterThan(1000);
    const spaced = source.split('\n').filter((line) => /[\d}]\s%/.test(line));
    expect(spaced).toEqual([]);
  });
});
