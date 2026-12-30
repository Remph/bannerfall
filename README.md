<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-header-dark.svg">
    <img src="docs/images/readme-header-light.svg" alt="Bannerfall: a drawn village behind its palisade, with the sun over the hills by day and a moon and lit windows by night">
  </picture>
</h1>

<p align="center">
  <b>A browser strategy game. Build villages, win over the lords, or take their land.</b><br>
  Alone on your own PC or with friends in a world you host. Free software: no ads, no premium.
</p>

<p align="center">
  <b><a href="#play-alone">Play alone</a></b>
  &nbsp;·&nbsp; <a href="#play-with-friends">Host a world for friends</a>
  &nbsp;·&nbsp; <a href="https://bannerfall.de/en/features/">Everything in the game</a>
  &nbsp;·&nbsp; <a href="https://bannerfall.de/en/guide/">Guide</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-game-dark.webp">
  <img src="docs/images/readme-game-light.webp" alt="The map on a computer in the middle of a war: red lines are attacks, green ones support, and two attacks are on their way to the player. In front of it the village Wulfsburg on a phone">
</picture>

You start with one village. Around it are barbarians worth raiding and lords with plans of their own. Build, recruit, raid and conquer until one side holds the map.

## Lords who remember

The computer's lords play the same game as you, by the same rules, each with a character of its own.

- **Nine characters.** The Robber Knight lives off raids, the Castellan sits behind the highest walls, the Vulture strikes whoever was just weakened.
- **What you do counts.** Send troops when a lord is in trouble and it trusts you. Attack it and it bears a grudge.
- **Win allies.** When you play alone, a lord that trusts you joins your guild, marches on your orders and asks for your help in turn.
- **Beat the court.** In a world of your own, the strongest lord guild races you for the land.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-phone-diplomacy-dark.webp">
    <img src="docs/images/readme-phone-diplomacy-light.webp" alt="The diplomacy page on a phone: the Raven Court is ahead of your guild in the race for the land, and an allied lord trusts you with +72" width="30%">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-phone-rally-dark.webp">
    <img src="docs/images/readme-phone-rally-light.webp" alt="The rally point on a phone: an attack from a hostile lord arrives in three hours, and your support for an ally is on its way" width="30%">
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-phone-report-dark.webp">
    <img src="docs/images/readme-phone-report-light.webp" alt="A battle report on a phone: a victory, with the troops sent, lost and left" width="30%">
  </picture>
</p>

## Wars worth planning

- **See every march.** Attacks and support are lines on the map, with the time they land.
- **Land together.** Send a wave of up to five attacks at once, the nobles right behind the rams.
- **Know before you go.** The attack simulator uses the real battle code, and [all rules and numbers](docs/plan/02-game-rules.md) are open.
- **Carry a banner.** Win banners in battle, fuse them, and send your paladin out with a standard.
- **Sleep at night.** From the third one on, villages build by your plan, and your phone can wake you when an attack comes.

## Every world ends with a story

A world is won by land, by banner keeps or by points on an end date. Then the chronicle replays it: who held what, day by day, and the moments that turned it.

<picture>
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/images/readme-chronicle-dark-still.webp">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/readme-chronicle-light-still.webp">
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-chronicle-dark.webp">
  <img src="docs/images/readme-chronicle-light.webp" alt="The chronicle of an ended world, playing day by day: the guild of the player grows from two villages to 26 and overtakes the Raven Court, with the turning points listed beside the map">
</picture>

## Play alone

