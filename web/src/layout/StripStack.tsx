import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { Icon } from '../components/Icon';
import { useT } from '../i18n';
import styles from './StripStack.module.css';

/** The strips themselves: a strip is an <aside> or, when the whole of it leads somewhere, an <a>. */
const STRIPS = ':scope > :is(aside, a)';

/**
 * The strips above the page. On phones and tablets only the first one shows, and a line under it says how many
 * more wait and unfolds them: five of them once left a third of a phone for the page. A desktop has
 * the room and shows them all (the CSS decides, so nothing jumps when the window changes).
 *
 * Their order is their weight: the world has ended or stands still, an ally calls for help, the
 * victory clock, a new version, what is new, the way to the "Now" list, a lost connection. A strip for whose turn it is
 * belongs before the call for help.
 *
 * Each strip decides by itself whether it is there, so they are counted in the page, not here.
 */
export function StripStack({ className, children }: { className?: string; children: ReactNode }) {
  const t = useT();
  const { pathname } = useLocation();
  const box = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(0);
  // unfolded on this page only: the next page starts with its room again
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;

  useEffect(() => {
    const element = box.current;
    if (element === null) {
      return;
    }
    const read = () => setCount(element.querySelectorAll(STRIPS).length);
    read();
    const observer = new MutationObserver(read);
    observer.observe(element, { childList: true });
    return () => observer.disconnect();
  }, []);

  const more = count - 1;
  return (
    <div
      ref={box}
      className={className === undefined ? styles.stack : `${styles.stack} ${className}`}
      data-folded={(more > 0 && !open) || undefined}
    >
      {children}
      {more > 0 && (
        <button
          type="button"
          className={styles.more}
          aria-expanded={open}
          onClick={() => setOpenOn(open ? null : pathname)}
        >
          {open ? t.strips.fewer : t.strips.more(more)}
          <Icon name={open ? 'chevronUp' : 'chevronDown'} />
        </button>
      )}
    </div>
  );
}
