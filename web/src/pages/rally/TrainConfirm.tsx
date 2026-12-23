import { useId, useState } from 'react';
import { errorMessage } from '../../api/errors';
import { useCurrentAccount } from '../../api/queries/auth';
import { useSendTrain, useTrainPreview, type Movement, type TrainRequest } from '../../api/queries/troops';
import { useWorld } from '../../api/queries/world';
import { Button } from '../../components/Button';
import { ArrivalTime, TravelTime } from '../../components/Countdown';
import { ErrorMessage } from '../../components/ErrorMessage';
import { SwitchRow } from '../../components/SwitchRow';
import { UnitSummary } from '../../components/UnitSummary';
import { WindowButtons } from '../../components/WindowButtons';
import { Note } from '../../components/Note';
import { formatDecimal, formatFactor } from '../../game/format';
import { buildingTypes, type BuildingType } from '../../game/gameData';
import { formatMorale } from '../../game/morale';
import { nightBonusAt } from '../../game/nightBonus';
import { useGameNow, useTurnClock } from '../../game/useServerTime';
import { useI18n } from '../../i18n';
import { useOffersReturnPush, useRememberedChoice } from '../../push/returnChoice';
import styles from './RallyPage.module.css';
import { TurnWarning } from './TurnWarning';
import { VillageRefText } from './VillageRefText';

interface TrainConfirmProps {
  villageId: number;
  /** The attacks with their units; the catapult targets are chosen here. */
  train: TrainRequest;
  /** The server accepted the train: its movements, in order. */
  onSent: (movements: Movement[]) => void;
  onBack: () => void;
}

/**
 * The confirmation sheet of an attack train (02-game-rules §6.1): the server's preview (target,
 * distance, the one travel time and arrival of the whole train), then the attacks in the order they
 * land, each with its units, its catapult target and the rules it breaks. Confirm sends all of them
 * and stays disabled while any attack breaks a rule.
 */
