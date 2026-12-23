import { describe, expect, it } from 'vitest';
import type { Me } from '../api/queries/auth';
import type { VictorySide } from '../api/queries/world';
import { formatDateTime } from '../game/format';
import { de } from '../i18n/de';
import { en } from '../i18n/en';
import {
  attackedVillageId,
  notificationToast,
  parseNotification,
  staleQueries,
  totalIncomingAttacks,
  type GameNotification,
} from './notifications';

function me(villages: { id: number; name: string; incomingAttacks: number }[]): Me {
  return {
    accountId: 1,
    username: 'ben',
    role: 'PLAYER',
    playerId: 7,
    points: 100,
    protectedUntil: '2026-10-06T12:00:00Z',
    needsRespawn: false,
    linked: false,
    respawnNearGuild: false,
    villages: villages.map((village) => ({ ...village, x: 50, y: 50, points: 100, tag: null, tagColor: null })),
  };
}

const ben = me([
  { id: 1, name: 'Benhausen', incomingAttacks: 0 },
  { id: 2, name: 'Hilltop', incomingAttacks: 2 },
  { id: 3, name: 'Riverside', incomingAttacks: 1 },
]);

const now = Date.parse('2026-10-06T20:00:00Z');

describe('parseNotification', () => {
  it('accepts the known types', () => {
    expect(parseNotification({ type: 'VILLAGE_UPDATED', villageId: 4 })).toEqual({
      type: 'VILLAGE_UPDATED',
      villageId: 4,
    });
    expect(parseNotification({ type: 'VILLAGE_LOST', villageId: 4 })).toEqual({ type: 'VILLAGE_LOST', villageId: 4 });
  });

  it('ignores unknown types and anything else', () => {
    expect(parseNotification({ type: 'GUILD_INVITE', guildId: 4 })).toBeUndefined();
    expect(parseNotification({ villageId: 4 })).toBeUndefined();
    expect(parseNotification('VILLAGE_UPDATED')).toBeUndefined();
    expect(parseNotification(null)).toBeUndefined();
  });
});

