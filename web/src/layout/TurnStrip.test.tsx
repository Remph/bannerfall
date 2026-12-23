// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { meQueryKey } from '../api/queries/auth';
import { turnPlayersQueryKey, turnSummaryQueryKey, type Turn, type TurnInfo } from '../api/queries/turn';
import { worldQueryKey } from '../api/queries/world';
import { Button } from '../components/Button';
import { ToastProvider } from '../components/ToastProvider';
import { me, turnInfo, turnWorld } from '../testing/fixtures';
import { renderPage } from '../testing/renderPage';
import { TurnStrip } from './TurnStrip';
import { WorldEndContext, type WorldEnd } from './worldEnd';

const { put, post } = vi.hoisted(() => ({ put: vi.fn(), post: vi.fn() }));
vi.mock('../api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../api/client')>();
  return { ...original, api: { ...original.api, PUT: put, POST: post } };
});

const others: Turn['players'] = [
  { id: 2, name: 'Ben', state: 'PLANNING' },
  { id: 3, name: 'Wilhelmina_vom_Berg', state: 'READY' },
];

function turnOf(mine: Turn['me'], rest = others): Turn {
  return {
    turn: turnInfo,
    me: mine,
    players: [...(mine === null ? [] : [{ id: me.playerId, name: me.username, state: mine }]), ...rest],
  };
}

const running: WorldEnd = { ended: false, frozen: true, turnRuns: true };

function open({
  turn = turnOf('PLANNING'),
  info = {},
  account = me,
  world = { ended: false, frozen: false },
  language = 'en',
}: {
  turn?: Turn;
  info?: Partial<TurnInfo>;
  account?: typeof me;
  world?: WorldEnd;
  language?: 'en' | 'de';
} = {}) {
  // read already: the summary is tested on its own
  localStorage.setItem(
    'bannerfall.turnSeen',
    JSON.stringify({ world: turnWorld.startedAt, player: account.playerId, turn: 14 }),
  );
  return renderPage({
    path: '/',
    url: '/',
    language,
    element: (
      <ToastProvider>
        <WorldEndContext value={world}>
          <TurnStrip />
          <main>
            <Button type="button">Build</Button>
          </main>
        </WorldEndContext>
      </ToastProvider>
    ),
    data: [
      [meQueryKey, account],
      [worldQueryKey, { ...turnWorld, turn: { ...turnInfo, ...info } }],
      [turnPlayersQueryKey, turn],
      [turnSummaryQueryKey(14), {}],
    ],
  });
}

const strip = () => screen.getByRole('complementary', { name: 'The turn' });
/** What a screen reader is told. */
const said = () => strip().querySelector('[role=status]')?.textContent;
const inSeconds = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();

