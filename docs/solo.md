# Playing alone

`ops/bannerfall-solo` runs a world for one player on your own computer. The [README](../README.md#play-alone) has the three steps to start; this page is for afterwards.

The game only listens on your own computer, at <http://localhost:8461>. When you close it, the world falls asleep after about two minutes and goes on where it stopped when you come back. As the host you can also pause it or let it run two or four times as fast.

| Command | What it does |
|---|---|
| `ops/bannerfall-solo` | Start the game (again) |
| `ops/bannerfall-solo stop` | Stop it; the world sleeps until the next start |
| `ops/bannerfall-solo update` | Save a backup, rebuild and restart, for example after `git pull` |
| `ops/bannerfall-solo backup` | Save the world to `backups/` |
| `ops/bannerfall-solo restore <file>` | Put a saved world back |
| `ops/bannerfall-solo reset` | Delete the world and start afresh |
| `ops/bannerfall-solo admin …` | The host console, for example `admin world clock pause` |

On Windows, run the commands in WSL or Git Bash. The secrets are in `.env.solo`, the backups in `backups/`, and the world itself in the Docker volume `bannerfall-solo_pgdata`, which only `reset` deletes.

The admin page and the host console work as in any other world: see [Running a world](operating.md).
