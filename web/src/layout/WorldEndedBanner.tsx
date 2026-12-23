import { Link } from 'react-router';
import { useVictory, useWorld, type WorldResult } from '../api/queries/world';
import { Icon } from '../components/Icon';
import { useI18n } from '../i18n';
import { rankingPath } from '../pages/ranking/rankingPaths';
import { endHeadline, useMySide } from '../pages/ranking/victoryState';
import styles from './VictoryStrips.module.css';

/**
 * The strip under the top bar once the world has ended (02-game-rules §22): on gold, the end as
 * its title, who won ("your guild" when it was the player's) and a link to the result above the
 * ranking. It stays while the world is frozen and is the reason the game's buttons are off.
 */
export function WorldEndedBanner() {
  const world = useWorld().data;
  const ended = world?.phase === 'ENDED';
  const victory = useVictory(ended).data;
  return ended ? <EndedStrip result={victory?.result ?? null} turn={world.turn?.number ?? null} /> : null;
}

/** The strip; the winner line once the result has loaded. */
function EndedStrip({ result, turn }: { result: WorldResult | null; turn: number | null }) {
  const { t } = useI18n();
  const mine = useMySide();
  return (
    <aside className={styles.ended} aria-label={t.endedBanner.label}>
      <Icon name="keep" className={styles.icon} />
      <div className={styles.endedText}>
        <strong className={styles.endedTitle}>{turn === null ? t.worldEnd.title : t.turn.endedAfter(turn)}</strong>
        {result !== null && <span>{endHeadline(t, result.winner, mine(result.winner))}</span>}
        <Link viewTransition className={styles.endedLink} to={rankingPath(0)}>
          {t.endedBanner.link} <Icon name="chevronRight" />
        </Link>
      </div>
    </aside>
  );
}
