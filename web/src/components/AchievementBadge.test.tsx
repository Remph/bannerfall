// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { achievementCategories } from '../game/achievements';
import { AchievementBadge } from './AchievementBadge';
import styles from './AchievementBadge.module.css';
import { BADGE_SYMBOLS } from './badgeParts';

const draw = (category: string, level: number, leveled: boolean) =>
  render(<AchievementBadge badge={{ key: 'GROWTH', category, level, leveled }} />).container.querySelector('svg')!;

describe('AchievementBadge', () => {
  afterEach(cleanup);

  it('shows the symbol of its category', () => {
    for (const category of achievementCategories) {
      expect(draw(category, 1, true).querySelector('path')?.getAttribute('d')).toBe(BADGE_SYMBOLS[category]);
    }
  });

  it.each([
    [0, true, 'locked'],
    [1, true, 'bronze'],
    [2, true, 'silver'],
    [3, true, 'gold'],
    [1, false, 'once'],
  ])('level %i (levelled: %s) is %s', (level, leveled, tone) => {
    expect(draw('ARMY', level, leveled).classList.contains(styles[tone]!)).toBe(true);
  });
});
