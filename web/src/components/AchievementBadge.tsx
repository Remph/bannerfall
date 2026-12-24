import { MAX_LEVEL, isAchievementCategory, type AchievementCategory, type Badge } from '../game/achievements';
import styles from './AchievementBadge.module.css';
import { BADGE_SYMBOLS } from './badgeParts';

const levelTones = ['bronze', 'silver', 'gold'] as const;

interface AchievementBadgeProps {
  badge: Badge;
  /** Side length in px. */
  size?: number;
}

/**
 * The badge of an achievement (05-frontend §8): a coin with the symbol of its category. Bronze, silver or gold
 * for the level of a levelled achievement, green for a one-time one, a dashed grey outline while not earned.
 * Purely decorative (`aria-hidden`): the text next to it carries name and level.
 */
export function AchievementBadge({ badge, size = 48 }: AchievementBadgeProps) {
  const category: AchievementCategory = isAchievementCategory(badge.category) ? badge.category : 'TIME';
  const level = Math.min(badge.level, MAX_LEVEL);
  const tone = level === 0 ? 'locked' : badge.leveled ? (levelTones[level - 1] ?? 'gold') : 'once';
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      className={[styles.badge, styles[tone]].join(' ')}
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="24" cy="24" r="22" className={styles.coin} />
      <circle cx="24" cy="24" r="17.6" className={styles.ring} />
      <path d={BADGE_SYMBOLS[category]} transform="translate(24 24)" className={styles.symbol} />
    </svg>
  );
}
