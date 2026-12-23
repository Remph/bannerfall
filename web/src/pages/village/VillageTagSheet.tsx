import { useId, useState, type SubmitEvent } from 'react';
import { errorMessage } from '../../api/errors';
import { useCurrentAccount } from '../../api/queries/auth';
import { useSaveVillageTag, type Village } from '../../api/queries/villages';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { TextField } from '../../components/TextField';
import { WindowButtons } from '../../components/WindowButtons';
import {
  cleanVillageTag,
  suggestedTagColor,
  VILLAGE_TAG_MAX_LENGTH,
  villageTagColors,
  type VillageTagColor,
  type VillageTagLook,
} from '../../game/villageTags';
import { useT } from '../../i18n';
import styles from './VillageTagSheet.module.css';

/**
 * Setting, changing or removing the player's own tag on the village (02-game-rules §26) in a
 * sheet. The field keeps capitals and digits only; saving an empty field removes the tag too. Mount
 * it with a fresh `key` per opening: the draft starts from the saved tag.
 */
export function VillageTagSheet({
  open,
  village,
  tag,
  onClose,
}: {
  open: boolean;
  village: Village;
  tag: VillageTagLook | null;
  onClose: () => void;
}) {
  const t = useT();
  const save = useSaveVillageTag(village.id);
  const villages = useCurrentAccount().villages;
  const saved = tag?.tag ?? '';
  const [draft, setDraft] = useState(saved);

  // until the player picks one, the colour follows the word: another village may carry it already
  const [picked, setPicked] = useState<VillageTagColor | null>(null);
  const color = picked ?? suggestedTagColor(villages, village.id, draft);
  const colorHintId = useId();

  function store(value: string) {
    save.mutate({ tag: value, color: value === '' ? null : color }, { onSuccess: onClose });
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    store(draft);
  }

  return (
    <Sheet open={open} onClose={onClose} title={t.village.tagTitle(village.name)}>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {save.isError && <ErrorMessage>{errorMessage(t, save.error)}</ErrorMessage>}
        <TextField
          label={t.village.tagLabel}
          hint={t.village.tagHint(VILLAGE_TAG_MAX_LENGTH)}
          value={draft}
          onChange={(event) => {
            setDraft(cleanVillageTag(event.target.value));
            save.reset();
          }}
          placeholder={t.village.tagPlaceholder}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          autoFocus
        />
        <fieldset className={styles.colors} aria-describedby={colorHintId}>
          <legend>{t.village.tagColor}</legend>
          {villageTagColors.map((option) => (
            <label key={option} className={styles.color} title={t.village.tagColors[option]}>
              <input
                type="radio"
                name="tag-color"
                value={option}
                checked={option === color}
                onChange={() => {
                  setPicked(option);
                  save.reset();
                }}
                aria-label={t.village.tagColors[option]}
              />
              <span className={styles.dot} data-color={option} aria-hidden="true">
                <Icon name="check" />
              </span>
            </label>
          ))}
        </fieldset>
        <p id={colorHintId} className={styles.colorHint}>
          {t.village.tagColorHint}
        </p>
        <WindowButtons
          onBack={onClose}
          aside={
            saved !== '' && (
              <button type="button" className={styles.remove} disabled={save.isPending} onClick={() => store('')}>
                <Icon name="trash" />
                {t.village.tagRemove}
              </button>
            )
          }
        >
          <Button
            type="submit"
            disabled={save.isPending || (draft === saved && (draft === '' || color === tag?.color))}
          >
            {t.common.save}
          </Button>
        </WindowButtons>
      </form>
    </Sheet>
  );
}
