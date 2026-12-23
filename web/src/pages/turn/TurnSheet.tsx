import { errorMessage } from '../../api/errors';
import { useCurrentAccount } from '../../api/queries/auth';
import { useSetAway, useSetReady, type Turn, type TurnInfo } from '../../api/queries/turn';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { Icon, type IconName } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { SwitchRow } from '../../components/SwitchRow';
import { useI18n } from '../../i18n';
import { HostTurnControls } from './HostTurnControls';
import { hoursText } from './turnHours';
import styles from './TurnSheet.module.css';

const stateIcons: Record<Turn['players'][number]['state'], IconName> = {
  PLANNING: 'clock',
  READY: 'check',
  AWAY: 'moon',
};

/**
 * Behind the strip: who is ready, how the turn is timed, "I'm away" (nobody waits for the player then)
 * and for the host the timer (02-game-rules §35).
 */
export function TurnSheet({
  open,
  onClose,
  info,
  turn,
}: {
  open: boolean;
  onClose: () => void;
  info: TurnInfo;
  /** The players, once they have loaded. */
  turn: Turn | undefined;
}) {
  const { t } = useI18n();
  return (
    <Sheet open={open} onClose={onClose} title={t.turn.numberOf(info.number, info.limit)}>
      <Content info={info} turn={turn} />
    </Sheet>
  );
}

function Content({ info, turn }: { info: TurnInfo; turn: Turn | undefined }) {
  const { t } = useI18n();
  const labels = t.turn.sheet;
  const me = useCurrentAccount();
  const setReady = useSetReady();
  const setAway = useSetAway();
  const failure = setReady.error ?? setAway.error;
  const timing = info.stopped
    ? labels.stopped
    : info.pace === 'TABLE'
      ? labels.table(info.minutes)
      : labels.daily(hoursText(info.hours, t.turn.host.and));
  return (
    <div className={styles.sheet}>
      <p className={styles.timing}>{timing}</p>
      {!info.stopped && info.deadline === null && <p className={styles.timing}>{labels.waits}</p>}
      <section aria-labelledby="turn-players">
        <h3 id="turn-players" className={styles.heading}>
          {labels.players}
        </h3>
        {turn === undefined ? (
          <p>{t.common.loading}</p>
        ) : turn.players.length === 0 ? (
          <p>{labels.noPlayers}</p>
        ) : (
          <ul className={styles.players}>
            {turn.players.map((player) => (
              <li key={player.id} className={styles.player} data-state={player.state}>
                <Icon name={stateIcons[player.state]} className={styles.stateIcon} />
                <span className={styles.name}>
                  {player.name}
                  {player.id === me.playerId && <span className={styles.you}> ({labels.you})</span>}
                </span>
                <span className={styles.state}>{labels.states[player.state]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {failure !== null && <ErrorMessage>{errorMessage(t, failure)}</ErrorMessage>}
      {turn !== undefined && turn.me !== null && (
        <div className={styles.mine}>
          {turn.me !== 'AWAY' && (
            <Button
              type="button"
              variant={turn.me === 'READY' ? 'secondary' : 'primary'}
              gameAction
              onClick={() => setReady.mutate(turn.me !== 'READY')}
            >
              {turn.me === 'READY' ? t.turn.strip.takeBack : t.turn.strip.ready}
            </Button>
          )}
          <div>
            <SwitchRow
              label={labels.away}
              checked={turn.me === 'AWAY'}
              disabled={setAway.isPending}
              onChange={(away) => setAway.mutate(away)}
            />
            <p className={styles.hint}>{labels.awayHint}</p>
          </div>
        </div>
      )}
      <p className={styles.hint}>{labels.explain}</p>
      {me.role === 'ADMIN' && (
        <section aria-labelledby="turn-host">
          <h3 id="turn-host" className={styles.heading}>
            {t.turn.host.title}
          </h3>
          <HostTurnControls
            info={info}
            planning={turn?.players.filter((player) => player.state === 'PLANNING').length ?? 0}
          />
        </section>
      )}
    </div>
  );
}
