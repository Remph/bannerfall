import { SegmentedControl } from '../../components/SegmentedControl';
import { TextField } from '../../components/TextField';
import { useI18n } from '../../i18n';
import { parseTurnHours } from './turnHours';
import { parseTurnLimit, parseTurnMinutes, turnPaces, withPace, type TurnTiming } from './turnTiming';
import styles from './TurnSheet.module.css';

interface TimingProps {
  timing: TurnTiming;
  onChange: (patch: Partial<TurnTiming>) => void;
}

/** When a turn runs by itself: at a table after some minutes, or by the day at fixed hours. */
export function TurnPaceFields({ timing, onChange }: TimingProps) {
  const { t } = useI18n();
  const labels = t.turn.host;
  return (
    <div className={styles.timingFields}>
      <SegmentedControl
        track
        label={labels.pace}
        options={turnPaces.map((value) => ({ value, label: labels.paces[value] }))}
        value={timing.turnPace}
        onChange={(turnPace) => onChange(withPace(timing, turnPace))}
      />
      <p className={styles.hint}>{labels.paceHints[timing.turnPace]}</p>
      {timing.turnPace === 'TABLE' ? (
        <TextField
          label={labels.minutes}
          type="number"
          inputMode="numeric"
          min="1"
          max="60"
          value={timing.turnMinutes}
          error={parseTurnMinutes(timing.turnMinutes) === null ? labels.minutesError : undefined}
          onChange={(event) => onChange({ turnMinutes: event.target.value })}
        />
      ) : (
        <TextField
          label={labels.hours}
          value={timing.turnHours}
          hint={labels.hoursHint}
          error={parseTurnHours(timing.turnHours) === null ? labels.hoursHint : undefined}
          onChange={(event) => onChange({ turnHours: event.target.value })}
        />
      )}
    </div>
  );
}

/** After how many turns the world ends: a world in turns has no end date. */
export function TurnLimitField({ timing, onChange }: TimingProps) {
  const { t } = useI18n();
  const labels = t.turn.host;
  return (
    <TextField
      label={labels.limit}
      type="number"
      inputMode="numeric"
      min="0"
      max="500"
      value={timing.turnLimit}
      hint={labels.limitHint}
      error={parseTurnLimit(timing.turnLimit) === null ? labels.limitError : undefined}
      onChange={(event) => onChange({ turnLimit: event.target.value })}
    />
  );
}