You need [Docker](https://docs.docker.com/get-docker/) (Docker Desktop on Windows and macOS). On Windows, run the commands in WSL or Git Bash.

```sh
git clone https://github.com/Remph/bannerfall.git
cd bannerfall
ops/bannerfall-solo
```

The first start builds the game, which takes a few minutes, and prints a setup link. Then:

1. Open <http://localhost:8461> and register with the invite code `change-me`.
2. Open the setup link in the same browser and pick **Solo**: you against eight lords.
3. Go through the steps and press **Finish setup**. Your village appears when the world opens.

The world sleeps while you are away and goes on when you come back. [Playing alone](docs/solo.md) has the rest: stop, update, back up, speed up.

## Play with friends

One of you runs the world on a small server with a domain, and everybody plays in the browser, on a phone or a computer. The server only needs Docker.

Only one weekend? A **Blitz** world is fast, starts with built-up towns, rests at night and ends on time.

No time to keep up? In **turn mode** everybody plans in peace, then a whole day of the game passes at once: an evening at one table, or a few weeks with two turns a day.

Liked a world? Its **seed code** brings back the same map, lords and settings.

- [Host your own world](docs/hosting.md): step by step, from DNS to nightly backups.
- [Running a world](docs/operating.md): the admin page and console, feature switches, updates, other proxies.

## Good to know

- **Phones first.** Made for touch, and just as good on a wide screen. In English and German.
- **Your look.** Day, night or black for OLED, in five colour themes.
- **Your rules.** A guided setup for each world, and switches for archers, morale, night bonus and more.

## Use of AI

Most of the code was written with an LLM (Claude). I decide what gets built, read and review the source, test the game on my own devices and can change the code myself.

The assets are made by humans: icons, drawings and fonts come from the artists named in the [credits](#license-and-credits) or from me. Many are adapted in code, for example recoloured, outlined, put together anew with a few plain shapes added, or animated, but none are AI-generated.

## Development

A Spring Boot server (Java 25, PostgreSQL) and a React client (TypeScript, Vite). [Development](docs/development.md) has the setup, the checks and where things are.

Found a bug or have an idea? [Open an issue](https://github.com/Remph/bannerfall/issues). Pull requests are not accepted: this repository gets one commit per release, and the next one would overwrite them.

## License and credits

Not affiliated with any existing game. Own name, own numbers, own map.

Bannerfall is free software under the [GNU Affero General Public License](LICENSE), version 3 or (at your option) any later version (`AGPL-3.0-or-later`). If you run a modified version of the server for other players, the AGPL requires you to offer them its source code.

The name "Bannerfall" and the bannerfall.de domain are not covered by the license. Neither is the logo of the developer, Remph, a moon with a flame (`remph-logo-for-light.svg` and `logo-for-dark.svg` in `web/src/pages/about/`): you may pass it on unchanged as part of Bannerfall, for anything else please ask. Third-party dependencies and the bundled web fonts (OFL) keep their own licenses.

The plain signs (arrows, close, settings …) in `web/src/components/plainSigns.ts` and a few signs on the map (`web/src/pages/map/markerDrawings.ts`) are from [Feather](https://feathericons.com) by Cole Bemis, under the [MIT licence](https://github.com/feathericons/feather/blob/v4.29.2/LICENSE). The hills at the horizon, in the game (`web/src/layout/Hills.tsx`), on the login pages and in the header picture above, are from Background Elements Remastered by [Kenney](https://www.kenney.nl), under [CC0](https://creativecommons.org/publicdomain/zero/1.0/), recoloured and flattened. The rises round the village in both pictures are the map's low hill by Skoll, from the same site and under the same license as the medieval icons.

The medieval icons in `web/src/components/medievalIcons.ts` are from [game-icons.net](https://game-icons.net), by Lorc, Delapouite, Skoll, HeavenlyDog, Cathelineau and DarkZaitzev, under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). They are drawn unchanged except for their colour and a slightly cropped frame; each line of that file names the original icon and its artist. The game's banner (the logo, the app icons, the Rally Point in `web/src/pages/village/scene/rallyShapes.ts` and the header picture above) is made from `knight-banner`, `level-end-flag` and `stakes-fence` by Delapouite, from the same site under the same license; it was changed: taken apart, put together anew, coloured and outlined. The buildings and the palisade of the village picture (`buildingParts.ts` and `palisade.ts` in `web/src/pages/village/scene/`), which also stand in the header picture, are made the same way from drawings by Delapouite, Lorc, HeavenlyDog and Caro Asercion, from the same site under the same license; a comment on each part names the original and its artist. So are the villages, keeps, hills, mountains and river waves of the map (`web/src/pages/map/mapParts.ts`), by Delapouite, Lorc and Skoll, the war banners (`web/src/components/bannerParts.ts`), by Delapouite with symbols by Lorc, Delapouite, Skoll and HeavenlyDog, and the symbols on the achievement badges (`web/src/components/badgeParts.ts`), by Lorc, Delapouite and Skoll. The trees, bushes and fences (`plantParts.ts`) and the clouds of the header picture are from Background Elements Remastered by [Kenney](https://www.kenney.nl), under [CC0](https://creativecommons.org/publicdomain/zero/1.0/), recoloured and outlined. The game credits all of them on its About page.

The fonts are Bricolage Grotesque by Mathieu Triay (the game's font, also the name in the header picture) and Almendra by Ana Sanfelippo (the titles of the stitched theme), both under the [SIL Open Font License 1.1](https://openfontlicense.org).
