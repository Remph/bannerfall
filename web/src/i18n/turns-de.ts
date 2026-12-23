import type { TurnTexts } from './inTurns';

const HOURS_PER_TURN = 24;

/** 48 → "2 Runden", 36 → "1,5 Runden". */
const turns = (hours: number) => {
  const count = Math.round((hours / HOURS_PER_TURN) * 10) / 10;
  return count === 1 ? 'eine Runde' : `${String(count).replace('.', ',')} Runden`;
};

/** "nach einer Runde", "nach 3 Runden". */
const afterTurns = (count: number) => (count === 1 ? 'nach einer Runde' : `nach ${count} Runden`);

/**
 * Was eine Welt in Runden auf ihre Weise sagt (`inTurns.ts`). Als Zeit steht dort „diese Runde“,
 * „nächste Runde“ oder „in Runde 17“, davor also kein „um“ und kein „am“.
 */
export const turnsDe: TurnTexts = {
  chronicle: {
    // no date: the end is kept as a time of the game, weeks ahead of the calendar
    intro: (days) => `Die Geschichte dieser Welt: ${days} ${days === 1 ? 'Runde' : 'Runden'}.`,
    replayLabel: 'Wiedergabe, wem welches Dorf gehörte, Runde für Runde',
    previous: 'Runde davor',
    next: 'Runde danach',
    slider: 'Runde',
    dayName: (day) => (day === 0 ? 'Die Eröffnung' : `Runde ${day}`),
    dayOf: (day, last) => (day === 0 ? 'Die Eröffnung' : `Runde ${day} von ${last}`),
    timelineHint: 'Tippe auf einen Moment, um die Karte nach dieser Runde zu sehen.',
  },
  worldInfo: {
    beginnerProtectionValue: (hours) => (hours === 0 ? 'keiner' : turns(hours)),
    loyaltyRegenValue: (rate) => `${rate} je Runde`,
    cancelWindowValue: () => 'bis die Runde läuft',
    barbarianWallsValue: (days, maxLevel, rebuild) =>
      `${afterTurns(days)}, bis Stufe ${maxLevel}${rebuild ? ', werden nach Angriffen wieder aufgebaut' : ''}`,
    marketExchangeValue: (ratio) => `${ratio} für 1, bis zu einer Menge pro Runde`,
    nightBonusValue: (hours, factor) =>
      `${hours} auf der Uhr des Spiels: Dörfer von Spielern und NPC-Fürsten verteidigen sich ×${factor}`,
    victoryDomination: (percent, hours) => `${percent}\u00a0% aller Dörfer, ${turns(hours)} lang gehalten`,
    victoryKeeps: (needed, count, hours) => `${needed} von ${count} Bannerfesten, ${turns(hours)} lang gehalten`,
  },
  village: {
    protection: (until) => `Anfängerschutz endet ${until}`,
  },
  resources: {
    rateHours: HOURS_PER_TURN,
    // on a phone the words go to a line of their own, together
    rate: (amount) => `+${amount} je\u00a0Runde`,
    rateLong: (amount) => `${amount} je Runde`,
  },
  warehouse: {
    fullAt: (when) => `Voll ${when}`,
  },
  smithy: {
    readyIn: 'Fertig',
  },
  townHall: {
    preview: {
      effect: { PRODUCTION_PER_HOUR: 'Produktion je Runde' },
    },
    enoughAt: (time) => `Genug Rohstoffe ${time}`,
  },
  buildQueue: {
    readyAt: (time) => `fertig ${time}`,
  },
  automation: {
    state: {
      WAITING_RESOURCES: (next, time) => `Wartet auf Rohstoffe: ${next} · genug ${time}`,
    },
  },
  map: {
    bannerChanceUsed: (when) => `genutzt · wieder ${when}`,
  },
  rally: {
    endsProtection:
      'Dieser Angriff beendet deinen eigenen Anfängerschutz, sobald die Runde läuft. Nimmst du ihn vorher zurück, behältst du den Schutz.',
    sentTrain: (count, target, time) =>
      `${count} Angriffe auf ${target} geschickt – Ankunft ${time}. Bis die Runde läuft, kannst du sie zurücknehmen.`,
    sent: {
      ATTACK: (target, time) =>
        `Angriff auf ${target} geschickt – Ankunft ${time}. Bis die Runde läuft, kannst du ihn zurücknehmen.`,
      SUPPORT: (target, time) =>
        `Unterstützung für ${target} geschickt – Ankunft ${time}. Bis die Runde läuft, kannst du sie zurücknehmen.`,
    },
    cancel: 'Zurücknehmen',
    cancelTitle: 'Diesen Befehl zurücknehmen?',
    confirmCancel: 'Zurücknehmen',
  },
  simulator: {
    nightHint: (hours) =>
      `Der Nachtbonus dieser Welt: ${hours} auf der Uhr des Spiels. In Barbarendörfern gilt er nicht.`,
  },
  market: {
    homeIn: 'zurück',
    exchangeLeft: (resource) => `${resource} noch in dieser Runde`,
    exchangeResets: 'Neue Mengen',
    exchangeHint: 'Die Menge jedes Rohstoffs pro Runde wächst mit der Marktstufe und zählt, was du bekommst.',
  },
  realtime: {
    victoryClock: (side, when) => `${side} erfüllt die Siegbedingung: Sieg ${when}, wenn niemand sie aufhält`,
    victoryClockYours: (when) => `Deine Gilde erfüllt die Siegbedingung: Sieg ${when}, wenn ihr durchhaltet`,
    victoryClockYou: (when) => `Du erfüllst die Siegbedingung: Sieg ${when}, wenn du durchhältst`,
  },
  farm: {
    travelTime: 'Ankunft',
    trip: (distance, when) => `${distance} Felder · Ankunft ${when}`,
    protectedUntil: (when) => `Unter Anfängerschutz, er endet ${when}`,
    bannerRollUsed: (when) => `Banner wieder ${when}`,
    bannerRollHint:
      '„Banner wieder …“: Ein gewonnener Kampf gegen dieses Ziel hatte fürs Erste seine Chance auf ein Banner. Bei einem Spieler gilt das für alle seine Dörfer. Die Chance kommt in der angezeigten Runde wieder; plündern geht wie immer.',
    bannerRollUsedShort: 'Bannerchance verbraucht',
  },
  guild: {
    banner: {
      locked: (when) => `Das Anheben geht wieder ${when}: Ein Mitglied hat die Gilde verlassen. Spenden geht weiter.`,
    },
  },
  diplomacy: {
    help: {
      at: (when) => when,
    },
    orders: {
      landTogetherHint: (time) =>
        `Sie planen ihren Marsch so, dass sie gleich nach deinem Angriff einschlagen (${time}).`,
    },
    howTrust:
      'Vertrauen wächst, wenn deine Unterstützung in einem Fürstendorf steht, während dort ein Angriff ankommt, wenn du Rohstoffe schickst und wenn du Erzfeinde schlägst. Angriffe, Späher und Angriffe auf die Gilde kosten Vertrauen. Es geht um 2 pro Runde zurück auf 0. Ein Verbündeter, dessen Vertrauen in den Anführer deiner Gilde unter 0 fällt, geht, und einer, den deine Gilde angreift, sofort.',
  },
  statistics: {
    since: (date) => `Gezählt seit der Eröffnung ${date}.`,
    day: 'Runde',
    oneDay: 'Die erste Runde: Die Linie wächst ab der nächsten.',
    oneDayCharts: 'Die erste Runde: Die Linien wachsen ab der nächsten.',
    worldIntro: 'Wie die Welt gewachsen ist, Runde für Runde. Jede Runde zeigt den Stand an ihrem Ende.',
    leadersHint: 'Die Punkte der jetzigen ersten fünf im Verlauf.',
  },
  victory: {
    ruleShortKeeps: (needed, count, hours) =>
      `Gewinnt, wer ${needed} der ${count} Bannerfesten ${turns(hours)} am Stück hält.`,
    ruleShortDomination: (percent, hours) =>
      `Gewinnt, wer ${percent}\u00a0% aller Dörfer ${turns(hours)} am Stück hält.`,
    ruleDomination: (percent, hours) =>
      `Eine Seite gewinnt, sobald sie ${percent}\u00a0% aller Dörfer der Karte hält (Barbarendörfer mitgezählt), und zwar ${turns(hours)} am Stück.`,
    ruleKeeps: (needed, count, hours) =>
      count === 1
        ? `In der Mitte der Karte steht eine Bannerfeste. Eine Seite gewinnt, sobald sie sie ${turns(hours)} am Stück hält.`
        : `Rund um die Mitte der Karte stehen ${count} Bannerfesten. Eine Seite gewinnt, sobald sie ${needed} davon ${turns(hours)} am Stück hält.`,
    winsIn: 'Sieg',
    winsAt: (when) => `${when}, wenn niemand sie aufhält`,
    winsAtYours: (when) => `${when}, wenn ihr durchhaltet`,
    winsAtYou: (when) => `${when}, wenn du durchhältst`,
  },
  achievements: {
    items: {
      VICTOR: { description: 'Gewinne Angriffe. Gegen dasselbe Dorf zählt ein Sieg pro Runde.' },
      BULWARK: { description: 'Schlage Angriffe auf deine Dörfer zurück. Vom selben Dorf zählt einer pro Runde.' },
      AVENGER: {
        description:
          'Gewinne einen Angriff mit mindestens 10 Einheiten auf ein Dorf des Spielers, der dich innerhalb einer Runde besiegt hat.',
      },
    },
  },
  push: {
    intro:
      'Erhalte auf diesem Gerät eine Benachrichtigung, während das Spiel geschlossen ist, zum Beispiel wenn eine neue Runde beginnt oder alle auf dich warten.',
  },
  tutorial: {
    steps: {
      WOODCUTTER: {
        text: 'Gebäude kosten Holz, Lehm und Eisen. Baue einen Holzfäller im Rathaus auf Stufe 2 aus; er bringt mit jeder Runde den Ertrag eines ganzen Tages.',
      },
      ALLY: {
        text: 'Als Anführer deiner Gilde lädst du auf der Diplomatie-Seite einen Fürsten ein. Er antwortet per Brief, wenn die Runde läuft: Ja, wenn sein Vertrauen hoch genug ist, sonst frag später noch einmal.',
      },
    },
  },
  admin: {
    lords: {
      wallGoal: (village, level, until) => `${village}: Wall auf Stufe ${level}, das Ziel endet ${until}`,
    },
    worldEnd: {
      ended: () => 'Die Welt ist beendet.',
    },
    victory: {
      hint: 'Wie diese Welt gewonnen wird. Eine Seite ist eine Gilde mit allen Mitgliedern, solange Gilden an sind, sonst ein einzelner Spieler; auch NPC-Fürsten können gewinnen. Die Haltezeit beginnt neu, sobald eine andere Seite führt oder die führende unter das Ziel fällt. Die Anzahl der Runden (nächste Karte) gilt in jedem Modus.',
    },
  },
  errors: {
    CANCEL_WINDOW_OVER: 'Zu spät: Die Runde ist gelaufen, dieser Befehl lässt sich nicht mehr zurücknehmen.',
    GUILD_BANNER_LOCKED:
      'Vor kurzem hat ein Mitglied die Gilde verlassen. Die Stufe kann nach einer Runde wieder angehoben werden.',
    EXCHANGE_LIMIT: 'So viel von diesem Rohstoff gibt der Markt in dieser Runde nicht mehr.',
  },
};
