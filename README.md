<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-header-dark.png">
    <img src="docs/images/readme-header-light.png" alt="Bannerfall" width="480">
  </picture>
</h1>

<p align="center"><b>A browser strategy game: build villages, raise armies, win over the lords or take their land.</b><br>
Play it alone on your own PC, or host a world for your friends. Free software, in English and German, made for phones first.</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme-map-dark.png">
  <img src="docs/images/readme-map-light.png" alt="The map on a desktop by day: the player's villages, NPC lords and barbarian villages among hills, woods and a river, an ally's request for help above it and the overview map beside it">
</picture>

Bannerfall is a strategy game in the style of the classic "villages, troops, attacks" browser games. You start with one village, build it up, train troops, raid barbarians and fight computer-controlled NPC lords or your friends until one side holds the map.

## Play alone

You need [Docker](https://docs.docker.com/get-docker/) (Docker Desktop on Windows and macOS). On Windows, run the commands in WSL or Git Bash.

```
git clone https://github.com/Remph/bannerfall.git
cd bannerfall
ops/bannerfall-solo
```

The first start builds the game, which takes a few minutes, and prints a setup link. Then:

1. Open <http://localhost:8461> and register with the invite code `change-me`.
2. Open the setup link in the same browser and pick **Solo**: you against eight NPC lords. It also replaces the invite code, so nobody else can register.
3. Go through the steps and press *Finish setup*. Your village appears at the opening time you set, or at once with *Open the world now* on the admin page.

The game only listens on your own computer. When you close it, the world falls asleep after about two minutes and goes on where it stopped when you come back. As the host you can also pause it or let it run two or four times as fast.

| Command | What it does |
|---|---|
| `ops/bannerfall-solo` | Start the game (again) |
| `ops/bannerfall-solo stop` | Stop it; the world sleeps until the next start |
| `ops/bannerfall-solo update` | Save a backup, rebuild and restart, for example after `git pull` |
| `ops/bannerfall-solo backup` | Save the world to `backups/` |
| `ops/bannerfall-solo restore <file>` | Put a saved world back |
| `ops/bannerfall-solo reset` | Delete the world and start afresh |
| `ops/bannerfall-solo admin …` | The host console, for example `admin world clock pause` |

## Play with friends

One of you runs the world on a small server with a domain; everybody plays in the browser, on the phone or the computer. The server needs Docker and nothing else: the game, its database and Caddy for HTTPS come as containers. `docs/hosting.md` walks you through it step by step, from DNS to backups and updates. `docs/operating.md` is the reference for running a world: the admin console, feature switches, logs, and how to put the game behind a proxy you already run (TrueNAS, nginx proxy manager).

<p align="center">
  <img src="docs/images/readme-phone-village.png" alt="A village on a phone by day: the drawn village with every building and its level, and an ally's request for resources under the sky" width="260">
  &nbsp;
  <img src="docs/images/readme-phone-diplomacy.png" alt="The diplomacy page on a phone: the Raven Court and its race for the land against your guild, and an allied lord with its trust" width="260">
  &nbsp;
  <img src="docs/images/readme-phone-chronicle.png" alt="The chronicle of an ended world on a phone: a lord joining as an ally, a help request answered in time and the villages that changed hands, day by day" width="260">
</p>

## What is in the game

- **Villages:** sixteen buildings in a drawn village, wood, clay and iron, a market and trade between players, and build plans that run by themselves from the third village on.
- **Battle:** thirteen units from spearmen to nobles and the paladin; attacks, supports, scouting, attack trains, walls, loot, luck and morale; conquest with nobles; banners won in battle.
- **NPC lords:** computer players that play the same game in nine characters, from the Robber Knight to the Vulture. Every lord remembers what you do to it.
- **Playing alone:** win a lord's trust and it joins your guild, takes your orders from the map and asks you for help in turn. The strongest lord guild becomes the court and races you for the map.
- **The world:** a drawn map with terrain and an overview map, barbarian villages, victory by holding most of the land, by banner keeps or by points on an end date. An ended world tells its story in a chronicle.
- **Together:** guilds with their own chat, a world chat and private messages, rankings, statistics, achievements and push notifications.
- **Look:** the page is the land your village stands on, the header the sky above it, by day and by night; five colour themes and Black for OLED screens.
- **For the host:** a guided world setup, an admin page and console, signed releases, nightly backups with an optional encrypted copy elsewhere, updates in one command and several worlds on one server.

<picture>
  <img src="docs/images/readme-chronicle.png" alt="The chronicle of an ended world on a desktop: the replay map of who held what beside the turning points, day by day">
</picture>

The rules and all numbers are in `docs/plan/02-game-rules.md`.

Not affiliated with any existing game. Own name, own numbers, own village picture and map; the medieval icons are credited below.

## Development

The server is a Spring Boot app (`server/`, Java 25, PostgreSQL), the client a React app (`web/`, TypeScript, Vite). You need JDK 25, Docker and Node 24 with pnpm. Start both, each in its own terminal:

```
cd server && ./gradlew bootRun       # the API on http://localhost:8080, starts the database from compose.yaml
cd web && pnpm install && pnpm dev   # the game on http://localhost:5173
```

Register in the game, then make yourself admin and log in again:

```
docker compose exec db psql -U bannerfall -c "update account set role = 'ADMIN' where username = 'YourName'"
```

Checks: `./gradlew check` in `server/` (needs Docker), and `pnpm test`, `pnpm build`, `pnpm format:check`, `pnpm lint` and `pnpm check:api` in `web/`. After changing REST endpoints, run `./gradlew test --tests '*OpenApiSnapshotTest' -PupdateOpenApi` in `server/`, then `pnpm gen:api` in `web/`.

| Folder | What |
|---|---|
| `server/`, `web/` | The game: Spring Boot server and React client |
| `docs/` | The game rules (`plan/02-game-rules.md`), the hosting guide and reference, release notes, README images |
| `ops/` | The scripts for players and hosts: solo, admin console, backup, restore, update |
| `edge/` | The shared Caddy for several worlds on one server |
| `compose*.yaml`, `Dockerfile`, `Caddyfile` | Development database, solo, production image and stack |

## Releases and issues

Releases are published to <https://github.com/Remph/bannerfall>, one commit per release with its tag. Bug reports and ideas are welcome as issues there. Pull requests are not accepted, because the next release would overwrite them; describe the change in an issue instead.

## License

Bannerfall is free software under the [GNU Affero General Public License](LICENSE), version 3 or (at your option) any later version (`AGPL-3.0-or-later`). If you run a modified version of the server for other players, the AGPL requires you to offer them its source code.

The name "Bannerfall" and the bannerfall.de domain are not covered by the license. Third-party dependencies and the bundled web fonts (OFL) keep their own licenses.

The medieval icons in `web/src/components/medievalIcons.ts` are from [game-icons.net](https://game-icons.net), by Lorc, Delapouite, Skoll, HeavenlyDog, Cathelineau and DarkZaitzev, under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). They are drawn unchanged except for their colour and a slightly cropped frame; each line of that file names the original icon and its artist. The game credits them on its About page.
