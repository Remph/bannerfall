import { useTutorial, type TutorialStepKey } from '../api/queries/tutorial';
import { useSoloWorld } from '../api/queries/world';
import { tutorialText } from '../game/tutorial';
import { useT } from '../i18n';
import styles from './TutorialHint.module.css';

/**
 * The tutorial's current step as one quiet line on the page it is about (1.7), so the hint is
 * still there where the player acts. Nothing unless that step is the current one.
 */
export function TutorialHint({ steps, className }: { steps: TutorialStepKey[]; className?: string }) {
  const t = useT();
  const solo = useSoloWorld();
  const current = useTutorial().data?.current;
  if (current == null || current.kind !== 'STEP' || !steps.includes(current.key)) {
    return null;
  }
  const text = tutorialText(t, current.key, solo);
  return (
    <p className={className === undefined ? styles.hint : `${styles.hint} ${className}`}>
      <strong>{text.title}.</strong> {text.text}
    </p>
  );
}
