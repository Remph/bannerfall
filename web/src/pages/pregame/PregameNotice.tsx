import { usePublicWorld } from '../../api/queries/world';
import { formatDateTime } from '../../game/format';
import { useI18n } from '../../i18n';
import { OpeningCountdown } from './OpeningCountdown';
import { Message } from '../../components/Message';
import { Note } from '../../components/Note';
import styles from './Pregame.module.css';

/**
 * Under the login and register forms while the world has not opened: when it opens, and
 * that an account can be created already. A Blitz and a world in turns say what they are, also once they
 * are open (the turn being planned too); any other open world says nothing.
 */
export function PregameNotice() {
  const { t, language } = useI18n();
  const world = usePublicWorld();
  if (world.data === undefined) {
    return null;
  }
  const { name, opensAt, phase, mode, turn, turnLimit } = world.data;
  // more than one thing to say under a login form is a heap: what the world is comes last, and only once
  const modeNote = mode === 'BLITZ' ? t.pregame.notice.blitz : mode === 'TURNS' ? t.pregame.notice.turns : null;
  if (phase !== 'PREGAME') {
    return modeNote !== null && phase === 'OPEN' ? (
      <aside className={styles.notice} aria-label={name}>
        <Note sign="clock" small more={turn != null && t.pregame.notice.turn(turn, turnLimit)}>
          {modeNote}
        </Note>
      </aside>
    ) : null;
  }
  return (
    <aside className={styles.notice} aria-label={t.pregame.title(name)}>
      {opensAt === null || opensAt === undefined ? (
        <Message sign="info" title={t.pregame.title(name)} text={t.pregame.notice.register} />
      ) : (
        <Message
          sign="clock"
          title={t.pregame.notice.opensAt(name, formatDateTime(Date.parse(opensAt), language))}
          text={
            <>
              {t.pregame.countdown}: <OpeningCountdown opensAt={opensAt} />. {t.pregame.notice.register}
            </>
          }
        />
      )}
      {modeNote !== null && (
        <Note sign="info" small>
          {modeNote}
        </Note>
      )}
    </aside>
  );
}
