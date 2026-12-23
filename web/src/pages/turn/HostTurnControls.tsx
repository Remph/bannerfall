import { useState } from 'react';
import { errorMessage } from '../../api/errors';
import { useControlTurn, useRunTurn, type TurnInfo } from '../../api/queries/turn';
import { Button } from '../../components/Button';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { ErrorMessage } from '../../components/ErrorMessage';
import { Icon } from '../../components/Icon';
import { useShowToast } from '../../components/toasts';
import { useI18n } from '../../i18n';
import { parseTurnTiming, type TurnPace, type TurnTiming } from './turnTiming';
import { TurnLimitField, TurnPaceFields } from './TurnTimingFields';
import styles from './TurnSheet.module.css';

/**
 * The host's hand on a world in turns, behind the strip and on the World tab: the timer, a turn at
 * once, and another pace. All of it works at once, not through the World tab's save bar.
 */
export function HostTurnControls({ info, planning }: { info: TurnInfo; planning: number }) {
  const { t } = useI18n();
  const labels = t.turn.host;
  const showToast = useShowToast();
  const control = useControlTurn();
  const run = useRunTurn();
  const [asking, setAsking] = useState(false);
  return (
    <div className={styles.host}>
      {control.error !== null && <ErrorMessage>{errorMessage(t, control.error)}</ErrorMessage>}
      <div className={styles.hostButtons}>
        <Button
          type="button"
          variant="secondary"
          disabled={control.isPending}
          onClick={() => control.mutate({ stopped: !info.stopped })}
        >
          {info.stopped ? labels.startTimer : labels.stopTimer}
        </Button>
        <Button
          type="button"
          variant="secondary"
          gameAction
          onClick={() => {
            run.reset();
            setAsking(true);
          }}
        >
          {labels.run}
        </Button>
      </div>
      <details className={styles.pace}>
        <summary className={styles.paceSummary}>
          {labels.change} <Icon name="chevronDown" className={styles.chevron} />
        </summary>
        {/* a new key = the fields follow what is stored after a save */}
        <PaceForm
          key={`${info.pace} ${info.minutes} ${info.hours.join()} ${info.limit}`}
          info={info}
          pending={control.isPending}
          onSave={(change) =>
            control.mutate(change, {
              onSuccess: () =>
                showToast({ text: timesAnew(info, change) ? labels.saved : labels.savedLimit, tone: 'success' }),
            })
          }
        />
      </details>
      <ConfirmSheet
        open={asking}
        title={labels.runTitle}
        text={labels.runText(planning)}
        confirmLabel={labels.run}
        pending={run.isPending}
        error={run.error}
        onConfirm={() => run.mutate(undefined, { onSuccess: () => setAsking(false) })}
        onClose={() => setAsking(false)}
      />
    </div>
  );
}

/** The server starts the timer again for another pace, not for another number of turns. */
function timesAnew(info: TurnInfo, change: { pace: TurnPace; minutes: number; hours: number[] }): boolean {
  return info.pace !== change.pace || info.minutes !== change.minutes || info.hours.join() !== change.hours.join();
}

function PaceForm({
  info,
  pending,
  onSave,
}: {
  info: TurnInfo;
  pending: boolean;
  onSave: (change: { pace: TurnPace; minutes: number; hours: number[]; limit: number }) => void;
}) {
  const { t } = useI18n();
  const [timing, setTiming] = useState<TurnTiming>({
    turnPace: info.pace,
    turnMinutes: String(info.minutes),
    turnHours: info.hours.join(', '),
    turnLimit: String(info.limit ?? 0),
  });
  const change = (patch: Partial<TurnTiming>) => setTiming({ ...timing, ...patch });
  const parsed = parseTurnTiming(timing);
  return (
    <form
      className={styles.paceForm}
      onSubmit={(event) => {
        event.preventDefault();
        if (parsed !== null) {
          onSave({
            pace: parsed.turnPace,
            minutes: parsed.turnMinutes,
            hours: parsed.turnHours,
            limit: parsed.turnLimit,
          });
        }
      }}
    >
      <TurnPaceFields timing={timing} onChange={change} />
      <TurnLimitField timing={timing} onChange={change} />
      <Button type="submit" disabled={pending || parsed === null}>
        {t.turn.host.save}
      </Button>
    </form>
  );
}
