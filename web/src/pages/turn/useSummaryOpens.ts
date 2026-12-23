import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ApiError } from '../../api/errors';
import { useCurrentAccount } from '../../api/queries/auth';
import { useTurnSummary } from '../../api/queries/turn';
import { useWorld } from '../../api/queries/world';
import { useWorldStill } from '../../layout/worldEnd';
import { isPlayerBusy, watchTyping } from './busyHands';
import { loadSummarySeen, saveSummarySeen } from './summarySeen';
import { summaryFromSearch, withSummary } from './turnPaths';

/**
 * Opens the summary of the turn that has just run, once per turn and device, when everything of the
 * new turn has loaded. Not over a form the player is filling or another window: then `held` is the
 * turn, for a line in the strip that leads to it. After several turns the newest opens, and `missed` says
 * how many more there are.
 */
export function useSummaryOpens(): { held: number | null; missed: { turn: number; more: number } | null } {
  const world = useWorld().data;
  const me = useCurrentAccount();
  const still = useWorldStill();
  const [params, setParams] = useSearchParams();
  const startedAt = world?.phase === 'OPEN' && world.turn != null ? world.startedAt : null;
  const over = world?.turn == null || startedAt === null ? 0 : world.turn.number - 1;
  const [passed, setPassed] = useState<{ round: string; turn: number } | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const [missed, setMissed] = useState<{ turn: number; more: number } | null>(null);
  const seen =
    startedAt === null
      ? 0
      : Math.max(passed?.round === startedAt ? passed.turn : 0, loadSummarySeen(startedAt, me.playerId) ?? 0);
  const due = over > seen;
  const summary = useTurnSummary(due ? over : null);
  // a player who had no village then has none of this turn
  const none = summary.error instanceof ApiError && summary.error.code === 'TURN_SUMMARY_NOT_FOUND';
  const settled = due && !still && (summary.isSuccess || none);
  const there = summary.isSuccess;

  const typing = useRef<ReturnType<typeof watchTyping> | null>(null);
  useEffect(() => {
    const watch = watchTyping();
    typing.current = watch;
    return watch.stop;
  }, []);

  useEffect(() => {
    if (!settled || startedAt === null) {
      return;
    }
    // once the page of the new turn has drawn, so a form it holds is looked at as it is now
    const timer = window.setTimeout(() => {
      saveSummarySeen(startedAt, me.playerId, over);
      setPassed({ round: startedAt, turn: over });
      setMissed(seen > 0 && over - seen > 1 ? { turn: over, more: over - seen - 1 } : null);
      const busy = there && isPlayerBusy(typing.current?.fields ?? []);
      setHeld(busy ? over : null);
      if (there && !busy) {
        setParams((current) => new URLSearchParams(withSummary(current, over)), { replace: true });
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [settled, there, startedAt, me.playerId, over, seen, setParams]);

  const open = summaryFromSearch(params);
  if (held !== null && open !== undefined && open >= held) {
    setHeld(null); // read: the line does not come back when it is closed
  }
  return { held: held === over ? held : null, missed };
}
