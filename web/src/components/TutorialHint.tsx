import { useLayoutEffect, useRef, useState } from 'react';
import { useTutorial, type TutorialStepKey } from '../api/queries/tutorial';
import { useWorld } from '../api/queries/world';
import { tutorialText } from '../game/tutorial';
import { useT } from '../i18n';
import { Message } from './Message';
import { messageParts } from './messageParts';
import styles from './TutorialHint.module.css';

/**
 * The tutorial's current step on the page it is about, so the hint is still there where the player
 * acts: its title and first sentence, the rest behind a tap. Nothing unless that step is the current one.
 */
export function TutorialHint({
  steps,
  className,
  overPage = false,
}: {
  steps: TutorialStepKey[];
  className?: string;
  /** It floats at the bottom of the page: the notices of a phone (ToastProvider) stay above it. */
  overPage?: boolean;
}) {
  const t = useT();
  const world = useWorld().data;
  const current = useTutorial().data?.current;
  const shown = current != null && current.kind === 'STEP' && steps.includes(current.key);
  // the step whose rest was asked for: the next step on the same page starts folded again
  const [unfolded, setUnfolded] = useState<TutorialStepKey | null>(null);
  const hint = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = hint.current;
    if (!shown || !overPage || element === null) {
      return;
    }
    const root = document.documentElement;
    const read = () => root.style.setProperty('--toast-lift', `${element.offsetHeight + 12}px`);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--toast-lift');
    };
  }, [shown, overPage]);
  if (!shown) {
    return null;
  }
  const text = tutorialText(t, current.key, world);
  const { title: first, text: rest } = messageParts(text.text);
  return (
    <Message
      ref={hint}
      sign="info"
      small
      className={className === undefined ? undefined : `${styles.floating} ${className}`}
      title={text.title}
      text={rest === '' || unfolded === current.key ? text.text : `${first}.`}
    >
      {rest !== '' && unfolded !== current.key && (
        <button type="button" className={styles.more} onClick={() => setUnfolded(current.key)}>
          {t.tutorial.readMore}
        </button>
      )}
    </Message>
  );
}
