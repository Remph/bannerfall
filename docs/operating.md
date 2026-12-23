# Running a world

The reference for the host of a world on a server: the admin page and the console, feature switches, updates, restoring, logs, your own proxy and ports. To set a world up, follow `docs/hosting.md` step by step first; come here to look things up later.

The commands below are written as `bannerfall-admin …`. On the server that is `docker compose -f compose.prod.yaml exec app bannerfall-admin …` (`bfa …` in `docs/hosting.md`).

## The admin page and the console

The host has two doors, both calling `/api/admin/**`: the `/admin` page (log in as an ADMIN account, tabs Status, Players, World, Events, NPC lords, Suspicious, Cheats, Audit) and the command line `bannerfall-admin`.

**Token.** The command line needs `BANNERFALL_ADMIN_TOKEN` (at least 32 characters, random; the server refuses to start with a shorter one; empty = no command line). Make one with `openssl rand -hex 24` and put it in the server's environment. Five wrong tokens in a minute from one address block token requests from that address for a minute (429); the command line on `localhost` inside the container isn't affected by guessing from outside.

**Command line.** In the container: `docker compose exec app bannerfall-admin` (menu) or with a command; locally `ops/bannerfall-admin` with `BANNERFALL_JAR=server/build/libs/bannerfall.jar` and the same token in the environment (`BANNERFALL_URL` if the server isn't on `http://localhost:8080`).

```
bannerfall-admin status
bannerfall-admin players
bannerfall-admin player Anna reset-password          # prints a new password once
bannerfall-admin player Anna reset-password --password   # asks for one (not shown, not in the history)
bannerfall-admin player Anna role admin --yes
bannerfall-admin player Anna revoke-achievement FIRST_BLOOD --reason "…"   # for good, they can't earn it again
bannerfall-admin world                  # all world settings
bannerfall-admin world set invite-code newcode
bannerfall-admin world open --at "2026-10-17 18:00"   # the opening time; --now, --clear
bannerfall-admin world set victory-mode KEEPS   # DOMINATION (default), KEEPS or NONE
bannerfall-admin world end --at "2026-11-07 20:00"   # end date (Berlin time); --now, --clear; world reopen takes an end back
bannerfall-admin world set solo-mode true   # a world that sleeps while nobody plays, with lords as allies
bannerfall-admin world clock pause     # solo worlds: pause, play, normal, fast2, fast4; without an argument it shows the clock
bannerfall-admin world turn            # worlds in turns: where the round is; stop, go (the timer), run (the turn, now)
bannerfall-admin events failed          # and: events retry <id>
bannerfall-admin npc list               # npc spawn <personality>, npc difficulty NORMAL
bannerfall-admin barbarians spawn 40 52
bannerfall-admin banner list Anna       # banner grant Anna WAR 1 --reason "…", banner revoke <id>
bannerfall-admin broadcast "Restart in 5 minutes"   # a popup for everybody who is playing; chat-say "…" posts in the chat instead
bannerfall-admin audit --limit 20
bannerfall-admin suspicious             # who sent requests the game never sends (last 30 days)
bannerfall-admin player Anna ban --reason "cheating" --days 7   # or --until <instant>; without either: permanent
bannerfall-admin player Anna unban
bannerfall-admin check                  # impossible states in the database (read only)
bannerfall-admin logs --lines 50
bannerfall-admin status --json          # --json on every command
```

Exit codes: 0 ok, 1 the server refused (or can't be reached), 2 wrong usage. Destructive commands ask for the name (or take `--yes`; without a terminal they need it). A short daily look keeps a world healthy: `status`, `events failed`, `check`, `suspicious` and `logs --lines 50`.

**Forgotten password.** `bannerfall-admin player <name> reset-password` (or the Players tab) and tell the player; they can change it under Menu > Change password.

**Cheats.** Off by default. `BANNERFALL_CHEATS_ENABLED=true` turns on `bannerfall-admin cheats …` and the Cheats tab (resources, units, finish orders and movements on any village); without it these answer 404. Status and the command line show "CHEATS ON" while it is set. Every host action is in the audit log (`audit`, Audit tab).

## Feature switches

Some of the bigger features can be switched per world. A new world starts with banners, the paladin, morale and the rising noble price on, and with barbarian walls, unit levels, archers, learning NPC lords and the solo mode off. The guided setup asks for the important ones. What each release switches in a running world is in its release notes (`docs/releases/`, *Heads-up for running worlds*). The rules behind each switch are in `docs/plan/02-game-rules.md` (section in brackets).

| Feature | Setting (`bannerfall-admin world set …`, or the admin page, tab World) | Default |
|---|---|---|
| Barbarian walls (§11) | `barbarian-walls-enabled true`; also `barbarian-wall-start-days`, `barbarian-wall-max-level`, `barbarian-walls-rebuild` | off |
| Unit levels in the Smithy (§5.4) | `unit-levels-enabled true` | off |
| Paladin (§5.5) | `paladin-max-slots 0` turns him off; `paladin-villages-per-slot` | on (4 villages per slot, at most 5) |
| Banners (§21) | `banners-enabled false` turns them off (existing banners are kept, asleep); `banner-drop-factor` (0–3, 0 = no drops) | on |
| Archers (§5.6) | `archers-enabled true` | off |
| Morale (§8.2) | `morale-enabled false` turns it off; `morale-floor` (30–100) | on (floor 30 %) |
| Rising noble price (§5.7) | `noble-price-step` (0–1, 0 = the same price for every noble) | 0.25 |
| Village automation (§25) | `automation-villages` (from a player's N-th village; 0 = none) | from the 3rd village |
| NPC lords learning from players (§11b) | `npc-learning-enabled true` | off |
| Friends start next to their guild (§2) | `guild-start-together false` turns it off | on |
| Blitz: a round for one weekend that rests at night (§33) | the *Blitz* starting point of the guided setup, before the world opens; `rest-start-hour`, `rest-end-hour` (German time) in a running world | off |
| New villages start as a built-up town (§33.4) | `start-level TOWN`, before the world opens | off |
| Turns: everybody plans, then a day passes at once (§35) | `mode TURNS` before the world opens, with `speed 2` and `start-level TOWN`; at any time `turn-pace` (`TABLE` = a timer, `DAILY` = fixed hours), `turn-minutes`, `turn-hours 12,20` (German time), `turn-limit` (0 = none) | off |
| Solo world: sleeps while nobody plays, lords as allies (§28 to §31) | `solo-mode true` (the *Solo* starting point sets it) | off |

**Victory.** How the world is won is set on the admin page (tab World, cards *Victory* and *End of the world*) or with `world set victory-mode`: by default a side (a guild, or a player without one) wins once it holds 60 % of all villages for 48 hours; `KEEPS` places banner keeps around the map centre instead, and `NONE` leaves the end to you. With an end date (`world end --at …`) the most points win then, whatever the victory mode. A world in turns has no end date: there the most points win after `turn-limit` turns. An ended world is frozen and stays readable; `world reopen` takes the end back. The rules are in §22.

**How long a turn takes.** In a world in turns everybody waits while a turn runs. With six lords that is two or three seconds, with thirty lords seven to nine, and thousands of barbarian villages can make it half a minute. For quick turns at a table, keep both numbers small when you set the world up; they are fixed once it is open.

**What the world is doing.** `bannerfall-admin status` says whether the world is open, until when a Blitz rests for the night, and in turns which turn it is and what it waits for.

**Playing a world again.** Every world made since 2.2 has a seed code: the admin page shows it (tab World, *Basics*), and players see it on the end screen once the world has ended. In a new world, enter it on the first page of the guided setup (*I have a seed code*): it brings back the map, the lords and all settings, and you can still change them. Names, players, dates and the luck in battle are not in it. While the world runs, keep the code to yourself: it tells where every lord sits.

## Updates

`ops/bannerfall-update <version>` (`docs/hosting.md`, section 10) does the steps of an update in order and stops at the first one that fails. It checks that the checkout has no local changes, fetches the tags, checks that the release tag is signed by the pinned release key (`ops/bannerfall-verify-tag`, see `docs/hosting.md`, *Signed releases*), pulls the image for exactly that version by the digest the signed tag names (the image `BANNERFALL_IMAGE` names now; `--repo` names another, pulled by its tag; `--build` builds `bannerfall:<version>` on the server instead), checks the tag out, checks that its `compose.prod.yaml` works with your `.env`, takes a backup with `ops/bannerfall-backup`, warns the players with a popup, waits a minute (`--wait <seconds>`, `0` for no warning), sets `BANNERFALL_IMAGE` in `.env`, restarts the app, waits until it is healthy and reports the new version, and runs `bannerfall-admin check`. It shows the plan and asks once first (`--yes` skips the question).

Nothing changes for the players before the backup is done, and stopping it before the restart (Ctrl+C, or a dropped connection) puts the old checkout back. If the new version doesn't come up and ran no database migration, the script puts the old image and checkout back by itself. If it already migrated the database, it stops and prints how to restore the backup it took. Every update logs everybody out (sessions are in memory). `ops/bannerfall-update --help` lists the options.

**Your own image.** To run code you changed, build the image on your PC and push it to a registry (replace `2.2.0` by the version):

```
docker build -t ghcr.io/your-name/bannerfall:2.2.0 --build-arg VERSION=2.2.0 .
docker login ghcr.io          # once, with a GitHub token that may write packages
docker push ghcr.io/your-name/bannerfall:2.2.0
```

`VERSION` is shown by `bannerfall-admin status`. A private package needs `docker login ghcr.io` on the server too. Without a registry: `docker save ghcr.io/your-name/bannerfall:2.2.0 | ssh server docker load`, or build on the server itself (`docs/hosting.md`, section 6).

## Restoring a backup

```
ops/bannerfall-restore backups/bannerfall-2026-10-09-0317.sql.gz
```

It asks you to type `restore`, stops the app, dumps the current database to `backups/pre-restore/` (your way back if you picked the wrong file), **replaces the whole database** with the dump (everything after the backup is lost), and starts the app again. If loading fails, it says so and leaves the app stopped. `--yes` after the file name skips the question. After restoring, check `bannerfall-admin status` and `bannerfall-admin check`.

A backup also moves the world to a new server: install the stack there, copy the dump over, `ops/bannerfall-restore <dump>`. A backup holds the database only; the volume `logs` and the Caddy certificates are not part of it (certificates are fetched again). `ops/bannerfall-update` and `ops/bannerfall-restore` make no off-site copy. Tests: `ops/tests/backup-test.sh`.

## Abuse protection

Everyone logged in can send requests by hand, so the server checks every rule itself. Writes are limited per account (10 per second, bursts of 30; `bannerfall.abuse.write-limit.*` in `application.yml`; beyond it `429`). Requests the web client never sends (another player's ids, impossible numbers, wrong CSRF token) are recorded in the suspicion log (`suspicious`, Suspicious tab, kept 30 days); 20 of them within 10 minutes lock the account for an hour (`bannerfall.abuse.auto-lock.*`, audited as `AUTO_LOCK`, shown in `status`; admins are exempt).

Logins have a limit per address (5 wrong passwords per name and address in a minute, 10 logins per address and minute) and one per account over all addresses: 20 wrong passwords within 30 minutes lock that name's logins until the half hour is over, so guesses spread over many addresses add up too. Players who are logged in are not affected; the lock ends when the half hour is over, or when the host sets a new password (`reset-password`). The same budget covers the password checks on the change-password page.

Reading requests (`GET`) are not limited and nothing caps the WebSocket connections per player: on a server open to strangers, put a rate limit on your proxy. A ban (`ban` / `unban`, Players tab) refuses the login with the reason and the date and ends the account's open sessions and WebSockets at once; its villages stay. `check` (and a nightly job, WARN lines in `server.log`) looks for impossible rows such as negative resources or movements without an event, for armies, build orders and transports whose event was given up (retry it with `events retry`), and for recurring events that are missing (a restart makes them again).

## Logs

The app writes `server.log` and `server.err` into the volume `logs` (rolled daily and at 10 MB, 14 days): `docker compose -f compose.prod.yaml exec app tail -n 100 /app/logs/server.err`, or `bannerfall-admin logs`. The console output is in `docker compose -f compose.prod.yaml logs app`. Docker keeps at most three files of 10 MB of console output per container (`compose.prod.yaml`, `x-logging`), and a new container (every update) starts empty. Caddy keeps no access log, and its own log leaves the visitors' addresses out (`Caddyfile`); the privacy page (`/privacy`) tells players so.

## Another proxy instead of Caddy

For TrueNAS, nginx proxy manager or any proxy you already run: leave `COMPOSE_PROFILES` empty in `.env` (no Caddy) and let your proxy forward the domain to the app's port (`APP_PORT`, default 8461; set `APP_BIND=0.0.0.0` in `.env` if the proxy is another machine or container, and keep the port closed to the internet). In nginx proxy manager turn on *Websockets Support* and set the scheme to `http`.

The game keeps a WebSocket open; server and page send STOMP heartbeats every 10 seconds, so the proxy's default read timeout of 60 seconds never fires on a healthy connection (nothing to add under *Advanced*). The proxy must pass `X-Forwarded-For` and `X-Forwarded-Proto` (nginx proxy manager does) and keep the `Host` header: the app trusts them for the client address, the secure cookie and the WebSocket origin check. Hide `/actuator` from the internet in the proxy (it only holds the health check). The privacy page (`/privacy`) tells players that no access log is kept: switch your proxy's access log off, or tell your players about it yourself.

## Ports

Every port on the host is a setting in `.env` (see `.env.example`): `APP_PORT` (the app, default **8461**, only on `127.0.0.1` unless `APP_BIND` says otherwise), `HTTP_PORT` and `HTTPS_PORT` (Caddy, default 80 and 443). Change the Caddy ports only if a router forwards 80/443 to them: Let's Encrypt has to reach Caddy on 80/443 from the internet. Inside the containers nothing changes (the app listens on 8080, the database on 5432, neither reachable from outside). For development `compose.yaml` takes `DB_PORT` (default 5432) for the database on your PC, and the server reads the same variable.
