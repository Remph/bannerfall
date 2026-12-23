// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { worldSettingsKey } from '../../api/queries/admin';
import { meQueryKey, type Me } from '../../api/queries/auth';
import { pregameWorldSettings } from '../../testing/fixtures';
import { renderPage } from '../../testing/renderPage';
import { SetupPage } from './SetupPage';
import { nextStepIndex, setupPresets, setupSteps } from './setupPresets';
import { saying } from '../../testing/saying';

const host: Me = {
  accountId: 1,
  username: 'Host',
  role: 'ADMIN',
  playerId: 1,
  points: 0,
  protectedUntil: '2026-10-20T20:00:00Z',
  needsRespawn: false,
  villages: [],
  linked: false,
  respawnNearGuild: false,
};

/** The names of the checked presets (a preset's name is its card's first line). */
function checkedPresets(): (string | null)[] {
  return screen
    .getAllByRole<HTMLInputElement>('radio')
    .filter((radio) => radio.checked)
    .map((radio) => radio.nextElementSibling?.textContent ?? null);
}

function openStart(setupDone: boolean, step = 'start', stored: Partial<typeof pregameWorldSettings> = {}) {
  renderPage({
    path: '/setup',
    url: `/setup?step=${step}`,
    element: <SetupPage />,
    data: [
      [meQueryKey, host],
      [worldSettingsKey, { ...pregameWorldSettings, ...stored, setupDone }],
    ],
  });
}

describe('SetupPage: the starting point (1.6)', () => {
  afterEach(cleanup);

  it('a fresh setup suggests the friends’ round', () => {
    openStart(false);
    expect(checkedPresets()).toEqual(['Friends’ round']);
  });

  it('running it again picks nothing, so Next keeps the stored world', () => {
    openStart(true);
    expect(checkedPresets()).toEqual([]);
  });
});

describe('SetupPage: the address', () => {
  afterEach(cleanup);

  /** Opens the page and lists every address it goes to, the first one included. */
  function openAt(url: string): string[] {
    const addresses: string[] = [];
    let lastKey: string | null = null;
    function Watch() {
      const { key, search } = useLocation();
      useEffect(() => {
        if (key !== lastKey) {
          lastKey = key;
          addresses.push(search);
        }
      }, [key, search]);
      return null;
    }
    renderPage({
      path: '/setup',
      url,
      element: (
        <>
          <SetupPage />
          <Watch />
        </>
      ),
      data: [
        [meQueryKey, host],
        [worldSettingsKey, { ...pregameWorldSettings, setupDone: true }],
      ],
    });
    return addresses;
  }

  /** Lets everything a tap set off come to its end. */
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

  it('is written once per step: a second write would undo a tap made in between', async () => {
    const addresses = openAt('/setup?step=basics');
    await settle();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await settle();
    expect(addresses).toEqual(['?step=basics', '?step=pace']);
  });

  it('loses the setup code and keeps the rest', async () => {
    const addresses = openAt('/setup?code=abc&step=basics');
    await settle();
    expect(addresses).toEqual(['?code=abc&step=basics', '?step=basics']);
  });
});

