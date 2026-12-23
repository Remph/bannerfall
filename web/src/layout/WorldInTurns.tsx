import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { cacheHoldsTurn, reloadForTurn } from '../api/queries/turnReload';
import { useWorld } from '../api/queries/world';
import { setTurnClock } from '../game/serverTime';
import { useTurnClock } from '../game/useServerTime';
import { useHoursShown } from '../game/useHoursShown';
import { I18nContext, useI18n } from '../i18n';
import { inTurns, loadTurnTexts, type TurnTexts } from '../i18n/inTurns';
import type { Language } from '../i18n/language';
import { turnClockOf } from './turnClockOf';
import { TurnsReadyContext } from './turnsReady';

const RETRY_MS = 3000;

/**
 * Gives a world in turns (02-game-rules §35) its clock, which stands still while everybody plans, and
 * its own texts (`i18n/inTurns.ts`). In every other world it changes nothing.
 */
export function WorldInTurns({ children }: { children: ReactNode }) {
  const i18n = useI18n();
  const world = useWorld().data;
  const active = world?.mode === 'TURNS';
  const wanted = turnClockOf(world);
  const [number, startMs, nowMs] = [wanted?.number, wanted?.startMs, wanted?.nowMs];
  // before the browser paints: a page never shows the new turn's numbers at the old turn's time
  useLayoutEffect(() => {
    setTurnClock(
      number === undefined || startMs === undefined || nowMs === undefined ? null : { number, startMs, nowMs },
    );
  }, [number, startMs, nowMs]);
  useEffect(() => () => setTurnClock(null), []);
  // the turn moved on without a TURN_DONE: this page slept, or was offline
  const queryClient = useQueryClient();
  useEffect(() => {
    if (number !== undefined) {
      cacheHoldsTurn(queryClient, number);
      void reloadForTurn(queryClient, number, true);
    }
  }, [queryClient, number]);

  const { language, t: base } = i18n;
  const texts = useTurnTexts(active, language);
  const t = useMemo(() => (active && texts !== null ? inTurns(base, texts) : base), [active, base, texts]);
  const clock = useTurnClock();
  const hours = useHoursShown();
  // A new object with every turn and every tap on a time: the format functions read both, and
  // everything that writes a time uses this context for its language.
  const value = useMemo(
    () => ({ language: i18n.language, setLanguage: i18n.setLanguage, t, clock, hours }),
    [i18n, t, clock, hours],
  );
  const complete = !active || (texts !== null && clock?.nowMs === wanted?.nowMs);
  // once is enough: with every turn there is a moment without the new clock, and in the setup a world
  // becomes one in turns, but a page that is open must not go away for it
  const [ready, setReady] = useState(false);
  if (complete && world !== undefined && !ready) {
    setReady(true);
  }
  return (
    <I18nContext value={active ? value : i18n}>
      <TurnsReadyContext value={ready || complete}>{children}</TurnsReadyContext>
    </I18nContext>
  );
}

function useTurnTexts(active: boolean, language: Language): TurnTexts | null {
  const [loaded, setLoaded] = useState<{ language: Language; texts: TurnTexts } | null>(null);
  const [failures, setFailures] = useState(0);
  useEffect(() => {
    if (!active) {
      return;
    }
    let current = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    loadTurnTexts(language).then(
      (texts) => {
        if (current) {
          setLoaded({ language, texts });
        }
      },
      () => {
        if (current) {
          retry = setTimeout(() => setFailures((count) => count + 1), RETRY_MS);
        }
      },
    );
    return () => {
      current = false;
      clearTimeout(retry);
    };
  }, [active, language, failures]);
  // while the other language loads, its plain texts are better than the old language's
  return loaded === null ? null : loaded.language === language ? loaded.texts : noTexts;
}

const noTexts: TurnTexts = {};