describe('TurnStrip', () => {
  beforeAll(() => {
    // jsdom has no dialogs
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
  });
  beforeEach(() => {
    put.mockReset();
    post.mockReset();
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('says the turn, who is still planning and the time left', () => {
    open({ info: { deadline: inSeconds(161) } });
    expect(strip().textContent).toContain('Turn 15 of 40');
    expect(strip().textContent).toContain('Ben is still planning');
    expect(strip().textContent).toMatch(/2:4[01]/);
  });

  it('counts instead of naming in German too', () => {
    const three = [...others, { id: 4, name: 'Cem', state: 'PLANNING' as const }];
    open({ turn: turnOf('PLANNING', three), language: 'de' });
    expect(screen.getByText('Runde 15 von 40', { selector: 'strong' })).toBeTruthy();
    expect(screen.getByText('2 planen noch')).toBeTruthy(); // on a phone
    expect(screen.getByText('Ben und Cem planen noch')).toBeTruthy(); // where there is room
  });

  it('says in words when the time is almost up, not only in red', () => {
    open({ info: { deadline: inSeconds(20) } });
    expect(screen.getAllByText('Almost over').length).toBeGreaterThan(0);
    expect(said()).toBe('Almost over');
  });

  it('is ready with one tap, and not after all with the next', async () => {
    put.mockResolvedValueOnce({ data: turnOf('READY') }).mockResolvedValueOnce({ data: turnOf('PLANNING') });
    open();
    const ready = screen.getByRole('button', { name: 'Ready' });
    expect(ready.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(ready);
    await waitFor(() => expect(ready.getAttribute('aria-pressed')).toBe('true'));
    expect(put).toHaveBeenLastCalledWith('/api/turn/ready', { body: { ready: true } });
    fireEvent.click(ready);
    await waitFor(() => expect(ready.getAttribute('aria-pressed')).toBe('false'));
    expect(put).toHaveBeenLastCalledWith('/api/turn/ready', { body: { ready: false } });
  });

  it('stays a main button beside the page’s own until it is pressed', async () => {
    put.mockResolvedValueOnce({ data: turnOf('READY') });
    open();
    const ready = screen.getByRole('button', { name: 'Ready' });
    expect(screen.getByRole('button', { name: 'Build' }).getAttribute('data-variant')).toBe('main');
    expect(ready.getAttribute('data-variant')).toBe('main');
    fireEvent.click(ready);
    await waitFor(() => expect(ready.getAttribute('data-variant')).not.toBe('main'));
  });

  it('tells a player who has scrolled the strip away that everybody waits, and nobody else', async () => {
    const { queryClient } = open();
    const waitForMe = async () => {
      queryClient.setQueryData(turnPlayersQueryKey, turnOf('PLANNING', [others[1]!]));
      await waitFor(() => expect(said()).toBe('Waiting for you'));
    };
    vi.spyOn(strip(), 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 80, 300, 50));
    await waitForMe();
    expect(screen.queryByText('Everybody is waiting for you.')).toBeNull();
    queryClient.setQueryData(turnPlayersQueryKey, turnOf('PLANNING'));
    await waitFor(() => expect(said()).toBe(''));
    vi.spyOn(strip(), 'getBoundingClientRect').mockReturnValue(new DOMRect(0, -200, 300, 50));
    await waitForMe();
    expect(await screen.findByText('Everybody is waiting for you.')).toBeTruthy();
  });

  it('brings a player who is away back', async () => {
    put.mockResolvedValue({ data: turnOf('PLANNING') });
    open({ turn: turnOf('AWAY') });
    expect(screen.queryByRole('button', { name: 'Ready' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'I’m back' }));
    await screen.findByRole('button', { name: 'Ready' });
    expect(put).toHaveBeenCalledWith('/api/turn/away', { body: { away: false } });
  });

  it('only watches without a village', () => {
    open({ turn: turnOf(null, [others[1]!]) });
    expect(screen.queryByRole('button', { name: 'Ready' })).toBeNull();
    expect(strip().textContent).toContain('You have no village');
  });

  it('stays the turn that runs, with the button off, until the next one is here', () => {
    const { container } = open({ world: running });
    expect(strip().textContent).toContain('The turn is running');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Ready' }).disabled).toBe(true);
    expect(container.querySelector('[data-runs]')).toBeTruthy();
  });

  it('says how it runs by the day, and that the last turn has none after it', () => {
    const daily = { pace: 'DAILY' as const, deadline: '2036-11-07T19:00:00Z' };
    open({ info: daily });
    // Berlin, wherever the player is
    expect(strip().textContent).toContain('runs at 20:00');
    expect(screen.getByRole('button', { name: /Next turn at 20:00/ })).toBeTruthy();
    cleanup();
    open({ info: { ...daily, limit: 15 } });
    expect(strip().textContent).toContain('The last turn · ');
    expect(screen.getByRole('button', { name: /The last turn.*It runs at 20:00/ })).toBeTruthy();
  });

  it('says that the host has stopped the timer', () => {
    open({ info: { stopped: true } });
    expect(strip().textContent).toContain('Timer stopped');
  });

  it('lists the players behind it, with the host’s controls for the host alone', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: /See who is ready/ }));
    const rows = screen.getAllByRole('listitem').map((row) => row.textContent);
    expect(rows).toEqual([`${me.username} (you)planning`, 'Benplanning', 'Wilhelmina_vom_Bergready']);
    expect(screen.queryByRole('button', { name: 'Stop the timer' })).toBeNull();
    cleanup();
    open({ account: { ...me, role: 'ADMIN' } });
    fireEvent.click(screen.getByRole('button', { name: /See who is ready/ }));
    expect(screen.getByRole('button', { name: 'Stop the timer' })).toBeTruthy();
  });

  it('runs the turn for the host only after a question that says who is still planning', async () => {
    post.mockResolvedValue({});
    open({ account: { ...me, role: 'ADMIN' } });
    fireEvent.click(screen.getByRole('button', { name: /See who is ready/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Run the turn now' }));
    expect(post).not.toHaveBeenCalled();
    expect(screen.getByText(/2 players are still planning/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Run the turn now' }).at(-1)!);
    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/admin/turn/run'));
  });

  it('says that the timer starts anew only when it does', async () => {
    put.mockResolvedValue({ data: turnOf('PLANNING') });
    open({ account: { ...me, role: 'ADMIN' } });
    fireEvent.click(screen.getByRole('button', { name: /See who is ready/ }));
    fireEvent.change(screen.getByLabelText(/^Number of turns/), { target: { value: '60' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Minutes per turn/), { target: { value: '9' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Saved. The timer starts anew.')).toBeTruthy();
  });
});