describe('SetupPage: the 1.6 settings', () => {
  afterEach(cleanup);

  it('a map spread fills in the map size and noble range, which stay editable', () => {
    openStart(true, 'map');
    fireEvent.click(screen.getByRole('button', { name: 'Vast' }));
    const size = screen.getByLabelText<HTMLInputElement>('Map size (fields per side)');
    const range = screen.getByLabelText<HTMLInputElement>('Noble range (fields)');
    expect([size.value, range.value]).toEqual(['160', '112']);
    fireEvent.change(size, { target: { value: '150' } });
    expect(size.value).toBe('150');
    expect(screen.getByRole('button', { name: 'Vast' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('the rules step has archers, morale and the rising noble price', () => {
    openStart(true, 'rules');
    const archers = screen.getByRole<HTMLInputElement>('switch', { name: /^Archers/ });
    expect(archers.checked).toBe(false);
    expect(screen.getByRole<HTMLInputElement>('switch', { name: /^Morale/ }).checked).toBe(true);
    expect(screen.getByLabelText<HTMLInputElement>('Lowest morale (%)').value).toBe('30');
    const noblePrice = screen.getByRole<HTMLInputElement>('switch', { name: /^Rising noble price/ });
    expect(noblePrice.checked).toBe(true);
    fireEvent.click(noblePrice);
    expect(noblePrice.checked).toBe(false);
    fireEvent.click(noblePrice);
    // back on: the stored step again
    expect(screen.getByText(/adds 25% of the base price/)).toBeTruthy();
    // starting together only means something with guilds
    expect(screen.queryByRole('switch', { name: /^Guild mates start/ })).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: /^Guilds/ }));
    expect(screen.getByRole<HTMLInputElement>('switch', { name: /^Guild mates start/ }).checked).toBe(true);
  });
});

describe('SetupPage: the summary (1.6)', () => {
  afterEach(cleanup);

  /** The value next to a summary label. */
  function fact(label: string): string | null {
    return screen.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent ?? null;
  }

  it('lists the map spread with its size and noble range, morale, the noble price and archers', () => {
    openStart(true, 'opening');
    expect(fact('Map spread')).toBe('Normal');
    expect(fact('Map size (fields per side)')).toBe('100 × 100');
    expect(fact('Noble range (fields)')).toBe('70');
    expect(fact('Morale')).toBe('on, at least 30%');
    expect(fact('Noble price')).toBe('+25% per village and noble');
    expect(fact('Archers')).toBe('off');
  });
});

describe('SetupPage: the Solo starting point goes straight to the summary', () => {
  afterEach(cleanup);

  it('Next from Solo skips to the summary, every other starting point goes step by step', () => {
    expect(nextStepIndex('start', 'solo')).toBe(setupSteps.indexOf('opening'));
    for (const preset of setupPresets.filter((value) => value !== 'solo')) {
      expect(nextStepIndex('start', preset)).toBe(1);
    }
    expect(nextStepIndex('start', null)).toBe(1);
    // a Solo host who went back into a step walks on from there
    expect(nextStepIndex('rules', 'solo')).toBe(setupSteps.indexOf('victory'));
  });

  it('the summary after Solo says that every step is filled in', () => {
    openStart(false, 'opening&preset=solo');
    expect(screen.getByText(/The Solo starting point has filled in every step/)).toBeTruthy();
  });

  it('the summary after another starting point keeps its usual intro', () => {
    openStart(false, 'opening&preset=friends');
    expect(screen.queryByText(/The Solo starting point has filled in every step/)).toBeNull();
  });
});

describe('SetupPage: the Blitz', () => {
  afterEach(cleanup);

  it('shows both ends of the weekend and the played hours on the last step', () => {
    renderPage({
      path: '/setup',
      url: '/setup?step=opening&preset=blitz',
      element: <SetupPage />,
      data: [
        [meQueryKey, host],
        [
          worldSettingsKey,
          {
            ...pregameWorldSettings,
            mode: 'BLITZ',
            opensAt: '2026-11-06T17:00:00Z',
            endsAt: '2026-11-08T21:00:00Z',
          },
        ],
      ],
    });
    expect(screen.getByText(saying('34 hours of play. The nights (23:00–08:00) do not count.'))).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Opening time/), { target: { value: '' } });
    expect(screen.getByText(/Set the opening and an end after it/)).toBeTruthy();
  });

  it('turn mode, a Blitz and a solo world exclude each other', () => {
    openStart(true, 'basics');
    const on = (name: RegExp) => screen.queryByRole<HTMLInputElement>('switch', { name })?.checked;
    const modes = () => [on(/^Turn mode/), on(/^Blitz/), on(/^Solo world/)];
    fireEvent.click(screen.getByRole('switch', { name: /^Turn mode/ }));
    expect(modes()).toEqual([true, false, false]);
    expect(screen.getByLabelText('Minutes per turn')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'By the day' }));
    expect(screen.queryByLabelText('Minutes per turn')).toBeNull();
    expect(screen.getByLabelText('Turns run at')).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: /^Blitz/ }));
    expect(modes()).toEqual([false, true, false]);
    fireEvent.click(screen.getByRole('switch', { name: /^Turn mode/ }));
    fireEvent.click(screen.getByRole('switch', { name: /^Solo world/ }));
    expect(modes()).toEqual([false, false, true]);
  });

  it('turn mode asks for turns where other worlds ask for hours and a date', () => {
    openStart(true, 'pace', { mode: 'TURNS' });
    expect(screen.getByLabelText('Beginner protection (turns)')).toBeTruthy();
    expect(screen.queryByLabelText('Beginner protection (hours)')).toBeNull();
    cleanup();
    openStart(true, 'victory', { mode: 'TURNS' });
    expect(screen.queryByLabelText(/^End/)).toBeNull();
    fireEvent.change(screen.getByLabelText('Number of turns'), { target: { value: '501' } });
    expect(screen.getByText('Between 0 and 500 turns.')).toBeTruthy();
  });

  it('a Blitz and a solo world exclude each other', () => {
    openStart(true, 'basics');
    const blitz = () => screen.getByRole<HTMLInputElement>('switch', { name: /^Blitz/ });
    const solo = () => screen.getByRole<HTMLInputElement>('switch', { name: /^Solo world/ });
    fireEvent.click(blitz());
    expect([blitz().checked, solo().checked]).toEqual([true, false]);
    expect(screen.getByLabelText('Rests from (hour)')).toBeTruthy();
    fireEvent.click(solo());
    expect([blitz().checked, solo().checked]).toEqual([false, true]);
  });
});
