import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useT } from '../i18n';
import { Icon } from './Icon';
import styles from './ToastProvider.module.css';
import { MAX_TOASTS, TONE_SIGNS, ToastContext, toastDurationMs, type ShowToast, type ToastContent } from './toasts';

interface Toast extends ToastContent {
  id: number;
  /** Fading out: the others already move to where they will stand. */
  leaving?: boolean;
}

/**
 * Toasts: short messages at the top of the screen (live notifications). They go away by
 * themselves, with their close button, or when tapped (which also opens their link). Screen readers
 * hear them through the `role="status"` list.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const t = useT();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((shown) => shown.map((toast) => (toast.id === id ? { ...toast, leaving: true } : toast)));
  }, []);
  const remove = useCallback((id: number) => setToasts((shown) => shown.filter((toast) => toast.id !== id)), []);

  const show = useCallback<ShowToast>(
    (content) => {
      const id = nextId.current++;
      setToasts((shown) => {
        const staying = shown.filter((toast) => toast.leaving !== true);
        const pushedOut = staying.length >= MAX_TOASTS ? staying[0] : undefined;
        return [
          ...shown.map((toast) => (toast === pushedOut ? { ...toast, leaving: true } : toast)),
          { ...content, id },
        ];
      });
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), toastDurationMs(content)),
      );
    },
    [dismiss],
  );

  // no timer outlives the provider (logout)
  useEffect(() => {
    const running = timers.current;
    return () => running.forEach((timer) => clearTimeout(timer));
  }, []);

  return (
    <ToastContext value={show}>
      {children}
      <ol className={styles.toasts} role="status" aria-label={t.realtime.notifications}>
        {toasts.map((toast) => (
          <ToastRow key={toast.id} toast={toast} onDismiss={dismiss} onGone={remove} />
        ))}
      </ol>
    </ToastContext>
  );
}

interface ToastRowProps {
  toast: Toast;
  onDismiss: (id: number) => void;
  onGone: (id: number) => void;
}

function ToastRow({ toast, onDismiss, onGone }: ToastRowProps) {
  const t = useT();
  const ref = useRef<HTMLLIElement>(null);
  const { id, tone, leaving = false } = toast;

  useLayoutEffect(() => {
    const row = ref.current;
    if (!leaving || row === null) {
      return;
    }
    // how far the others have to move (ToastProvider.module.css)
    row.style.setProperty('--toast-height', `${row.offsetHeight}px`);
    const running = typeof row.getAnimations === 'function' ? row.getAnimations() : [];
    if (running.length === 0) {
      onGone(id);
      return;
    }
    void Promise.all(running.map((animation) => animation.finished)).then(
      () => onGone(id),
      () => onGone(id),
    );
  }, [leaving, id, onGone]);

  const words = <ToastWords toast={toast} />;
  return (
    <li
      ref={ref}
      className={[styles.toast, styles[tone], leaving && styles.leaving].filter(Boolean).join(' ')}
      inert={leaving}
    >
      <span className={styles.sign} aria-hidden="true">
        <Icon name={toast.sign ?? TONE_SIGNS[tone]} />
      </span>
      {toast.to === undefined ? (
        <span className={styles.text}>{words}</span>
      ) : (
        <Link viewTransition className={styles.text} to={toast.to} onClick={() => onDismiss(id)}>
          {words}
        </Link>
      )}
      <button type="button" className={styles.close} onClick={() => onDismiss(id)} aria-label={t.realtime.dismiss}>
        <Icon name="close" />
      </button>
    </li>
  );
}

/** The sentence, or for an attack two sorted lines (the sentence then is for screen readers alone). */
function ToastWords({ toast: { text, attack } }: { toast: ToastContent }) {
  if (attack === undefined) {
    return text;
  }
  return (
    <>
      <span className="sr-only">{text}</span>
      <span className={styles.attack} aria-hidden="true">
        <strong>{attack.title}</strong>
        <span className={styles.attacker}>{attack.attacker}</span>
        <time>{attack.arrival}</time>
      </span>
    </>
  );
}