describe('staleQueries', () => {
  it('refreshes the village, its troops, buildings, recruitment and market and /api/me after an update', () => {
    expect(staleQueries({ type: 'VILLAGE_UPDATED', villageId: 4 })).toEqual([
      ['village', 4],
      ['troops', 4],
      ['buildings', 4],
      ['recruitment', 4],
      ['market', 4],
      ['offers'],
      ['me'],
      ['mapMovements'],
      ['banners'],
      ['smithy', 4],
      ['paladin'],
      ['noble'],
      ['hallTraining', 4],
      ['automation', 4],
    ]);
  });

  it('refreshes the attacked village and the red counter', () => {
    const attack: GameNotification = {
      type: 'INCOMING_ATTACK',
      targetVillageId: 2,
      sourceVillage: { id: 9, name: 'Tomburg', x: 40, y: 41, playerId: 3, playerName: 'Tom' },
      sourcePlayerName: 'Tom',
      arriveAt: '2026-10-06T21:14:05Z',
    };
    expect(staleQueries(attack)).toEqual([['village', 2], ['troops', 2], ['me'], ['mapMovements'], ['banners']]);
  });

  it('refreshes the reports list and counter for a new report', () => {
    expect(staleQueries({ type: 'REPORT_CREATED', reportId: 5, kind: 'DEFENSE', sharedBy: null })).toEqual([
      ['reports'],
    ]);
  });

  it('also reloads the map for the report of an own attack: it shows the loyalty just seen', () => {
    // and the farm lists: the attack is no longer on the way and may have used the banner roll
    expect(staleQueries({ type: 'REPORT_CREATED', reportId: 5, kind: 'ATTACK', sharedBy: null })).toEqual([
      ['reports'],
      ['mapChunk'],
      ['farm'],
    ]);
    expect(staleQueries({ type: 'REPORT_CREATED', reportId: 6, kind: 'SCOUT', sharedBy: null })).toEqual([
      ['reports'],
      ['mapChunk'],
    ]);
    // a copy another player sent changes nothing on the map
    expect(staleQueries({ type: 'REPORT_CREATED', reportId: 7, kind: 'ATTACK', sharedBy: 'Anna' })).toEqual([
      ['reports'],
    ]);
  });

  it('refreshes buildings and recruitment when a building is done', () => {
    expect(
      staleQueries({ type: 'BUILD_COMPLETE', villageId: 1, building: 'BARRACKS', level: 3, demolished: false }),
    ).toEqual([
      ['village', 1],
      ['buildings', 1],
      ['recruitment', 1],
      ['me'],
      ['banners'],
      ['smithy', 1],
      ['hallTraining', 1],
      ['market', 1],
      ['automation', 1],
    ]);
  });

  it('refreshes the troops when a support arrived', () => {
    expect(staleQueries({ type: 'SUPPORT_ARRIVED', villageId: 1 })).toEqual([
      ['troops', 1],
      ['village', 1],
      ['mapMovements'],
    ]);
  });

  it('reloads everything when the pre-game ends or the host takes the end of the world back', () => {
    expect(staleQueries({ type: 'WORLD_OPENED' })).toEqual([[]]);
    // a solo world woke, was paused or fast-forwarded: every time moved, so everything
    expect(staleQueries({ type: 'WORLD_TIME_MOVED' })).toEqual([[]]);
  });

  it('reloads the world, its result, the player, the admin cards and the chronicle when the world ends', () => {
    expect(staleQueries({ type: 'WORLD_ENDED', reason: 'DOMINATION', winnerName: 'Iron Wolves' })).toEqual([
      ['world'],
      ['me'],
      ['admin', 'world-settings'],
      ['chronicle'],
    ]);
  });

  it('reloads the victory state and the inbox (the court’s taunt) when the victory clock starts or stops', () => {
    expect(staleQueries(clock(null, null, false, false))).toEqual([['world', 'victory'], ['messages']]);
  });

  it('reloads the help requests and the inbox when an ally asks for help (2.1 S4)', () => {
    const asked = { type: 'HELP_REQUESTED', requestId: 12, lordId: 4, lordName: 'Aldric', kind: 'SUPPORT' } as const;
    expect(staleQueries(asked)).toEqual([['guilds', 'diplomacy', 'requests'], ['messages']]);
    expect(notificationToast(asked, en, me([]), 0, 'en')).toEqual({
      text: 'Aldric asks you for defenders.',
      tone: 'danger',
      sign: 'bell',
      to: { pathname: '/diplomacy', search: '?help=12' },
    });
  });

  it('reloads the diplomacy page when a help request ends', () => {
    expect(staleQueries({ type: 'HELP_REQUESTS_CHANGED' })).toEqual([['guilds', 'diplomacy']]);
    expect(notificationToast({ type: 'HELP_REQUESTS_CHANGED' }, en, me([]), 0, 'en')).toBeUndefined();
  });

  it('knows the help notifications', () => {
    expect(parseNotification({ type: 'HELP_REQUESTS_CHANGED' })).toEqual({ type: 'HELP_REQUESTS_CHANGED' });
  });

  it('reloads everything when a turn has run, and only the turn when somebody is ready', () => {
    expect(staleQueries({ type: 'TURN_DONE', turn: 14 })).toEqual([[]]);
    // the strip and the summary say that a new turn begins
    expect(notificationToast({ type: 'TURN_DONE', turn: 14 }, en, me([]), 0, 'en')).toBeUndefined();
    expect(staleQueries({ type: 'TURN_RUNS', turn: 14 })).toEqual([]);
    expect(notificationToast({ type: 'TURN_RUNS', turn: 14 }, en, me([]), 0, 'en')).toBeUndefined();
    expect(staleQueries({ type: 'TURN_CHANGED' })).toEqual([['turn'], ['world']]);
    expect(notificationToast({ type: 'TURN_CHANGED' }, en, me([]), 0, 'en')).toBeUndefined();
    // the strip says it, on top of the button that answers it
    expect(notificationToast({ type: 'TURN_WAITING', turn: 15 }, en, me([]), 0, 'en')).toBeUndefined();
  });

  it('refreshes the invitations when a guild invites the player', () => {
    expect(staleQueries({ type: 'GUILD_INVITED', guildId: 3, guildName: 'Iron Wolves' })).toEqual([['guilds', 'mine']]);
  });

  it('refreshes the guild and every village when the guild raises its banner', () => {
    expect(staleQueries({ type: 'GUILD_BANNER_RAISED', level: 2 })).toEqual([['guilds'], ['village'], ['buildings']]);
  });

  it('refreshes the inbox, the counter and open conversations when a message arrives', () => {
    expect(staleQueries({ type: 'MESSAGE_RECEIVED', fromPlayerId: 7, fromPlayerName: 'Anna' })).toEqual([['messages']]);
  });

  it('refreshes the achievements and the profiles when one is earned', () => {
    expect(staleQueries({ type: 'ACHIEVEMENT_EARNED', achievement: 'VICTOR', leveled: true, level: 1 })).toEqual([
      ['achievements'],
      ['player'],
    ]);
  });

  it('refreshes the guilds and every list with tags when a guild changed', () => {
    expect(staleQueries({ type: 'GUILD_CHANGED' })).toEqual([['guilds'], ['ranking'], ['player'], ['mapChunk']]);
  });

  it('refreshes the village list and the village when it changed hands', () => {
    const expected = [
      ['me'],
      ['village', 4],
      ['troops', 4],
      ['buildings', 4],
      ['recruitment', 4],
      ['mapMovements'],
      ['banners'],
      ['paladin'],
      ['noble'],
      ['hallTraining', 4],
      ['mapChunk'],
      ['player'],
    ];
    expect(staleQueries({ type: 'VILLAGE_LOST', villageId: 4 })).toEqual(expected);
    expect(staleQueries({ type: 'VILLAGE_CONQUERED', villageId: 4 })).toEqual(expected);
  });
});

