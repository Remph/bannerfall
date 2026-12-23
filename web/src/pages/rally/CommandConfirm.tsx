import { useId, useState } from 'react';
import { errorMessage } from '../../api/errors';
import { useCurrentAccount } from '../../api/queries/auth';
import { useCommandPreview, useSendCommand, type CommandRequest, type Movement } from '../../api/queries/troops';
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

interface CommandConfirmProps {
  villageId: number;
  command: CommandRequest;
  /** The server accepted the command. */
  onSent: (movement: Movement) => void;
  onBack: () => void;
}

/**
 * The content of the confirmation sheet: the server's preview of the command (target village,
 * distance, travel time, arrival) and every rule it breaks. Confirm stays disabled while there are
 * any. An attack with catapults also chooses their target here (02-game-rules §6, default Town Hall).
 */
export function CommandConfirm({ villageId, command, onSent, onBack }: CommandConfirmProps) {
  const { t, language } = useI18n();
  const now = useGameNow();
  const turn = useTurnClock();
  const me = useCurrentAccount();
  const selectId = useId();
  const [catapultTarget, setCatapultTarget] = useState<BuildingType>('HEADQUARTERS');
  const preview = useCommandPreview(villageId, command);
  const world = useWorld();
  const send = useSendCommand(villageId);
  // "Notify me when they're back", as the player left it last time on this device
  const offersReturnPush = useOffersReturnPush();
  const [notifyReturn, setNotifyReturn] = useRememberedChoice('attack');
  const attack = command.kind === 'ATTACK';
  const withCatapults = attack && (command.units.CATAPULT ?? 0) > 0;

  if (preview.isPending) {
    return <p className={styles.muted}>{t.rally.checking}</p>;
  }
  if (preview.isError) {
    // only a missing target village is an error (404 TARGET_NOT_FOUND); broken rules come in `errors`
    return (
      <div className={styles.confirm}>
        <ErrorMessage>{errorMessage(t, preview.error)}</ErrorMessage>
        <WindowButtons onBack={onBack}></WindowButtons>
      </div>
    );
  }

  const { targetVillage, distance, travelSeconds, errors } = preview.data;
  // Barbarian villages (no player name) can be attacked without losing the protection, except with
  // nobles (02 §6).
  const endsProtection =
    Date.parse(me.protectedUntil) > now && (targetVillage.playerName !== null || (command.units.NOBLE ?? 0) > 0);
  // If it were sent now, it ticks with the clock while the sheet is open. In a world in turns nothing
  // ticks, and the server may have added a day (02-game-rules §35.5).
  const arriveMs =
    turn !== null && preview.data.arriveAt !== null
      ? Date.parse(preview.data.arriveAt)
      : travelSeconds === null
        ? null
        : now + travelSeconds * 1000;
  // the night bonus at the arrival if it were sent now; barbarian villages never have it
  const night =
    attack && arriveMs !== null
      ? nightBonusAt(world.data?.nightBonus, arriveMs, targetVillage.playerId !== null)
      : null;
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
      <UnitSummary units={command.units} />
      {command.kind === 'SUPPORT' && (command.units.PALADIN ?? 0) > 0 && (
        <Note sign="PALADIN">{t.rally.paladinLeads}</Note>
      )}
      {withCatapults && (
        <div className={styles.select}>
          <label htmlFor={selectId}>{t.rally.catapultTarget}</label>
          <select
            id={selectId}
            value={catapultTarget}
            // find() turns the plain string back into a BuildingType (no unchecked cast)
            onChange={(event) =>
              setCatapultTarget(buildingTypes.find((type) => type === event.target.value) ?? 'HEADQUARTERS')
            }
          >
            {buildingTypes.map((type) => (
              <option key={type} value={type}>
                {t.buildings[type]}
              </option>
            ))}
          </select>
        </div>
      )}
      {attack && arriveMs !== null && (
        <TurnWarning
          arriveMs={arriveMs}
          dayAdded={preview.data.dayAdded}
          barbarians={targetVillage.playerId === null}
        />
      )}
      {attack && endsProtection && <Note sign="shield">{t.rally.endsProtection}</Note>}
      {night !== null && <Note sign="moon">{t.rally.nightBonus(formatFactor(night, language))}</Note>}
      {/* morale with today's points, only below full strength (the battle reads them at the arrival) */}
      {preview.data.morale != null && (
        <Note sign="troops">{t.rally.morale(formatMorale(preview.data.morale, language))}</Note>
      )}
      {errors.map((code) => (
        <ErrorMessage key={code}>{t.errors[code]}</ErrorMessage>
      ))}
      {attack && offersReturnPush && (
        <SwitchRow label={t.rally.notifyReturn} checked={notifyReturn} onChange={setNotifyReturn} />
      )}
      {/* a failed send reloads the preview; its errors say why, so the send error only shows without them */}
      {send.isError && errors.length === 0 && <ErrorMessage>{errorMessage(t, send.error)}</ErrorMessage>}
      <WindowButtons onBack={onBack}>
        <Button
          type="button"
          variant={attack ? 'attack' : 'primary'}
          disabled={errors.length > 0 || send.isPending || preview.isFetching}
          onClick={() =>
            send.mutate(
              {
                ...command,
                catapultTarget: withCatapults ? catapultTarget : null,
                notifyReturn: attack && offersReturnPush && notifyReturn,
              },
              { onSuccess: onSent },
            )
          }
        >
          {send.isPending ? t.rally.sending : t.rally.confirm[command.kind]}
        </Button>
      </WindowButtons>
    </div>
  );
}
