// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { meQueryKey } from '../../api/queries/auth';
import { nowQueryKey } from '../../api/queries/now';
import { me } from '../../testing/fixtures';
import { renderPage } from '../../testing/renderPage';
import { NowHintStrip } from './NowHintStrip';
import { NowSheet } from './NowSheet';

function Frame() {
  const headerRef = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <header ref={headerRef}>
        <div data-testid="sky" />
        <button type="button">Village</button>
        <div data-not-sky="" data-testid="stocks" />
      </header>
      <output>{open ? 'open' : 'shut'}</output>
      <NowSheet headerRef={headerRef} open={open} onOpenChange={setOpen} currentVillageId={9} />
    </>
  );
}

function press(element: HTMLElement, pointerType: string) {
  // jsdom's pointer events carry no pointerType
  const down = new MouseEvent('pointerdown', { bubbles: true });
  Object.defineProperty(down, 'pointerType', { value: pointerType });
  fireEvent(element, down);
  fireEvent.click(element);
}

const state = () => screen.getByRole('status').textContent;

/** The phone's Now sheet in a narrow window on a PC: a mouse doesn't pull, it clicks. */
describe('NowSheet with a mouse', () => {
  beforeEach(() => localStorage.clear());

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  function open() {
    renderPage({
      path: '/',
      url: '/',
      element: <Frame />,
      data: [
        [meQueryKey, me],
        [nowQueryKey, { villages: [] }],
      ],
    });
  }

  it('opens on a click on the sky and closes on the next one', () => {
    open();
    press(screen.getByTestId('sky'), 'mouse');
    expect(state()).toBe('open');
    press(screen.getByTestId('sky'), 'mouse');
    expect(state()).toBe('shut');
  });

  it('leaves the controls in the sky, the stocks and a finger alone', () => {
    open();
    press(screen.getByRole('button', { name: 'Village' }), 'mouse');
    press(screen.getByTestId('stocks'), 'mouse');
    press(screen.getByTestId('sky'), 'touch');
    expect(state()).toBe('shut');
  });

  it('has a hint for the finger and one for the mouse', () => {
    const hint = () => renderPage({ path: '/', url: '/', element: <NowHintStrip sheetOpen={false} />, data: [] });
    hint();
    expect(screen.getByText('Pull the sky down to see everything that is running.')).toBeTruthy();
    cleanup();
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('hover'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    hint();
    expect(screen.getByText('Click the sky to see everything that is running.')).toBeTruthy();
  });
});
