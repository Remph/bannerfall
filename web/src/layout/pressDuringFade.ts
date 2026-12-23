/**
 * While one page fades into the next, the browser lays the pictures of both over the window and every tap
 * goes to them, so a second tap right behind the first was lost. A press ends the fade instead, and its
 * click goes to what lies under it by then.
 */

let fade: ViewTransition | null = null;
/** Where a press that ended a fade began; null once its click has been dealt with. */
let press: { x: number; y: number } | null = null;

/** The finger may move this much between the press and the click. */
const SLACK_PX = 10;

/** Call it once, before the router is made: it starts the page changes through here. */
export function letPressesEndTheFade(): void {
  // read as a possible gap: older browsers change the page at once
  const start = (document as Partial<Document>).startViewTransition?.bind(document);
  if (start === undefined) {
    return;
  }
  document.startViewTransition = (update) => {
    const started = start(update);
    fade = started;
    const over = () => {
      if (fade === started) {
        fade = null;
      }
    };
    started.finished.then(over, over);
    return started;
  };
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('click', onClick, true);
}

function onPointerDown(event: PointerEvent): void {
  press = null;
  if (fade === null || event.target !== document.documentElement || !event.isPrimary || event.button !== 0) {
    return;
  }
  fade.skipTransition();
  press = { x: event.clientX, y: event.clientY };
}

function onClick(event: MouseEvent): void {
  const from = press;
  press = null;
  // a browser that looks again where the finger lifts has already found the right element
  if (from === null || event.target !== document.documentElement) {
    return;
  }
  if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > SLACK_PX) {
    return;
  }
  const under = document.elementFromPoint(event.clientX, event.clientY);
  if (under === null || under === document.documentElement) {
    return;
  }
  event.stopPropagation();
  under.closest<HTMLElement>('input, select, textarea')?.focus();
  under.dispatchEvent(
    new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: event.clientX,
      clientY: event.clientY,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
    }),
  );
}
