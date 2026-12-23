import { Icon } from '../components/Icon';
import { formatTime } from '../game/format';
import { useI18n } from '../i18n';
import styles from './VictoryStrips.module.css';
import { useRestsUntil } from './worldEnd';

/**
 * The strip under the top bar while a Blitz rests for the night (02-game-rules §33.2): the world
 * stands still, the game's buttons are off, and everything keeps the time it had left until it wakes.
 */
export function WorldRestingBanner() {
  const { t, language } = useI18n();
  const until = useRestsUntil();
  if (until === null) {
    return null;
  }
  return (
    <aside className={styles.paused} aria-label={t.restingBanner.label}>
      <Icon name="moon" className={styles.icon} />
      <div className={styles.restingText}>
        <strong className={styles.endedTitle}>{t.restingBanner.title(formatTime(Date.parse(until), language))}</strong>
        <span>{t.restingBanner.text}</span>
      </div>
    </aside>
  );
}