describe('banner notifications (M32b)', () => {
  const tomburg = { id: 9, name: 'Tomburg', x: 40, y: 41, playerId: 3, playerName: 'Tom' };
  const found: GameNotification = { type: 'BANNER_FOUND', bannerType: 'WAR', tier: 2, village: tomburg };
  const lost: GameNotification = {
    type: 'BANNER_STOLEN',
    bannerType: 'OATH',
    tier: 1,
    village: { id: 2, name: 'Hilltop', x: 50, y: 52, playerId: 7, playerName: 'ben' },
    lost: true,
  };
  const stolen: GameNotification = {
    type: 'BANNER_STOLEN',
    bannerType: 'HASTE',
    tier: 3,
    village: tomburg,
    lost: false,
  };

  it('are known', () => {
    expect(parseNotification(found)).toEqual(found);
    expect(parseNotification(lost)).toEqual(lost);
  });

  it('refresh the banners, and the robbed village', () => {
    expect(staleQueries(found)).toEqual([['banners']]);
    expect(staleQueries(stolen)).toEqual([['banners']]);
    expect(staleQueries(lost)).toEqual([['banners'], ['village', 2]]);
  });

  it('toast the banner and the village', () => {
    expect(notificationToast(found, en, ben, now, 'en')).toEqual({
      text: 'Banner found at Tomburg (40\u2060|\u206041): War banner, tier II',
      tone: 'success',
      sign: 'banner',
      to: { pathname: '/v/1/banners' },
    });
    expect(notificationToast(lost, en, ben, now, 'en')).toEqual({
      text: 'Banner stolen from Hilltop (50\u2060|\u206052): Oath banner, tier I',
      tone: 'danger',
      sign: 'banner',
      to: { pathname: '/v/2/banners' },
    });
    expect(notificationToast(stolen, de, ben, now, 'de')?.text).toBe(
      'Deine Diebe haben in Tomburg (40\u2060|\u206041) ein Banner gestohlen: Eilbanner, Stufe III',
    );
  });
});

const wolves: VictorySide = {
  kind: 'GUILD',
  id: 4,
  name: 'Iron Wolves',
  tag: 'IW',
  npc: false,
  villages: 9,
  points: 12000,
  keeps: 3,
  court: null,
};
const benSide: VictorySide = { ...wolves, kind: 'PLAYER', id: 7, name: 'ben', tag: null };
const winsAt = '2026-10-06T22:00:00Z';

function clock(
  leader: VictorySide | null,
  previous: VictorySide | null,
  leaderYours: boolean,
  previousYours: boolean,
): GameNotification {
  return {
    type: 'VICTORY_CLOCK',
    leader,
    winsAt: leader === null ? null : winsAt,
    previous,
    leaderYours,
    previousYours,
  };
}

