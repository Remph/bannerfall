import { describe, expect, it } from 'vitest';
import { de } from './de';

describe('German times', () => {
  it('have "um" before an hour, and none before a weekday', () => {
    expect(de.buildQueue.readyAt('06:42')).toBe('fertig um\u00a006:42');
    expect(de.buildQueue.readyAt('Do., 06:42')).toBe('fertig Do., 06:42\u00a0Uhr');
  });
});
