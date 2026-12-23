import { turnAt } from '../../game/serverTime';
import { useTurnClock } from '../../game/useServerTime';
import { useT } from '../../i18n';
import { Note } from '../../components/Note';

/**
 * What an attack means in a world in turns (02-game-rules §35.3, §35.5): nobody sees it before the turn
 * has run, a player or a lord always has one turn to answer, barbarian villages have none. Nothing
 * in other worlds.
 */
export function TurnWarning({
  arriveMs,
  dayAdded,
  barbarians,
}: {
  arriveMs: number;
  dayAdded: boolean;
  barbarians: boolean;
}) {
  const t = useT();
  const turn = useTurnClock();
  if (turn === null) {
    return null;
  }
  const ahead = turnAt(arriveMs, turn) - turn.number;
  if (barbarians) {
    return <Note sign="info">{t.turn.warning.barbarians}</Note>;
  }
  return (
    <Note sign="bell">
      {(ahead <= 1 ? t.turn.warning.nextTurn : t.turn.warning.later(ahead)) +
        (dayAdded ? ` ${t.turn.warning.dayAdded}` : '')}
    </Note>
  );
}