export function TrainConfirm({ villageId, train, onSent, onBack }: TrainConfirmProps) {
  const { t, language } = useI18n();
  const now = useGameNow();
  const turn = useTurnClock();
  const me = useCurrentAccount();
  const selectId = useId();
  const [catapultTargets, setCatapultTargets] = useState<BuildingType[]>(() => train.attacks.map(() => 'HEADQUARTERS'));
  const preview = useTrainPreview(villageId, train);
  const send = useSendTrain(villageId);
  // one notification when every attack of the train is home
  const offersReturnPush = useOffersReturnPush();
  const [notifyReturn, setNotifyReturn] = useRememberedChoice('attack');
  const world = useWorld();

  if (preview.isPending) {
    return <p className={styles.muted}>{t.rally.checking}</p>;
  }
  if (preview.isError) {
    // only a missing target village is an error (404 TARGET_NOT_FOUND); broken rules come per attack
    return (
      <div className={styles.confirm}>
        <ErrorMessage>{errorMessage(t, preview.error)}</ErrorMessage>
        <WindowButtons onBack={onBack}></WindowButtons>
      </div>
    );
  }

  const { targetVillage, distance, travelSeconds, attacks } = preview.data;
  const broken = attacks.some((attack) => attack.errors.length > 0);
  const nobles = train.attacks.some((attack) => (attack.units.NOBLE ?? 0) > 0);
  // as for a single attack (02 §6): barbarian villages only end the protection with nobles
  const endsProtection = Date.parse(me.protectedUntil) > now && (targetVillage.playerName !== null || nobles);
  // as for a single attack: a world in turns may add a day (02-game-rules §35.5)
  const arriveMs =
    turn !== null && preview.data.arriveAt !== null
      ? Date.parse(preview.data.arriveAt)
      : travelSeconds === null
        ? null
        : now + travelSeconds * 1000;
  // the night bonus at the train's one arrival if it were sent now
  const night =
    arriveMs !== null ? nightBonusAt(world.data?.nightBonus, arriveMs, targetVillage.playerId !== null) : null;

  function confirm() {
    send.mutate(
      {
        target: train.target,
        attacks: train.attacks.map((attack, index) => ({
          units: attack.units,
          catapultTarget: (attack.units.CATAPULT ?? 0) > 0 ? (catapultTargets[index] ?? 'HEADQUARTERS') : null,
        })),
        notifyReturn: offersReturnPush && notifyReturn,
      },
      { onSuccess: onSent },
    );
  }

  return (
    <div className={styles.confirm}>
      <p className={styles.confirmTarget}>
        <VillageRefText village={targetVillage} currentVillageId={villageId} link={false} />
        {targetVillage.playerName !== null && <span className={styles.player}> · {targetVillage.playerName}</span>}
      </p>
      <dl className={styles.facts}>
        <div>
          <dt>{t.map.distance}</dt>
          <dd>{t.map.fields(formatDecimal(distance, language))}</dd>
        </div>
        {travelSeconds !== null && (
          <>
            <div>
              <dt>{t.rally.travelTime}</dt>
              <dd>
                <TravelTime seconds={travelSeconds} />
              </dd>
            </div>
            <div>
              <dt>{t.rally.arrival}</dt>
              <dd>
                <ArrivalTime ms={arriveMs ?? now} />
              </dd>
            </div>
          </>
        )}
      </dl>
      <Note sign="clock">{t.rally.trainPace}</Note>
      <ol className={styles.trainConfirmList}>
        {train.attacks.map((attack, index) => {
          const errors = attacks[index]?.errors ?? [];
          const withCatapults = (attack.units.CATAPULT ?? 0) > 0;
          return (
            // the attacks are a fixed list while the sheet is open: the index is their identity
            <li key={index} className={styles.trainConfirmAttack}>
              <span className={styles.trainNumber}>{t.rally.trainAttack(index + 1)}</span>
              <UnitSummary units={attack.units} />
              {withCatapults && (
                <div className={styles.select}>
                  <label htmlFor={`${selectId}-${index}`}>{t.rally.catapultTarget}</label>
                  <select
                    id={`${selectId}-${index}`}
                    value={catapultTargets[index] ?? 'HEADQUARTERS'}
                    onChange={(event) => {
                      const chosen = buildingTypes.find((type) => type === event.target.value) ?? 'HEADQUARTERS';
                      setCatapultTargets((previous) => previous.map((old, i) => (i === index ? chosen : old)));
                    }}
                  >
                    {buildingTypes.map((type) => (
                      <option key={type} value={type}>
                        {t.buildings[type]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {errors.map((code) => (
                <ErrorMessage key={code}>{t.errors[code]}</ErrorMessage>
              ))}
            </li>
          );
        })}
      </ol>
      {arriveMs !== null && (
        <TurnWarning
          arriveMs={arriveMs}
          dayAdded={preview.data.dayAdded}
          barbarians={targetVillage.playerId === null}
        />
      )}
      {endsProtection && <Note sign="shield">{t.rally.endsProtection}</Note>}
      {night !== null && <Note sign="moon">{t.rally.nightBonus(formatFactor(night, language))}</Note>}
      {/* morale with today's points, only below full strength (the battle reads them at the arrival) */}
      {preview.data.morale != null && (
        <Note sign="troops">{t.rally.morale(formatMorale(preview.data.morale, language))}</Note>
      )}
      {offersReturnPush && <SwitchRow label={t.rally.notifyReturn} checked={notifyReturn} onChange={setNotifyReturn} />}
      {send.isError && !broken && <ErrorMessage>{errorMessage(t, send.error)}</ErrorMessage>}
      <WindowButtons onBack={onBack}>
        <Button
          type="button"
          variant="attack"
          disabled={broken || send.isPending || preview.isFetching}
          onClick={confirm}
        >
          {send.isPending ? t.rally.sending : t.rally.confirmTrain(train.attacks.length)}
        </Button>
      </WindowButtons>
    </div>
  );
}
