// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../api/client';
import { meQueryKey } from '../../api/queries/auth';
import type { ReportItem } from '../../api/queries/reports';
import { turnPlayersQueryKey, turnSummaryQueryKey, type TurnSummary } from '../../api/queries/turn';
import { worldQueryKey } from '../../api/queries/world';
import { ToastProvider } from '../../components/ToastProvider';
import { setTurnClock } from '../../game/serverTime';
import { TurnStrip } from '../../layout/TurnStrip';
import { me, turnInfo, turnWorld, village } from '../../testing/fixtures';
import { renderPage } from '../../testing/renderPage';
import { loadSummarySeen, saveSummarySeen } from './summarySeen';

const nowMs = Date.parse(turnInfo.gameNow!);
const inHours = (hours: number) => new Date(nowMs + hours * 3_600_000).toISOString();
const place = { id: village.id, name: village.name, x: village.x, y: village.y };

const empty = (turn: number): TurnSummary => ({
  turn,
  from: inHours(-24),
  to: inHours(0),
  playedAt: '2026-11-21T19:00:00Z',
  reports: [],
  builds: [],
  trained: [],
  research: [],
  coming: [],
  events: [],
});

const attack: ReportItem = {
  id: 7,
  kind: 'ATTACK',
  happenedAt: inHours(-3),
  listedAt: inHours(-3),
  read: false,
  sharedBy: null,
  summary: {
    from: { ...place, playerId: me.playerId, playerName: me.username },
    to: { id: 90, name: 'Tomburg', x: 50, y: 50, playerId: 8, playerName: 'Tom' },
    outcome: 'ATTACKER_WON',
    bannersGained: [],
    loot: { wood: 150, clay: 425, iron: 425 },
    losses: {},
    fullHaul: false,
    nobles: false,
  },
};

const full: TurnSummary = {
  ...empty(14),
  reports: [attack, { ...attack, id: 8, kind: 'SUPPORT_ARRIVED' }],
  builds: [{ village: place, building: 'BARRACKS', level: 11, demolished: false }],
  trained: [
    { village: place, unit: 'SPEARMAN', count: 40 },
    { village: place, unit: 'SPEARMAN', count: 20 },
  ],
  coming: [
    {
      village: place,
      attacks: 2,
      firstAttackAt: inHours(5),
      supports: 0,
      firstSupportAt: null,
      returns: 1,
      firstReturnAt: inHours(30),
    },
  ],
};

function open({
  url = '/',
  seen = 13,
  summaries = [full],
  page = null,
}: { url?: string; seen?: number | null; summaries?: TurnSummary[]; page?: React.ReactNode } = {}) {
  if (seen !== null) {
    saveSummarySeen(turnWorld.startedAt!, me.playerId, seen);
  }
  return renderPage({
    path: '/',
    url,
    element: (
      <ToastProvider>
        <TurnStrip />
        <main>{page}</main>
      </ToastProvider>
    ),
    data: [
      [meQueryKey, me],
      [worldQueryKey, turnWorld],
      [turnPlayersQueryKey, { turn: turnInfo, me: 'PLANNING', players: [] }],
      ...summaries.map((summary) => [turnSummaryQueryKey(summary.turn), summary] as [readonly unknown[], unknown]),
    ],
  });
}

// a query by role that finds nothing walks the whole page, and polled on a busy machine it holds up the sheet
async function sheet() {
  await waitFor(() => expect(document.querySelector('dialog[open]') === null).toBe(false));
  return screen.getByRole('dialog');
}
const seenTurn = () => loadSummarySeen(turnWorld.startedAt!, me.playerId);

describe('the summary of a turn', () => {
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
    // whatever is not in the cache is still on its way
    vi.spyOn(api, 'GET').mockReturnValue(new Promise(() => {}));
    setTurnClock({ number: 15, startMs: nowMs, nowMs });
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
    setTurnClock(null);
    vi.restoreAllMocks();
  });

  it('opens by itself after the turn, battles first, then home, then what comes', async () => {
    open();
    const dialog = within(await sheet());
    expect(dialog.getByRole('heading', { level: 2 }).textContent).toBe('Turn 14 is over');
    expect(dialog.getAllByRole('heading', { level: 3 }).map((title) => title.textContent)).toEqual([
      'Battles',
      'At home',
      'Coming to you',
    ]);
    expect(dialog.getByText('Barracks is now level 11')).toBeTruthy();
    expect(dialog.getByText('60')).toBeTruthy(); // two orders of one unit are one number
    const coming = dialog.getByText('2 attacks').closest('a');
    expect(coming?.textContent).toContain('the first this turn');
    expect(coming?.getAttribute('href')).toBe(`/v/${village.id}/rally#incoming`);
    expect(dialog.getByText('troops coming home').closest('a')?.textContent).toContain('next turn');
  });

  it('opens once: closed, it is seen on this device', async () => {
    open();
    fireEvent.click(within(await sheet()).getByRole('button', { name: 'Plan turn 15' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(seenTurn()).toBe(14);
    cleanup();
    open({ seen: null });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says a turn without news in one line', async () => {
    open({ summaries: [empty(14)] });
    expect(within(await sheet()).getByText('Nothing happened to you in this turn.')).toBeTruthy();
    expect(within(await sheet()).queryAllByRole('heading', { level: 3 })).toEqual([]);
  });

  it('never covers a form that is being filled: a line in the strip leads to it', async () => {
    open({ page: <input inputMode="numeric" defaultValue="800" /> });
    const link = await screen.findByRole('link', { name: /See what turn 14 brought/ });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(link);
    fireEvent.click(within(await sheet()).getByRole('button', { name: 'Plan turn 15' }));
    // read: the line does not come back
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('link', { name: /See what turn 14 brought/ })).toBeNull();
  });

  it('shows the newest after several turns, says how many passed, and leads back', async () => {
    open({ seen: 11, summaries: [full, empty(13)] });
    const dialog = within(await sheet());
    expect(dialog.getByText('2 more turns have passed since you were here.')).toBeTruthy();
    fireEvent.click(dialog.getByRole('link', { name: /Turn 13/ }));
    await waitFor(() => expect(dialog.getByRole('heading', { level: 2 }).textContent).toBe('What turn 13 brought'));
    expect(dialog.getByRole('link', { name: /Turn 14/ })).toBeTruthy();
    expect(dialog.getByRole('button', { name: 'Plan turn 15' })).toBeTruthy();
  });

  it('keeps the turn it shows until the next one has loaded', async () => {
    open({ seen: 14, url: '/?summary=14' });
    const dialog = within(await sheet());
    fireEvent.click(dialog.getByRole('link', { name: /Turn 13/ }));
    // the address is the new turn's already
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(dialog.getByRole('heading', { level: 2 }).textContent).toBe('Turn 14 is over');
    expect(dialog.getByText('Barracks is now level 11')).toBeTruthy();
  });

  it('opens from a link, and says nothing of a turn that never was', async () => {
    open({ seen: 14, url: '/?summary=12', summaries: [empty(12)] });
    expect(within(await sheet()).getByRole('heading', { level: 2 }).textContent).toBe('What turn 12 brought');
    cleanup();
    open({ seen: 14, url: '/?summary=soon' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
