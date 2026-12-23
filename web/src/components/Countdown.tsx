import {
  formatCountdown,
  formatDuration,
  formatGameDateTimeExact,
  formatTravel,
  formatWhenExact,
} from '../game/format';
import { secondsUntil } from '../game/serverTime';
import { useGameNow, useTurnClock } from '../game/useServerTime';
import { showHours, untilInTurns } from '../game/turnTime';
import { useHoursShown } from '../game/useHoursShown';
import { useI18n } from '../i18n';
import { useWorldEnded } from '../layout/worldEnd';
import styles from './Countdown.module.css';

/**
 * Time left until `until` (an ISO time from the API) as h:mm:ss, below an hour as m:ss (`long` keeps
 * the hour, after a number of days), ticking with the server clock (05-frontend §5). Stops at zero; reloading the data afterwards is done elsewhere
 * (useRefreshWhenBuildsEnd), so a countdown that isn't on screen still leads to a refresh.
 *
 * In a world in turns it says the turn, "next turn", and is a button: a tap shows the hours of the
 * game's clock everywhere on the screen, a second one the turns again.
 */
export function Countdown({ until, className, long = false }: { until: string; className?: string; long?: boolean }) {
  const now = useGameNow();
  const { t } = useI18n();
  const ended = useWorldEnded();
  const turn = useTurnClock();
  if (ended) {
    // an ended world is frozen: nothing finishes any more
    return <span className={className}>{t.worldEnd.paused}</span>;
  }
  if (turn !== null) {
    return <TurnTime untilMs={Date.parse(until)} className={className} />;
  }
  const seconds = secondsUntil(Date.parse(until), now);
  return (
    <time dateTime={`PT${seconds}S`} className={className}>
      {long ? formatDuration(seconds) : formatCountdown(seconds)}
    </time>
  );
}

function TurnTime({ untilMs, className }: { untilMs: number; className?: string }) {
  const { language } = useI18n();
  const turn = useTurnClock();
  const hours = useHoursShown();
  return turn === null ? null : (
    <HoursButton hours={hours} className={className}>
      {untilInTurns(untilMs, turn, language, hours)}
    </HoursButton>
  );
}

/**
 * When something comes, beside its own label ("Arrival"): in a world in turns "next turn", with the
 * same tap as the countdown; everywhere else the time as it was written.
 */
export function ArrivalTime({ ms }: { ms: number }) {
  const { language } = useI18n();
  const now = useGameNow();
  const hours = useHoursShown();
  const text = formatWhenExact(ms, now, language);
  return useTurnClock() === null ? text : <HoursButton hours={hours}>{text}</HoursButton>;
}

/** When something happened in the game, to the second; tappable like the others in a world in turns. */
export function PastTime({ ms }: { ms: number }) {
  const { language } = useI18n();
  const hours = useHoursShown();
  const text = formatGameDateTimeExact(ms, language);
  return useTurnClock() === null ? text : <HoursButton hours={hours}>{text}</HoursButton>;
}

/** A few words with a time in them ("Full next turn"), tappable in the same way. */
export function WordsWithTime({ children }: { children: string }) {
  const hours = useHoursShown();
  return useTurnClock() === null ? children : <HoursButton hours={hours}>{children}</HoursButton>;
}

/** How long a way takes, tappable in the same way. */
export function TravelTime({ seconds }: { seconds: number }) {
  const { language } = useI18n();
  const hours = useHoursShown();
  const text = formatTravel(seconds, language);
  return useTurnClock() === null ? text : <HoursButton hours={hours}>{text}</HoursButton>;
}

function HoursButton({ hours, className, children }: { hours: boolean; className?: string; children: string }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className={className === undefined ? styles.turn : `${styles.turn} ${className}`}
      aria-pressed={hours}
      title={hours ? t.turn.hideHours : t.turn.showHours}
      onClick={() => showHours(!hours)}
    >
      {children}
    </button>
  );
}

/**
 * On a cancel button: how long the command can still be taken back. In a world in turns that is as
 * long as the turn is planned, so there is nothing to count.
 */
export function CancelTimeLeft({ until }: { until: string }) {
  return useTurnClock() === null ? (
    <>
      {' '}
      <Countdown until={until} />
    </>
  ) : null;
}
