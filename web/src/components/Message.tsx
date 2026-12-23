import type { ReactNode, Ref } from 'react';
import { Icon, type IconName } from './Icon';
import styles from './Message.module.css';

export interface MessageProps {
  sign: IconName;
  /** `war`: red, for attacks, losses and errors. `good`: a won battle. Everything else is `plain`. */
  tone?: 'plain' | 'good' | 'war';
  /** What it is, in a few words. */
  title: ReactNode;
  /** One short sentence at most, or a short list. */
  text?: ReactNode;
  /** A way on: a link or a button. Not for text: the sign's place does not count it. */
  children?: ReactNode;
  /** `alert` for what just went wrong, `status` for what the page reports by itself. */
  role?: 'alert' | 'status';
  /** A note beside something bigger: a smaller sign and title. */
  small?: boolean;
  className?: string;
  id?: string;
  ref?: Ref<HTMLDivElement>;
}

/**
 * The one look of everything the game tells the player on a page: a round sign, a short bold title and at
 * most one sentence. No box of its own; the sign and the title make it stand out on the land.
 */
export function Message({
  sign,
  tone = 'plain',
  title,
  text,
  children,
  role,
  small = false,
  className,
  id,
  ref,
}: MessageProps) {
  return (
    <div
      ref={ref}
      id={id}
      role={role}
      className={[styles.message, styles[tone], small && styles.small, className].filter(Boolean).join(' ')}
    >
      <span className={styles.sign} aria-hidden="true">
        <Icon name={sign} />
      </span>
      <div className={styles.words}>
        <strong className={styles.title}>{title}</strong>
        {/* the space keeps the title and the sentence apart where they are read as one line of text */}
        {text !== undefined && text !== null && text !== false && text !== '' && (
          <>
            {' '}
            <div className={styles.text}>{text}</div>
          </>
        )}
      </div>
      {children !== undefined && children !== null && children !== false && (
        <div className={styles.more}>{children}</div>
      )}
    </div>
  );
}
