import { useState } from 'react';
import { errorMessage } from '../../api/errors';
import { useCancelRecruit, type RecruitBuilding, type RecruitOrder } from '../../api/queries/recruitment';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ErrorMessage } from '../../components/ErrorMessage';
import { IconButton } from '../../components/IconButton';
import { RecruitOrderLine, RecruitOrderList } from '../../components/RecruitOrderLine';
import { Sheet } from '../../components/Sheet';
import { useFinishedOrders } from '../../components/useFinishedOrders';
import { WindowButtons } from '../../components/WindowButtons';
import { formatNumber } from '../../game/format';
import { unitsDone } from '../../game/recruitment';
import { useGameNow } from '../../game/useServerTime';
import { useI18n } from '../../i18n';
import styles from './RecruitPage.module.css';

interface RecruitQueueCardProps {
  villageId: number;
  info: RecruitBuilding;
  /** Orders per building (world setting); undefined while it is loading. */
  queueSize: number | undefined;
}

/**
 * The queue of one recruiting building. Orders run one after the other and can't be moved; each can
 * be cancelled after a confirmation (the units already done stay).
 */
export function RecruitQueueCard({ villageId, info, queueSize }: RecruitQueueCardProps) {
  const { t, language } = useI18n();
  const now = useGameNow();
  const cancel = useCancelRecruit(villageId);
  const [confirming, setConfirming] = useState<RecruitOrder | null>(null);
  // The error itself, not its text: the message is translated while rendering (language switch).
  const [error, setError] = useState<Error | null>(null);
  const queue = info.queue;
  const shown = useFinishedOrders(`${villageId}-${info.building}`, queue);

  function cancelOrder(order: RecruitOrder) {
    setError(null);
    cancel.mutate(order.id, {
      onSuccess: () => setConfirming(null),
      onError: (failure) => {
        setConfirming(null);
        setError(failure);
      },
    });
  }

  const name = (order: RecruitOrder, count: number) =>
    t.recruitQueue.order(formatNumber(count, language), t.units[order.unit]);
  // the units still in training: what a cancel takes back
  const remaining = (order: RecruitOrder) => order.count - unitsDone(order, now);
  const title = queueSize === undefined ? t.recruitQueue.title : t.recruitQueue.titleCount(queue.length, queueSize);
  return (
    <Card title={title}>
      {shown.length === 0 ? (
        <p className={styles.empty}>{t.recruitQueue.empty}</p>
      ) : (
        <RecruitOrderList>
          {shown.map(({ order, finished, held, entering }) => (
            <RecruitOrderLine
              key={order.id}
              order={order}
              finished={finished}
              // behind another order it can't run: that one is done and only waits for the server's word
              held={held || queue.indexOf(order) > 0}
              entering={entering}
            >
              <IconButton
                icon="close"
                variant="danger"
                label={t.recruitQueue.cancel(name(order, order.count))}
                // an order whose last unit is done is gone on the server
                disabled={cancel.isPending || Date.parse(order.endAt) <= now}
                onClick={() => setConfirming(order)}
              />
            </RecruitOrderLine>
          ))}
        </RecruitOrderList>
      )}
      {error !== null && (
        <div className={styles.cardError}>
          <ErrorMessage>{errorMessage(t, error)}</ErrorMessage>
        </div>
      )}
      {/* Closes by itself when the order's last unit is done meanwhile: there is nothing left to cancel
          (the server would answer RECRUIT_ORDER_NOT_FOUND). Closing calls onClose, which clears `confirming`. */}
      <Sheet
        open={confirming !== null && Date.parse(confirming.endAt) > now}
        onClose={() => setConfirming(null)}
        title={t.buildQueue.cancelTitle}
      >
        {confirming !== null && (
          <div className={styles.confirm}>
            <p>
              <strong>{t.recruitQueue.cancelText(name(confirming, remaining(confirming)))}</strong>{' '}
              {t.recruitQueue.cancelRefund}
            </p>
            <WindowButtons onBack={() => setConfirming(null)}>
              <Button
                type="button"
                variant="danger"
                disabled={cancel.isPending}
                onClick={() => cancelOrder(confirming)}
              >
                {t.buildQueue.confirmCancel}
              </Button>
            </WindowButtons>
          </div>
        )}
      </Sheet>
    </Card>
  );
}
