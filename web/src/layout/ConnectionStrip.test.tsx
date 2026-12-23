// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nContext } from '../i18n';
import { en } from '../i18n/en';
import { RealtimeContext } from '../realtime/context';
import { ConnectionStrip } from './ConnectionStrip';
import { WorldEndContext } from './worldEnd';

function page(connected: boolean, turnRuns = false) {
  return (
    <I18nContext value={{ language: 'en', t: en, setLanguage: () => {} }}>
      <WorldEndContext value={{ ended: false, frozen: turnRuns, restsUntil: null, turnRuns: turnRuns }}>
        <RealtimeContext
          value={{ connected, sendChat: () => false, sendGuildChat: () => false, onChatError: () => () => {} }}
        >
          <ConnectionStrip />
        </RealtimeContext>
      </WorldEndContext>
    </I18nContext>
  );
}

const strip = () => screen.queryByRole('status', { name: 'Connection' });
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

function inFront(visible: boolean) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visible ? 'visible' : 'hidden');
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

describe('the strip of a lost connection', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('says so after ten seconds, and is gone with the connection back', () => {
    const { rerender } = render(page(true));
    wait(60_000);
    expect(strip()).toBeNull();
    rerender(page(false));
    wait(9_000);
    expect(strip()).toBeNull();
    wait(1_000);
    expect(strip()?.textContent).toContain('No connection');
    rerender(page(true));
    expect(strip()).toBeNull();
  });

  it('says nothing about a short drop, nor while a turn runs', () => {
    const { rerender } = render(page(false));
    wait(5_000);
    rerender(page(true));
    wait(5_000);
    rerender(page(false));
    wait(9_000);
    expect(strip()).toBeNull();
    wait(1_000);
    expect(strip()).not.toBeNull();
    rerender(page(false, true));
    expect(strip()).toBeNull();
  });

  it('starts counting again when the tab comes back to the front', () => {
    render(page(false));
    inFront(false);
    wait(60_000);
    inFront(true);
    expect(strip()).toBeNull();
    wait(10_000);
    expect(strip()).not.toBeNull();
  });
});
