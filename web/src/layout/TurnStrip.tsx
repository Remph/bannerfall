import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { errorMessage } from '../api/errors';
import { useCurrentAccount } from '../api/queries/auth';
import { useSetAway, useSetReady, useTurn, type Turn, type TurnInfo } from '../api/queries/turn';
import { useWorld } from '../api/queries/world';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { useShowToast } from '../components/toasts';
import { formatCountdown, formatTime } from '../game/format';
import { useServerNow } from '../game/useServerTime';
import { useI18n } from '../i18n';
import type { Dictionary } from '../i18n/en';
import { TurnSheet } from '../pages/turn/TurnSheet';
import { TurnSummarySheet } from '../pages/turn/TurnSummarySheet';
import { withSummary } from '../pages/turn/turnPaths';
import { areNamed, timerState, waitingFor, type TimerState, type WaitingFor } from '../pages/turn/turnStates';
import { useSummaryOpens } from '../pages/turn/useSummaryOpens';
import styles from './TurnStrip.module.css';
import { useWorldStill } from './worldEnd';

/**
 * Whose turn it is, above every page of a world in turns (02-game-rules §35): the turn, who is still
 * planning, the time left, and Ready. A tap on it opens the players and the host's controls. While the
 * turn runs it says so. Beside it lives the summary of a turn, which opens by itself after each one.
 */
export function TurnStrip() {
  const world = useWorld().data;
  const info = world?.turn ?? null;
  const open = world?.phase === 'OPEN' && info !== null;
  const turn = useTurn(open).data;
  const { held, missed } = useSummaryOpens();
  if (info === null) {
    return null;
  }
  return (
    <>
      {open && <Strip info={info} turn={turn} held={held} />}
      <TurnSummarySheet missed={missed} />
    </>
  );
}

function Strip({ info, turn, held }: { info: TurnInfo; turn: Turn | undefined; held: number | null }) {
  const { t, language } = useI18n();
  const labels = t.turn.strip;
  const me = useCurrentAccount();
  const now = useServerNow();
  const runs = useWorldStill();
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  // a link in the sheet leads to another page, which puts the sheet away
  const [openOn, setOpenOn] = useState<string | null>(null);

  // while a turn runs it stays that turn: the next one's number arrives a moment before its orders do
  const [number, setNumber] = useState(info.number);
  if (!runs && number !== info.number) {
    setNumber(info.number);
  }

  const timer = timerState(info, now);
  const waiting = turn === undefined ? null : waitingFor(turn, me.playerId);
  const last = info.limit === info.number;
  // said on the strip, which every page has; a toast only for a player who has scrolled it away, because
  // it would lie over the very button it asks for
  const strip = useRef<HTMLElement>(null);
  const showToast = useShowToast();
  const onlyYou = waiting?.kind === 'onlyYou' && !runs;
  const toldAlready = useRef(onlyYou);
  useEffect(() => {
    if (onlyYou && !toldAlready.current && strip.current !== null && isScrolledAway(strip.current)) {
      showToast({ text: t.realtime.turnWaiting, tone: 'info' });
    }
    toldAlready.current = onlyYou;
  }, [onlyYou, showToast, t]);
  const clock = timer.kind === 'at' ? formatTime(timer.atMs, language, info.zone) : null;
  const almostUp = timer.kind === 'left' && timer.almostUp && turn?.me === 'PLANNING';
  const say = (phone: boolean): string => {
    if (runs) {
      return t.turn.runsNow;
    }
    return [
      // a phone has no room for it, and "11 of 11" says the same
      last && !phone ? labels.last : '',
      almostUp ? labels.almostUp : waiting === null ? '' : waitingText(t, waiting, phone),
    ]
      .filter((part) => part !== '')
      .join(' · ');
  };
  const title = t.turn.numberOf(runs ? number : info.number, info.limit);
  const time = timeText(timer, info);
  const label = [
    title,
    say(false),
    timer.kind === 'stopped' && !runs ? labels.stopped : '',
    clock !== null && !runs ? (last ? labels.runsAt : labels.nextAt)(clock) : '',
    time !== null && !runs ? `${labels.left}: ${time}` : '',
    labels.open,
  ]
    .filter((part) => part !== '')
    .join(', ');
  return (
    <aside ref={strip} className={styles.wrap} aria-label={labels.label}>
      <div className={styles.strip} data-runs={runs || undefined}>
        <button
          type="button"
          className={styles.open}
          aria-label={label}
          aria-haspopup="dialog"
          onClick={() => setOpenOn(pathname)}
        >
          <span className={styles.text} aria-hidden="true">
            <strong className={styles.title}>{title}</strong>
            <span className={styles.phone}>{say(true)}</span>
            <span className={styles.wide}>{say(false)}</span>
          </span>
          {runs ? (
            <Icon name="clock" className={styles.running} />
          ) : timer.kind === 'stopped' ? (
            <span className={styles.stopped} aria-hidden="true">
              {labels.stopped}
            </span>
          ) : clock !== null ? (
            <span className={styles.at} aria-hidden="true">
              {labels.at} <strong>{clock}</strong>
            </span>
          ) : (
            time !== null && (
              <span className={styles.time} data-almost-up={(timer.kind === 'left' && timer.almostUp) || undefined}>
                {time}
              </span>
            )
          )}
        </button>
        <ReadyButton turn={turn} runs={runs} />
      </div>
      {/* said once, not with every second */}
      <span className="sr-only" role="status">
        {runs ? t.turn.runsNow : almostUp ? labels.almostUp : waiting?.kind === 'onlyYou' ? labels.onlyYou : ''}
      </span>
      {held !== null && !runs && (
        <Link replace className={styles.held} to={{ search: withSummary(params, held) }}>
          {labels.summary(held)} <Icon name="chevronRight" />
        </Link>
      )}
      <TurnSheet open={openOn === pathname} onClose={() => setOpenOn(null)} info={info} turn={turn} />
    </aside>
  );
}

