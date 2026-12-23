import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef } from 'react';
import { useCurrentAccount } from '../api/queries/auth';
import { reloadEverything, reloadForTurn } from '../api/queries/turnReload';
import { useShowToast } from '../components/toasts';
import { isConversationPath } from '../game/messages';
import { serverNow } from '../game/serverTime';
import { doesTurnRun, setTurnRuns } from '../game/turnRuns';
import { useI18n } from '../i18n';
import {
  comesInBatches,
  notificationToast,
  parseNotification,
  REPORT_BATCH_MS,
  staleQueries,
  type GameNotification,
} from './notifications';

/** A turn takes a few seconds. After this long its end has got lost on the way. */
const TURN_LOST_MS = 15_000;

/**
 * What happens with a frame of `/user/queue/events` (05-frontend §7): the queries it makes outdated
 * are invalidated (those on screen load again right away, after a battle once for all reports of two
 * seconds), and some show a toast. Unknown types are
 * ignored.
 */
export function useGameNotifications(): (body: unknown) => void {
  const queryClient = useQueryClient();
  const showToast = useShowToast();
  const { t, language } = useI18n();
  const me = useCurrentAccount();
  // the first report of a batch starts the wait, the others join it
  const batch = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(batch.current), []);
  const lost = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(lost.current), []);
  return useCallback(
    (body: unknown) => {
      const notification = parseNotification(body);
      if (notification === undefined) {
        return;
      }
      const reload = (stale: GameNotification) => {
        for (const queryKey of staleQueries(stale)) {
          void queryClient.invalidateQueries({ queryKey });
        }
      };
      if (notification.type === 'TURN_RUNS') {
        setTurnRuns(true);
        clearTimeout(lost.current);
        lost.current = setTimeout(() => {
          // GET /api/world may have told the new turn meanwhile, and everything is loaded then
          if (doesTurnRun()) {
            void reloadEverything(queryClient);
          }
        }, TURN_LOST_MS);
      } else if (notification.type === 'TURN_DONE') {
        clearTimeout(lost.current);
        void reloadForTurn(queryClient, notification.turn + 1);
      } else if (notification.type === 'WORLD_ENDED' && doesTurnRun()) {
        // the turn that ended the world is over with it: no TURN_DONE follows
        clearTimeout(lost.current);
        void reloadEverything(queryClient);
      } else if (!comesInBatches(notification)) {
        reload(notification);
      } else if (batch.current === undefined) {
        // every attack report makes the same queries outdated, so the first one speaks for all
        batch.current = setTimeout(() => {
          batch.current = undefined;
          reload(notification);
        }, REPORT_BATCH_MS);
      }
      const toast = notificationToast(notification, t, me, serverNow(), language);
      // the conversation is open: the message is on screen already
      const onScreen =
        notification.type === 'MESSAGE_RECEIVED' &&
        isConversationPath(window.location.pathname, notification.fromPlayerId);
      if (toast !== undefined && !onScreen) {
        showToast(toast);
      }
    },
    [queryClient, showToast, t, language, me],
  );
}
