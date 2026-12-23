import type { ButtonHTMLAttributes } from 'react';
import { useFrozenReason } from '../layout/frozenReason';
import { useActionsFrozen } from '../layout/worldEnd';
import styles from './Button.module.css';

// All normal <button> props (onClick, disabled, type …) plus our own `variant` and `size`.
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /**
   * `danger`: looks like `secondary` and turns red when pointed at (hover, keyboard focus, press) –
   * for buttons that undo something, e.g. cancelling a command. In a window's row
   * (WindowButtons) it is red at once.
   * `attack`: solid red like `primary` – for sending an attack, the one place a main action is red.
   */
  variant?: 'primary' | 'secondary' | 'danger' | 'attack';
  /** `small` for buttons repeated in lists: lower with a mouse, still 44 px tall on touch screens. */
  size?: 'normal' | 'small';
  /**
   * An outlined button that acts in the game (Send in a raid list row). `secondary` buttons stay on in an
   * ended or paused world, because they mostly open or close something; with this, one goes off too.
   */
  gameAction?: boolean;
};

export function Button({ variant = 'primary', size = 'normal', gameAction = false, className, ...rest }: ButtonProps) {
  const frozen = useActionsFrozen();
  const reason = useFrozenReason();
  const classes = [styles.button, styles[variant], size === 'small' && styles.small, className]
    .filter(Boolean)
    .join(' ');
  // the turn's strip looks for the page's main button (TurnStrip.module.css)
  const main = variant === 'primary' || variant === 'attack' ? 'main' : undefined;
  // An ended world is frozen: the game's actions are off, except the parts that stay open
  // (ActionsStayOn). Secondary buttons stay: they open, show or close something, unless they say
  // `gameAction`. The strip under the top bar says why; the title and the description repeat it for
  // a pointer and a screen reader.
  if (frozen && (variant !== 'secondary' || gameAction)) {
    // a paused solo world is frozen too, until the host presses play
    const why = reason ?? undefined;
    return <button className={classes} data-variant={main} {...rest} disabled title={why} aria-description={why} />;
  }
  return <button className={classes} data-variant={main} {...rest} />;
}