describe('notificationToast', () => {
  it('tells every player when another lord guild becomes the court (2.1 S2b)', () => {
    const court: VictorySide = {
      ...wolves,
      npc: true,
      name: 'Ordo Lupi',
      tag: 'OL',
      court: { key: 'WOLF', numeral: 'II' },
    };
    const notification: GameNotification = { type: 'COURT_CHANGED', court, previous: wolves };
    expect(notificationToast(notification, en, ben, now, 'en')).toMatchObject({
      text: expect.stringContaining('Wolf Court') as string,
      tone: 'info',
      to: { pathname: '/diplomacy' },
    });
    expect(staleQueries(notification)).toEqual([
      ['world', 'victory'],
      ['guilds', 'diplomacy'],
    ]);
  });

  it('tells every player when a side starts the victory clock, and when it wins', () => {
    const when = formatDateTime(Date.parse(winsAt), 'en');
    expect(notificationToast(clock(wolves, null, false, false), en, ben, now, 'en')).toEqual({
      text: `[IW] Iron Wolves meets the victory condition: they win on ${when} unless someone stops them`,
      tone: 'info',
      to: { pathname: '/ranking' },
    });
    // the player's own guild, or himself
    expect(notificationToast(clock(wolves, null, true, false), en, ben, now, 'en')).toMatchObject({
      text: `Your guild meets the victory condition: you win on ${when} if you hold on`,
      tone: 'success',
    });
    expect(notificationToast(clock(benSide, wolves, true, false), de, ben, now, 'de')?.text).toBe(
      `Du erfüllst die Siegbedingung: Sieg am ${formatDateTime(Date.parse(winsAt), 'de')}, wenn du durchhältst`,
    );
  });

  it('says who lost the victory clock, and nothing when nobody had it', () => {
    expect(notificationToast(clock(null, wolves, false, false), en, ben, now, 'en')?.text).toBe(
      '[IW] Iron Wolves no longer meets the victory condition. The victory clock has stopped.',
    );
    expect(notificationToast(clock(null, wolves, false, true), de, ben, now, 'de')?.text).toBe(
      'Deine Gilde erfüllt die Siegbedingung nicht mehr. Die Siegesuhr steht.',
    );
    expect(notificationToast(clock(null, null, false, false), en, ben, now, 'en')).toBeUndefined();
  });

  it('announces the end of the world with its winner and leads to the result', () => {
    const toast = notificationToast(
      { type: 'WORLD_ENDED', reason: 'KEEPS', winnerName: 'Iron Wolves' },
      en,
      ben,
      now,
      'en',
    );
    expect(toast).toEqual({
      text: 'The world has ended: Iron Wolves won!',
      tone: 'info',
      to: { pathname: '/ranking' },
    });
    const nobody = notificationToast({ type: 'WORLD_ENDED', reason: 'END_DATE', winnerName: null }, en, ben, now, 'en');
    expect(nobody?.text).toBe('The world has ended.');
  });

  it('says nothing when the world’s time moved (2.1): every ten seconds while it runs fast', () => {
    expect(notificationToast({ type: 'WORLD_TIME_MOVED' }, en, ben, now, 'en')).toBeUndefined();
  });

  it('warns of an attack with the village names and the arrival to the second', () => {
    const toast = notificationToast(
      {
        type: 'INCOMING_ATTACK',
        targetVillageId: 2,
        sourceVillage: { id: 9, name: 'Tomburg', x: 40, y: 41, playerId: 3, playerName: 'Tom' },
        sourcePlayerName: 'Tom',
        arriveAt: '2026-10-06T20:14:05Z',
      },
      en,
      ben,
      now,
      'en',
    );
    expect(toast?.tone).toBe('danger');
    expect(toast?.text).toMatch(/^Tom attacks Hilltop from Tomburg \(40\u2060\|\u206041\) – arrives \d\d:14:05$/);
    expect(toast?.to).toEqual({ pathname: '/v/2/rally', hash: 'incoming' });
  });

  it('names a barbarian attacker without a player', () => {
    const toast = notificationToast(
      {
        type: 'INCOMING_ATTACK',
        targetVillageId: 99,
        sourceVillage: { id: 9, name: null, x: 40, y: 41, playerId: null, playerName: null },
        sourcePlayerName: null,
        arriveAt: '2026-10-06T20:14:05Z',
      },
      en,
      ben,
      now,
      'en',
    );
    expect(toast?.text).toContain('Attack on your village from Barbarian village (40\u2060|\u206041) – arrives');
  });

  it('links a new report and a finished building', () => {
    expect(
      notificationToast({ type: 'REPORT_CREATED', reportId: 5, kind: 'DEFENSE', sharedBy: null }, en, ben, now, 'en'),
    ).toEqual({
      text: 'New report: Defence',
      tone: 'info',
      sign: 'reports',
      to: { pathname: '/reports/5' },
    });
    expect(
      notificationToast({ type: 'REPORT_CREATED', reportId: 6, kind: 'ATTACK', sharedBy: 'Anna' }, en, ben, now, 'en'),
    ).toEqual({
      text: 'Anna sent you a report: Attack',
      tone: 'info',
      sign: 'reports',
      to: { pathname: '/reports/6' },
    });
    expect(
      notificationToast(
        { type: 'BUILD_COMPLETE', villageId: 1, building: 'BARRACKS', level: 3, demolished: false },
        en,
        ben,
        now,
        'en',
      ),
    ).toEqual({ text: 'Benhausen: Barracks reached level 3', tone: 'success', to: { pathname: '/v/1/hq' } });
    expect(
      notificationToast(
        { type: 'BUILD_COMPLETE', villageId: 1, building: 'WALL', level: 2, demolished: true },
        en,
        ben,
        now,
        'en',
      ),
    ).toEqual({ text: 'Benhausen: Wall demolished to level 2', tone: 'success', to: { pathname: '/v/1/hq' } });
  });

  it('toasts an invitation to a guild and links to the guild page', () => {
    expect(
      notificationToast({ type: 'GUILD_INVITED', guildId: 3, guildName: 'Iron Wolves' }, en, ben, now, 'en'),
    ).toEqual({
      text: 'Iron Wolves invited you to join their guild',
      tone: 'info',
      sign: 'guild',
      to: { pathname: '/guild' },
    });
  });

  it('toasts the guild banner level and links to the guild page', () => {
    expect(notificationToast({ type: 'GUILD_BANNER_RAISED', level: 2 }, en, ben, now, 'en')).toEqual({
      text: 'Your guild raised its banner to level 2',
      tone: 'success',
      sign: 'banner',
      to: { pathname: '/guild' },
    });
  });

  it('toasts a private message and links to the conversation', () => {
    expect(
      notificationToast({ type: 'MESSAGE_RECEIVED', fromPlayerId: 7, fromPlayerName: 'Anna' }, en, ben, now, 'en'),
    ).toEqual({ text: 'New message from Anna', tone: 'info', sign: 'mail', to: { pathname: '/messages/7' } });
  });

  it('toasts an earned achievement with its level, or without one for a one-time achievement', () => {
    expect(
      notificationToast(
        { type: 'ACHIEVEMENT_EARNED', achievement: 'VICTOR', leveled: true, level: 2 },
        en,
        ben,
        now,
        'en',
      ),
    ).toEqual({
      text: 'Achievement earned: Victor (Silver)',
      tone: 'success',
      sign: 'medal',
      to: { pathname: '/achievements' },
    });
    expect(
      notificationToast(
        { type: 'ACHIEVEMENT_EARNED', achievement: 'FIRST_BLOOD', leveled: false, level: 1 },
        en,
        ben,
        now,
        'en',
      )?.text,
    ).toBe('Achievement earned: First Blood');
  });

  it('shows nothing for updates that only refresh data', () => {
    expect(notificationToast({ type: 'VILLAGE_UPDATED', villageId: 1 }, en, ben, now, 'en')).toBeUndefined();
    expect(notificationToast({ type: 'SUPPORT_ARRIVED', villageId: 1 }, en, ben, now, 'en')).toBeUndefined();
    // the conquest's report toasts
    expect(notificationToast({ type: 'VILLAGE_LOST', villageId: 1 }, en, ben, now, 'en')).toBeUndefined();
    expect(notificationToast({ type: 'GUILD_CHANGED' }, en, ben, now, 'en')).toBeUndefined();
  });
});