/**
 * Ready, and pressed again not ready after all; "I'm back" for a player nobody waits for. A main button
 * on every page until it is pressed, also beside the page's own: it ends the turn, and one that changed
 * its look from page to page read as a fault.
 */
function ReadyButton({ turn, runs }: { turn: Turn | undefined; runs: boolean }) {
  const { t } = useI18n();
  const labels = t.turn.strip;
  const showToast = useShowToast();
  const setReady = useSetReady();
  const setAway = useSetAway();
  const onError = (error: Error) => showToast({ text: errorMessage(t, error), tone: 'danger' });
  if (turn === undefined || turn.me === null) {
    return null;
  }
  if (turn.me === 'AWAY') {
    return (
      <Button
        type="button"
        variant="secondary"
        gameAction
        className={styles.ready}
        onClick={() => setAway.mutate(false, { onError })}
      >
        {labels.back}
      </Button>
    );
  }
  const ready = turn.me === 'READY';
  return (
    <Button
      type="button"
      variant={ready || runs ? 'secondary' : 'primary'}
      gameAction
      className={styles.ready}
      aria-pressed={ready}
      title={ready ? labels.takeBack : undefined}
      onClick={() => {
        if (!setReady.isPending) {
          setReady.mutate(!ready, { onError });
        }
      }}
    >
      {ready && <Icon name="check" className={styles.check} />}
      {labels.ready}
    </Button>
  );
}

/** Under the header, which stays at the top of the screen. */
function isScrolledAway(strip: HTMLElement): boolean {
  const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
  return strip.getBoundingClientRect().bottom <= Math.max(0, header);
}

function timeText(timer: TimerState, info: TurnInfo): string | null {
  switch (timer.kind) {
    case 'left':
      return formatCountdown(timer.seconds);
    case 'waits':
      // it stands until somebody is here; by the day there is always a next time
      return info.pace === 'TABLE' ? formatCountdown(info.timeLeftSeconds ?? info.minutes * 60) : null;
    case 'at':
    case 'stopped':
      return null;
  }
}

function waitingText(t: Dictionary, waiting: WaitingFor, phone: boolean): string {
  const labels = t.turn.strip;
  switch (waiting.kind) {
    case 'watching':
      return labels.watching;
    case 'away':
      return phone ? labels.awayShort : labels.away;
    case 'alone':
      return labels.alone;
    case 'onlyYou':
      return labels.onlyYou;
    case 'nobody':
      return labels.everybodyReady;
    case 'planning':
      return areNamed(waiting.names, phone)
        ? labels.planning(waiting.names)
        : labels.planningCount(waiting.names.length);
  }
}
