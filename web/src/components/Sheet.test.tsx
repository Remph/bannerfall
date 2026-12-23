// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { I18nContext } from '../i18n';
import { en } from '../i18n/en';
import { Sheet } from './Sheet';

function Nested({ onOuterClose }: { onOuterClose: () => void }) {
  const [inner, setInner] = useState(true);
  return (
    <Sheet open onClose={onOuterClose} title="Outer">
      <button type="button" onClick={() => setInner(true)}>
        Open inner
      </button>
      <Sheet open={inner} onClose={() => setInner(false)} title="Inner">
        <button type="button" onClick={() => setInner(false)}>
          Close inner
        </button>
      </Sheet>
    </Sheet>
  );
}

describe('Sheet', () => {
  beforeAll(() => {
    // jsdom has no modal dialogs
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    };
  });

  afterEach(cleanup);

  it('stays open when a sheet inside it closes (the plan editor after "Use this plan")', () => {
    const onOuterClose = vi.fn();
    render(
      <I18nContext value={{ language: 'en', t: en, setLanguage: () => {} }}>
        <Nested onOuterClose={onOuterClose} />
      </I18nContext>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Close inner', hidden: true }));

    expect(onOuterClose).not.toHaveBeenCalled();
  });

  it('closes on Escape the way the X does, not at once', () => {
    const onClose = vi.fn();
    render(
      <I18nContext value={{ language: 'en', t: en, setLanguage: () => {} }}>
        <Sheet open onClose={onClose} title="Levels">
          Text
        </Sheet>
      </I18nContext>,
    );
    const cancel = new Event('cancel', { cancelable: true });

    screen.getByRole('dialog').dispatchEvent(cancel);

    // held back: the browser would close the dialog without its movement
    expect(cancel.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps a full-screen sheet above the phone’s keyboard, and a zoomed one as it is', () => {
    const seen = Object.assign(new EventTarget(), { height: 800, offsetTop: 0, scale: 1 });
    vi.stubGlobal('visualViewport', seen);
    const sheet = (open: boolean) => (
      <I18nContext value={{ language: 'en', t: en, setLanguage: () => {} }}>
        <Sheet open={open} onClose={() => {}} title="Chat" fullScreen>
          Text
        </Sheet>
      </I18nContext>
    );
    const { rerender } = render(sheet(true));
    const style = screen.getByRole('dialog').style;
    expect(style.getPropertyValue('--seen-height')).toBe('800px');

    Object.assign(seen, { height: 460, offsetTop: 120 });
    seen.dispatchEvent(new Event('resize'));
    expect(style.getPropertyValue('--seen-height')).toBe('460px');
    expect(style.getPropertyValue('--seen-top')).toBe('120px');

    Object.assign(seen, { height: 230, offsetTop: 200, scale: 2 });
    seen.dispatchEvent(new Event('resize'));
    expect(style.getPropertyValue('--seen-height')).toBe('460px');

    rerender(sheet(false));
    expect(style.getPropertyValue('--seen-height')).toBe('');
    vi.unstubAllGlobals();
  });
});
