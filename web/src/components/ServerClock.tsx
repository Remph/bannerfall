import { useWorld } from '../api/queries/world';
import { formatClock } from '../game/format';
import { useServerNow } from '../game/useServerTime';
import { useI18n } from '../i18n';

/**
 * The line at the foot of the page: "Server time: 21:14:07", and in a world in turns the turn, because no
 * time of the game is one on the wall there.
 */
export function ServerTime({ colon = false }: { colon?: boolean }) {
  const { t } = useI18n();
  const turn = useWorld().data?.turn;
  if (turn != null) {
    return t.turn.numberOf(turn.number, turn.limit);
  }
  return (
    <>
      {t.settings.serverTime}
      {colon && ':'} <ServerClock />
    </>
  );
}

/** The server's current time, e.g. 21:14:07 – handy for timing attacks later. */
export function ServerClock() {
  const { language } = useI18n();
  const now = useServerNow();
  return <time dateTime={new Date(now).toISOString()}>{formatClock(now, language)}</time>;
}
