import { describe, expect, it } from 'vitest';

/**
 * Which clock every file goes by. In a world in turns the game's time stands still and jumps while the
 * real one runs, so a file that takes the wrong one breaks only there: a countdown that never moves, a
 * march dated weeks away. A new file with a clock fails here until it is on one of the lists (the
 * server's `ClocksTest` does the same).
 *
 * The question to answer: what is the time compared with? Arrivals, queues, protection and reports are
 * times of the game; messages, logins, the turn's own timer and the opening are real.
 */
const sources = import.meta.glob<string>(['/src/**/*.{ts,tsx}', '!/src/**/*.test.*', '!/src/testing/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Files that use one of `names`, as paths under src without their ending. */
function using(names: RegExp): string[] {
  return Object.entries(sources)
    .filter(
      ([path, source]) =>
        !/^\/src\/game\/(serverTime|useServerTime)\.ts$/.test(path) && names.test(withoutComments(source)),
    )
    .map(([path]) => path.replace('/src/', '').replace(/\.tsx?$/, ''))
    .sort();
}

function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
}

const list = (text: string) => text.trim().split(/\s+/).sort();

/** The game's time: it stands while everybody plans. */
const GAME = list(`
  components/BuildOrderLine components/Countdown components/RecruitOrderLine components/ResourceBar
  components/useFinishedOrders
  layout/HelpRequestStrip layout/now/NowList
  pages/automation/AutomationPage pages/automation/AutomationRow
  pages/diplomacy/DiplomacyPage pages/diplomacy/HelpRequestSheet
  pages/farm/FarmPage pages/farm/TargetRow
  pages/guild/GuildBannerCard pages/guild/GuildBannerDonate
  pages/map/FarmLine pages/map/LineBubble pages/map/LinePanel pages/map/MapPage pages/map/VillagePanel
  pages/market/ExchangeCard pages/market/OffersCard pages/market/OwnOffersCard
  pages/market/SendResourcesCard pages/market/TransportCards
  pages/messages/ConversationPage
  pages/pregame/OpeningCountdown
  pages/rally/CommandConfirm pages/rally/MovementCards pages/rally/SendCard pages/rally/SimulatorPage
  pages/rally/TrainConfirm
  pages/ranking/PlayerPage
  pages/recruit/DismissQueueCard pages/recruit/RecruitPage pages/recruit/RecruitQueueCard
  pages/recruit/RecruitTemplates
  pages/smithy/ResearchParts
  pages/townHall/BuildQueueCard pages/townHall/TownHallPage
  pages/turn/TurnSummarySheet
  pages/village/VillagePage pages/village/scene/Plate pages/village/scene/VillageScene
  pages/warehouse/WarehousePage
`);

/** The real time, with what it is compared with. */
const REAL: Record<string, string> = {
  'components/ServerClock': 'the clock in the footer; a world in turns shows its turn there',
  'layout/TurnStrip': 'the timer of the turn, which runs while the game stands',
  'pages/chat/ChatPanel': 'when a line was written',
  'pages/diplomacy/HelpRequestSheet': 'moves a deadline past the night of a Blitz; without effect in turns',
  'pages/map/MapPage': 'turned into the game’s time at once',
  'pages/messages/ConversationPage': 'when a message was written',
  'pages/messages/MessagesPage': 'when the last message was written',
  'pages/pregame/OpeningCountdown': 'the opening',
  'pages/ranking/VictoryCard': 'moves a win past the night of a Blitz; without effect in turns',
  'pages/reports/ReportsPage': '“today” over a day of reports; a world in turns has a turn there',
  'pages/setup/SetupPage': 'the weekend a starting point suggests',
  'realtime/useGameNotifications': '“today” in a toast; the turn in a world in turns',
};

/** Straight from the device: what never meets a time of the server or the game. */
const DEVICE: Record<string, string> = {
  'api/client': 'measures the difference to the server’s clock',
  'game/staleChunks': 'how long ago this tab reloaded',
  'i18n/I18nProvider': 'how long ago this tab reloaded',
  'pages/admin/PlayersCard': 'the end of a ban the host picks',
  'push/serviceWorker': 'there is no server clock in the worker',
};

/**
 * Dates and clock times written as they are, which a world in turns must not do with a time of the game:
 * its calendar runs a day per turn. `formatGameDateTime` and `formatWhen` say the turn there.
 */
const WRITES_REAL: Record<string, string> = {
  'components/ServerClock': 'the clock in the footer',
  'game/format': 'where the formats are made',
  'game/orders': 'orders to allies: a solo world, which is never in turns',
  'layout/TurnStrip': 'when the next turn runs',
  'layout/WorldEndScreen': 'when the world ended',
  'layout/WorldRestingBanner': 'a Blitz',
  'layout/frozenReason': 'a Blitz',
  'pages/achievements/AchievementsPage': 'when an achievement was earned',
  'pages/admin/AuditCard': 'when an admin did something',
  'pages/admin/auditDetails': 'the dates an admin set',
  'pages/admin/OpeningCard': 'the opening',
  'pages/admin/PlayersCard': 'logins and bans',
  'pages/admin/SuspiciousCard': 'logins and requests',
  'pages/admin/WorldEnd': 'when the world ended',
  'pages/admin/WorldTab': 'the end date, which a world in turns has not',
  'pages/chronicle/ChroniclePage': 'when the world ended; the lines have no time in turns',
  'pages/diplomacy/DiplomacyPage': 'the end date and orders to allies: neither exists in turns',
  'pages/diplomacy/OrderSheet': 'orders to allies: a solo world, which is never in turns',
  'pages/login/LoginPage': 'the end of a ban',
  'pages/login/externalLogin': 'the end of a ban',
  'pages/pregame/PregameNotice': 'the opening',
  'pages/pregame/PregamePage': 'the opening',
  'pages/pregame/worldInfoRows': 'the end date',
  'pages/setup/setupSummary': 'the end date',
  'pages/ranking/PlayerPage': 'when an achievement was earned',
  'pages/ranking/VictoryCard': 'the end date, and when the world ended',
  'pages/reports/ReportLine': 'only outside a world in turns',
  'push/pushText': 'a Blitz or the end date',
  'realtime/notifications': 'the end date, which a world in turns has not',
};

describe('clocks', () => {
  it('every file with the game’s time is on its list', () => {
    expect(using(/\b(useGameNow|gameNow|gameTime)\s*\(/)).toEqual(GAME);
  });

  it('every file with the real time is on its list, with its reason', () => {
    expect(using(/\b(serverNow|useServerNow|currentTick)\s*\(/)).toEqual(Object.keys(REAL).sort());
  });

  it('every file that writes a date of the real world is on its list, with its reason', () => {
    expect(using(/\b(formatDateTime|formatDateTimeExact|formatTime|formatClock)\(/)).toEqual(
      Object.keys(WRITES_REAL).sort(),
    );
  });

  it('nothing else asks the device for the time', () => {
    expect(using(/\bDate\.now\s*\(\)|new Date\(\)/)).toEqual(Object.keys(DEVICE).sort());
  });
});
