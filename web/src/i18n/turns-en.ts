import type { TurnTexts } from './inTurns';

const HOURS_PER_TURN = 24;

/** 48 → "2 turns", 36 → "1.5 turns". */
const turns = (hours: number) => {
  const count = Math.round((hours / HOURS_PER_TURN) * 10) / 10;
  return count === 1 ? 'one turn' : `${count} turns`;
};

/**
 * What a world in turns says its own way (`inTurns.ts`). A time is filled in as "this turn", "next turn"
 * or "in turn 17" there, so "at" and "on" before it go.
 */
export const turnsEn: TurnTexts = {
  chronicle: {
    // no date: the end is kept as a time of the game, weeks ahead of the calendar
    intro: (days) => `The story of this world: ${days} ${days === 1 ? 'turn' : 'turns'}.`,
    replayLabel: 'Replay of who owned which village, turn by turn',
    previous: 'Turn before',
    next: 'Turn after',
    slider: 'Turn',
    dayName: (day) => (day === 0 ? 'The opening' : `Turn ${day}`),
    dayOf: (day, last) => (day === 0 ? 'The opening' : `Turn ${day} of ${last}`),
    timelineHint: 'Tap a moment to see the map after that turn.',
  },
  worldInfo: {
    beginnerProtectionValue: (hours) => (hours === 0 ? 'none' : turns(hours)),
    loyaltyRegenValue: (rate) => `${rate} per turn`,
    cancelWindowValue: () => 'until the turn runs',
    barbarianWallsValue: (days, maxLevel, rebuild) =>
      `after ${turns(days * HOURS_PER_TURN)}, up to level ${maxLevel}${rebuild ? ', rebuilt after attacks' : ''}`,
    marketExchangeValue: (ratio) => `${ratio} for 1, up to an amount per turn`,
    nightBonusValue: (hours, factor) => `${hours} on the game’s clock: player and NPC lord villages defend ×${factor}`,
    victoryDomination: (percent, hours) => `${percent}% of all villages, held for ${turns(hours)}`,
    victoryKeeps: (needed, count, hours) => `${needed} of ${count} banner keeps, held for ${turns(hours)}`,
  },
  village: {
    protection: (until) => `Beginner protection ends ${until}`,
  },
  resources: {
    rateHours: HOURS_PER_TURN,
    // on a phone the words go to a line of their own, together
    rate: (amount) => `+${amount} per\u00a0turn`,
    rateLong: (amount) => `${amount} per turn`,
  },
  warehouse: {
    fullAt: (when) => `Full ${when}`,
  },
  smithy: {
    readyIn: 'Ready',
  },
  townHall: {
    preview: {
      effect: { PRODUCTION_PER_HOUR: 'Production per turn' },
    },
    enoughAt: (time) => `Enough resources ${time}`,
  },
  buildQueue: {
    readyAt: (time) => `ready ${time}`,
  },
  automation: {
    state: {
      WAITING_RESOURCES: (next, time) => `Waits for resources: ${next} · enough ${time}`,
    },
  },
  map: {
    bannerChanceUsed: (when) => `used · back ${when}`,
  },
  rally: {
    endsProtection:
      'This attack ends your own beginner protection when the turn runs. Take it back before that and you keep the protection.',
    sentTrain: (count, target, time) =>
      `${count} attacks on ${target} sent – they land ${time}. You can take them back until the turn runs.`,
    sent: {
      ATTACK: (target, time) =>
        `Attack on ${target} sent – it lands ${time}. You can take it back until the turn runs.`,
      SUPPORT: (target, time) =>
        `Support for ${target} sent – it arrives ${time}. You can take it back until the turn runs.`,
    },
    arrivesAt: (time) => `arrives ${time}`,
    cancel: 'Take back',
    cancelTitle: 'Take this command back?',
    confirmCancel: 'Take back',
  },
  simulator: {
    nightHint: (hours) =>
      `The world’s night bonus: ${hours} on the game’s clock. It doesn’t count in barbarian villages.`,
  },
  market: {
    sent: (target, when) => `Merchants on their way to ${target} – they arrive ${when}.`,
    accepted: (when) => `Accepted – the goods arrive ${when}.`,
    homeIn: 'home',
    exchangeLeft: (resource) => `${resource} left this turn`,
    exchangeResets: 'New amounts',
    exchangeHint: 'The amount of each resource per turn grows with the market level and counts what you get.',
  },
  realtime: {
    victoryClock: (side, when) => `${side} meets the victory condition: they win ${when} unless someone stops them`,
    victoryClockYours: (when) => `Your guild meets the victory condition: you win ${when} if you hold on`,
    victoryClockYou: (when) => `You meet the victory condition: you win ${when} if you hold on`,
  },
  farm: {
    travelTime: 'Arrival',
    trip: (distance, when) => `${distance} fields · arrives ${when}`,
    protectedUntil: (when) => `Under beginner protection, which ends ${when}`,
    bannerRollUsed: (when) => `Banner again ${when}`,
    bannerRollHint:
      '“Banner again …”: a won battle against this target has had its chance at a banner for now. Against a player that counts for all their villages. The chance comes back in the turn shown; plundering works as always.',
    bannerRollUsedShort: 'Banner chance used',
    sent: (arrival) => `Attack sent – arrives ${arrival}`,
  },
  guild: {
    banner: {
      locked: (when) => `Raising works again ${when}: a member left the guild. Donating goes on.`,
    },
  },
  diplomacy: {
    help: {
      at: (when) => when,
    },
    orders: {
      landTogetherHint: (time) => `They time their march to land right after yours (${time}).`,
    },
    howTrust:
      'Trust grows when your support stands in a lord’s village as an attack arrives, when you send it resources and when you beat its enemies. Attacking or scouting it, or attacking its guild mates, costs trust. It drifts back towards 0 by 2 a turn. An ally whose trust in your guild’s leader falls below 0 leaves, and one your guild attacks leaves at once.',
  },
  statistics: {
    since: (date) => `Counted since the opening, ${date}.`,
    day: 'Turn',
    oneDay: 'The first turn: the line grows from the next one on.',
    oneDayCharts: 'The first turn: the lines grow from the next one on.',
    worldIntro: 'How the world has grown, turn by turn. Each turn shows the state at its end.',
    leadersHint: 'Points of the present top five over time.',
  },
  victory: {
    ruleShortKeeps: (needed, count, hours) =>
      `Whoever holds ${needed} of the ${count} banner keeps for ${turns(hours)} in a row wins.`,
    ruleShortDomination: (percent, hours) =>
      `Whoever holds ${percent}% of all villages for ${turns(hours)} in a row wins.`,
    ruleDomination: (percent, hours) =>
      `A side wins once it holds ${percent}% of all villages on the map, barbarian villages included, for ${turns(hours)} in a row.`,
    ruleKeeps: (needed, count, hours) =>
      count === 1
        ? `One banner keep stands in the centre of the map. A side wins once it holds it for ${turns(hours)} in a row.`
        : `${count} banner keeps stand around the centre of the map. A side wins once it holds ${needed} of them for ${turns(hours)} in a row.`,
    winsIn: 'Wins',
    winsAt: (when) => `${when}, unless someone stops them`,
    winsAtYours: (when) => `${when}, if you hold on`,
    winsAtYou: (when) => `${when}, if you hold on`,
  },
  achievements: {
    items: {
      VICTOR: { description: 'Win attacks. Against the same village, one win per turn counts.' },
      BULWARK: { description: 'Beat attacks on your villages. From the same village, one per turn counts.' },
      AVENGER: {
        description: 'Win an attack with at least 10 units on a village of the player who beat you within one turn.',
      },
    },
  },
  push: {
    intro:
      'Get a notification on this device while the game is closed, for example when a new turn begins or everybody waits for you.',
  },
  tutorial: {
    steps: {
      WOODCUTTER: {
        text: 'Buildings cost wood, clay and iron. Upgrade a woodcutter to level 2 in the Town Hall; it brings in a whole day’s worth with every turn.',
      },
      ALLY: {
        text: 'As your guild’s leader, invite a lord on the Diplomacy page. It answers by letter when the turn runs: yes once its trust is high enough, otherwise ask again later.',
      },
    },
  },
  admin: {
    lords: {
      wallGoal: (village, level, until) => `${village}: wall to level ${level}, the goal ends ${until}`,
    },
    worldEnd: {
      ended: () => 'The world has ended.',
    },
    victory: {
      hint: 'How this world is won. A side is a guild with all its members while guilds are on, otherwise a single player; NPC lords can win too. The hold time starts again whenever another side leads or the leader drops below the goal. The number of turns (next card) counts in every mode.',
    },
  },
  errors: {
    CANCEL_WINDOW_OVER: 'Too late: the turn has run, so this command can no longer be taken back.',
    GUILD_BANNER_LOCKED: 'A member left the guild a short while ago. The level can be raised again after one turn.',
    EXCHANGE_LIMIT: 'The market does not give that much of this resource this turn.',
  },
};