describe('the red counter', () => {
  it('adds up the attacks on all villages', () => {
    expect(totalIncomingAttacks(ben)).toBe(3);
    expect(totalIncomingAttacks(me([{ id: 1, name: 'A', incomingAttacks: 0 }]))).toBe(0);
  });

  it('leads to the current village if it is attacked, else to the first attacked one', () => {
    expect(attackedVillageId(ben, 3)).toBe(3);
    expect(attackedVillageId(ben, 1)).toBe(2);
    expect(attackedVillageId(ben, undefined)).toBe(2);
    expect(attackedVillageId(me([{ id: 1, name: 'A', incomingAttacks: 0 }]), 1)).toBeUndefined();
  });
});

describe('every query key and the events', () => {
  // one of each type, all about village 1 (WORLD_OPENED reloads everything, so it proves nothing)
  const tomburg = { id: 1, name: 'Tomburg', x: 40, y: 41, playerId: 3, playerName: 'Tom' };
  const samples: GameNotification[] = [
    { type: 'VILLAGE_UPDATED', villageId: 1 },
    { type: 'INCOMING_ATTACK', targetVillageId: 1, sourceVillage: tomburg, sourcePlayerName: 'Tom', arriveAt: '' },
    { type: 'REPORT_CREATED', reportId: 5, kind: 'ATTACK', sharedBy: null },
    { type: 'BUILD_COMPLETE', villageId: 1, building: 'MARKET', level: 3, demolished: false },
    { type: 'SUPPORT_ARRIVED', villageId: 1 },
    { type: 'VILLAGE_LOST', villageId: 1 },
    { type: 'VILLAGE_CONQUERED', villageId: 1 },
    { type: 'WORLD_ENDED', reason: 'DOMINATION', winnerName: 'Iron Wolves' },
    clock(null, null, false, false),
    { type: 'GUILD_INVITED', guildId: 3, guildName: 'Iron Wolves' },
    { type: 'GUILD_CHANGED' },
    { type: 'GUILD_BANNER_RAISED', level: 1 },
    { type: 'MESSAGE_RECEIVED', fromPlayerId: 7, fromPlayerName: 'Anna' },
    { type: 'ACHIEVEMENT_EARNED', achievement: 'VICTOR', leveled: true, level: 1 },
    { type: 'BANNER_FOUND', bannerType: 'WAR', tier: 2, village: tomburg },
    { type: 'BANNER_STOLEN', bannerType: 'WAR', tier: 2, village: tomburg, lost: true },
    { type: 'TURN_CHANGED' },
    { type: 'TURN_RUNS', turn: 14 },
  ];

  /**
   * Keys no event changes, and why. A new query key goes either into an event's list in
   * `staleQueries` or here, so a page that events change can't be forgotten again.
   */
  const noEvents: Record<string, string> = {
    banNoticeKey: 'set by a refused login, not fetched',
    chatQueryKey: 'the chat topics on the socket update it (RealtimeProvider)',
    guildChatQueryKey: 'the chat topics on the socket update it (RealtimeProvider)',
    broadcastsQueryKey: 'the broadcast topic on the socket updates it (RealtimeProvider)',
    chatSeenQueryKey: 'its own queue on the socket updates it (RealtimeProvider, chat-seen)',
    pushQueryKey: 'this device’s own push setting',
    worldStatisticsQueryKey: 'world totals, no event for them; loaded when the page opens',
    recruitTemplatesQueryKey: 'only the player changes them, on this page',
    buildPlansQueryKey: 'only the player changes them, on the automation page',
    planBuildingsQueryKey: 'fixed for the world, never changes while the app is open',
    farmTemplatesQueryKey: 'only the player changes them, on this page',
    recentRecipientsQueryKey: 'only the player changes them, by sharing',
    blocksQueryKey: 'only the player changes them, on this page',
    reportQueryKey: 'a report doesn’t change once written',
    tutorialQueryKey: 'follows the village on screen (useTutorialSync)',
    worldClockKey: 'the admin page polls it while open (falling asleep sends nothing); WORLD_TIME_MOVED reloads all',
    nowQueryKey: 'follows the village, troops, recruitment, market and smithy queries (followWhatFeedsNow)',
  };

  const modules: Record<string, Record<string, unknown>> = import.meta.glob(
    ['../api/queries/*.ts', '!../api/queries/*.test.ts'],
    { eager: true },
  );

  function startsWith(key: readonly unknown[], prefix: readonly unknown[]): boolean {
    return prefix.every((part, index) => key[index] === part);
  }

  it('each is refreshed by an event or listed as one no event changes', () => {
    const stale = samples.flatMap(staleQueries);
    expect(stale).not.toContainEqual([]);
    const forgotten: string[] = [];
    const listedButRefreshed: string[] = [];
    const seen = new Set<string>();
    for (const module of Object.values(modules)) {
      for (const [name, value] of Object.entries(module)) {
        if (!name.endsWith('Key')) {
          continue;
        }
        // a function gets village 1 (or page 1): its other arguments don't change the prefix
        const key: unknown = typeof value === 'function' ? (value as (id: number) => unknown)(1) : value;
        if (!Array.isArray(key)) {
          continue;
        }
        seen.add(name);
        const refreshed = stale.some((prefix) => startsWith(key, prefix));
        if (!refreshed && !(name in noEvents)) {
          forgotten.push(name);
        }
        if (refreshed && name in noEvents) {
          listedButRefreshed.push(name);
        }
      }
    }
    expect(forgotten).toEqual([]);
    expect(listedButRefreshed).toEqual([]);
    expect(Object.keys(noEvents).filter((name) => !seen.has(name))).toEqual([]);
  });
});

