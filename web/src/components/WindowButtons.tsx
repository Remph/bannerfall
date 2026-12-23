import type { ReactNode, Ref } from 'react';
import { useT } from '../i18n';
import { Button } from './Button';
import styles from './WindowButtons.module.css';

interface WindowButtonsProps {
  /** The way out, always called "Back"; left out only where the window has nothing to go back from. */
  onBack?: () => void;
  /** A rare action beside the window's own question ("Remove"): quiet, at the left. */
  aside?: ReactNode;
  /** What the window does. `primary` for a normal yes, `danger` for what cannot be undone. */
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
}

/** The one row of buttons at the end of a window: at the right, "Back" first, then what the window does. */
export function WindowButtons({ onBack, aside, children, ref }: WindowButtonsProps) {
  const t = useT();
  return (
    <div ref={ref} className={styles.row}>
      {aside !== undefined && aside !== null && aside !== false && <div className={styles.aside}>{aside}</div>}
      <div className={styles.main}>
        {onBack !== undefined && (
          <Button type="button" variant="secondary" onClick={onBack}>
            {t.common.back}
          </Button>
        )}
        {children}
      </div>
    </div>
  );
}
