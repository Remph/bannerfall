// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nContext } from '../i18n';
import { en } from '../i18n/en';
import { ToastProvider } from './ToastProvider';
import { useShowToast, type ShowToast, type ToastContent } from './toasts';

const shower: { show?: ShowToast } = {};

function Shower({ into }: { into: { show?: ShowToast } }) {
  const show = useShowToast();
  useEffect(() => {
    Object.assign(into, { show });
  }, [into, show]);
  return null;
}

const post = (...toasts: ToastContent[]) => act(() => toasts.forEach((toast) => shower.show?.(toast)));

const attack: ToastContent = {
  text: 'Attack on Wulfsburg from Rabenau (64|50) by Theodora, arriving 14:31:16',
  tone: 'danger',
  attack: { title: 'Attack on Wulfsburg', attacker: 'Theodora', arrival: '14:31:16' },
};

/** A leaving animation that ends when the test says so. */
function animated() {
  let end = () => {};
  const finished = new Promise<void>((resolve) => (end = resolve));
  HTMLElement.prototype.getAnimations = () => [{ finished } as unknown as Animation];
  return () => act(async () => end());
}

describe('ToastProvider', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    render(
      <I18nContext value={{ language: 'en', t: en, setLanguage: () => {} }}>
        <MemoryRouter>
          <ToastProvider>
            <Shower into={shower} />
          </ToastProvider>
        </MemoryRouter>
      </I18nContext>,
    );
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    Reflect.deleteProperty(HTMLElement.prototype, 'getAnimations');
  });

  it('shows an attack sorted: what, who, when; a screen reader hears the whole sentence', () => {
    post(attack);
    expect(screen.getByText(attack.text).className).toBe('sr-only');
    const lines = screen.getByText('Attack on Wulfsburg').parentElement!;
    expect(lines.getAttribute('aria-hidden')).toBe('true');
    expect([...lines.children].map((line) => line.textContent)).toEqual([
      'Attack on Wulfsburg',
      'Theodora',
      '14:31:16',
    ]);
  });

  it('keeps a notice until its movement out is over, out of reach meanwhile', async () => {
    const end = animated();
    post({ text: 'Barracks ready', tone: 'success' });
    fireEvent.click(screen.getByRole('button', { name: en.realtime.dismiss }));
    const row = screen.getByText('Barracks ready').closest('li')!;
    expect(row.hasAttribute('inert')).toBe(true);
    await end();
    expect(screen.queryByText('Barracks ready')).toBeNull();
  });

  it('goes by itself, an attack later than the rest', () => {
    post(attack, { text: 'Barracks ready', tone: 'success' });
    act(() => vi.advanceTimersByTime(6_000));
    expect(screen.queryByText('Barracks ready')).toBeNull();
    expect(screen.getByText(attack.text)).toBeTruthy();
    act(() => vi.advanceTimersByTime(6_000));
    expect(screen.queryByText(attack.text)).toBeNull();
  });

  it('pushes the oldest out when a fifth comes', () => {
    post(...['one', 'two', 'three', 'four', 'five'].map((text) => ({ text, tone: 'info' as const })));
    expect(screen.queryByText('one')).toBeNull();
    expect(screen.getByText('two')).toBeTruthy();
    expect(screen.getByText('five')).toBeTruthy();
  });
});