describe('returning attacks and full warehouses (1.6)', () => {
  const barbarians = { id: 9, name: null, x: 40, y: 41, playerId: null, playerName: null };
  const back: GameNotification = {
    type: 'ATTACKS_RETURNED',
    villageId: 1,
    target: barbarians,
    attacks: 1,
    lost: 0,
    loot: { wood: 600, clay: 400, iron: 240 },
    farmRun: false,
  };

  it('are known and only bring words', () => {
    expect(parseNotification(back)).toEqual(back);
    expect(parseNotification({ type: 'STORAGE_FULL', villageId: 1, full: ['WOOD'] })).toBeDefined();
    expect(staleQueries(back)).toEqual([]);
  });

  it('say where the troops came back from, with the loot, and lead to the reports', () => {
    expect(notificationToast(back, en, ben, now, 'en')).toEqual({
      text: 'Your troops from Barbarian village (40\u2060|\u206041) are back in Benhausen with 1,240 resources.',
      tone: 'success',
      sign: 'returning',
      to: { pathname: '/reports' },
    });
    expect(notificationToast({ ...back, loot: { wood: 0, clay: 0, iron: 0 } }, de, ben, now, 'de')?.text).toBe(
      'Deine Truppen aus Barbarendorf (40\u2060|\u206041) sind zurück in Benhausen.',
    );
  });

  it('warn when nobody came back', () => {
    expect(notificationToast({ ...back, lost: 1 }, en, ben, now, 'en')).toEqual({
      text: 'Nobody came back from Barbarian village (40\u2060|\u206041).',
      tone: 'danger',
      sign: 'returning',
      to: { pathname: '/reports' },
    });
  });

  it('count the attacks of a train and of a farm list run', () => {
    expect(notificationToast({ ...back, attacks: 3, lost: 1 }, en, ben, now, 'en')?.text).toBe(
      '3 attacks on Barbarian village (40\u2060|\u206041) back in Benhausen, 1,240 resources, 1 lost.',
    );
    expect(
      notificationToast({ ...back, target: null, farmRun: true, attacks: 12, lost: 0 }, de, ben, now, 'de')?.text,
    ).toBe('Farmlisten-Runde zurück in Benhausen: 12 Angriffe, 1.240 Rohstoffe.');
    expect(
      notificationToast(
        { ...back, target: null, farmRun: true, attacks: 2, lost: 2, loot: { wood: 0, clay: 0, iron: 0 } },
        en,
        ben,
        now,
        'en',
      )?.text,
    ).toBe('Raid run from Benhausen: nobody came back from the 2 attacks.');
  });

  it('name the full resources and lead to the warehouse', () => {
    expect(
      notificationToast({ type: 'STORAGE_FULL', villageId: 2, full: ['WOOD', 'IRON'] }, en, ben, now, 'en'),
    ).toEqual({
      text: 'Warehouse full in Hilltop: Wood, Iron.',
      tone: 'danger',
      sign: 'WAREHOUSE',
      to: { pathname: '/v/2/warehouse' },
    });
  });
});
