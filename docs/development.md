# Development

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
