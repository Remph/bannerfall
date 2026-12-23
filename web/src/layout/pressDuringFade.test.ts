// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { letPressesEndTheFade } from './pressDuringFade';

const skipTransition = vi.fn();
let end: () => void = () => {};
const clicked = vi.fn();
const button = document.createElement('button');
const root = document.documentElement;

document.body.append(button);
button.addEventListener('click', clicked);
document.startViewTransition = () =>
  ({ skipTransition, finished: new Promise<void>((resolve) => (end = resolve)) }) as unknown as ViewTransition;
document.elementFromPoint = () => button;
letPressesEndTheFade();

function press(target: Element, x = 10) {
  target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true, clientX: 10, clientY: 10 }));
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: 10 }));
}

beforeEach(async () => {
  end();
  await Promise.resolve();
  skipTransition.mockClear();
  clicked.mockClear();
});

it('ends the fade and clicks what lies under the finger', () => {
  document.startViewTransition(() => {});
  press(root);
  expect(skipTransition).toHaveBeenCalledTimes(1);
  expect(clicked).toHaveBeenCalledTimes(1);
});

it('clicks once where the browser has found the element itself', () => {
  document.startViewTransition(() => {});
  root.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true, clientX: 10, clientY: 10 }));
  button.click();
  expect(clicked).toHaveBeenCalledTimes(1);
});

it('does not take a movement for a tap', () => {
  document.startViewTransition(() => {});
  press(root, 60);
  expect(clicked).not.toHaveBeenCalled();
});

it('leaves presses alone while nothing fades', async () => {
  document.startViewTransition(() => {});
  end();
  await Promise.resolve();
  press(root);
  expect(skipTransition).not.toHaveBeenCalled();
  expect(clicked).not.toHaveBeenCalled();
});
