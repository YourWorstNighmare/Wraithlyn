# Wraithlyn

**A Horizon Forge Studios project for Silverline Network**

Wraithlyn is a modular Discord bot for moderation, community management, utility commands, music, and server automation. The Discord bot and the working web dashboard live in this repository and can run as separate services.

## Requirements

- Node.js 24.x
- A Discord application and bot token
- PostgreSQL for persistent production data
- Lavalink v4 if you want music features

## Local setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and set `DISCORD_TOKEN` and `DISCORD_CLIENT_ID`.
3. In the Discord Developer Portal, enable the **Server Members Intent** and **Message Content Intent** for the bot. Wraithlyn uses these for member events, prefix commands, and message-based features.
4. For development, set `DISCORD_GUILD_ID` to your test server so slash commands appear there immediately.
5. Run `npm run deploy` to register slash commands, then `npm run dev` to start Wraithlyn.

## Web dashboard

The functional dashboard lives in `apps/dashboard` and runs independently from the Discord gateway with `npm run dashboard` (or `npm run dashboard:dev` locally). Set `DASHBOARD_URL`, `DASHBOARD_DISCORD_CLIENT_SECRET`, and a randomly generated `DASHBOARD_SESSION_SECRET` in the dashboard host. Add `${DASHBOARD_URL}/auth/callback` to the Discord application's OAuth2 redirect URLs. The dashboard also needs the bot token and the same PostgreSQL connection settings as Wraithlyn; keep every secret server-side. It requires PostgreSQL and does not use volatile in-memory fallback.

For local development, set `DASHBOARD_URL=http://localhost:3000`, add `http://localhost:3000/auth/callback` to the Discord application's redirect URLs, then run `npm run dashboard`. Sign in with an account that has Manage Server in a server where Wraithlyn is installed.

Do not commit `.env`, bot tokens, database credentials, or other secrets. Use the hosting panel's secret environment-variable settings for deployments.

## Configuration

The full variable list and defaults are in [.env.example](.env.example). The essential settings are:

| Variable | Required | Purpose |
| --- | --- | --- |
| `DISCORD_TOKEN` | Yes | Bot token. |
| `DISCORD_CLIENT_ID` | Yes | Discord application ID. |
| `DISCORD_GUILD_ID` | No | Development server for fast slash-command deployment. Omit to deploy globally. |
| `POSTGRES_URL` | Production | PostgreSQL connection URL. You can use the `POSTGRES_*` fields instead. |
| `LAVALINK_HOST` / `LAVALINK_NODES` | For music | Lavalink server connection details. |
| `OWNER_IDS` | No | Comma-separated Discord user IDs for owner-only controls. |
| `LOG_LEVEL` | No | `debug`, `info`, `warn`, or `error`. |

In development, if PostgreSQL is unavailable Wraithlyn falls back to in-memory storage. That data is lost when the process restarts. Configure PostgreSQL for persistent use; production startup requires PostgreSQL settings.

Music runs through Lavalink v4, which is a separate service. Wraithlyn does not host Lavalink itself. Configure a private or trusted Lavalink node and keep its password out of source control.

## Commands

Slash commands are grouped under `src/commands/`. Current feature areas include moderation, tickets, logging, welcome and verification, giveaways, leveling, economy, music, birthdays, applications, and utilities. Server managers can use `/health` for live gateway, database, and runtime diagnostics. Command modules are discovered by the runtime loader; use `npm run deploy` after adding or changing slash-command definitions.

Wraithlyn's feature direction and the public product research behind it are tracked in [the roadmap](docs/ROADMAP.md) and [feature research](docs/FEATURE_RESEARCH.md).

## Scripts

| Script | Purpose |
| --- | --- |
| `npm start` | Start Wraithlyn. |
| `npm run dev` | Restart Wraithlyn when source files change. |
| `npm run deploy` | Register slash commands with Discord. |
| `npm run migrate` | Create/update the PostgreSQL schema. |
| `npm run migrate:check` | Check the recorded schema version. |
| `npm run migrate:status` | Show the recorded schema version. |
| `npm run migrate:keys` | Normalize legacy database keys. |
| `npm run backup` | Create a PostgreSQL backup. |
| `npm run restore` | Restore a backup after explicit confirmation. |
| `npm run backup:drill` | Verify a backup by restoring it into a temporary database. |
| `npm run lint` | Run ESLint. |
| `npm test` | Run the Node.js test suite. |
| `npm run check` | Run lint and tests. |

Database maintenance scripts require PostgreSQL client tools (`pg_dump`, `pg_restore`, and, for restore, `psql`) on the machine that runs them.

## Project layout

```text
src/
  commands/       Slash commands grouped by feature
  config/         Bot, environment, database, and feature configuration
  events/         Discord gateway event handlers
  handlers/       Command, event, and component loaders
  interactions/   Button, modal, and select-menu handlers
  services/       Reusable business logic
  utils/          Database, validation, logging, and shared helpers
  index.js        Bot entry point
scripts/          Command deployment and database maintenance
tests/            Automated checks
docs/             Architecture and roadmap
.github/workflows/ CI, migration, restore, and container workflows
```

## Deployment notes

- Run Node.js 24 and keep the bot process running on an always-on host.
- Set the Discord and PostgreSQL credentials in the provider's environment settings.
- Run migrations before first production startup and after schema changes.
- Enable the two privileged Discord intents listed in Local setup.
- Keep database backups outside the bot container and test restores regularly.
- Wraithlyn's Docker image is built from the repository's `Dockerfile` and published to GitHub Container Registry on pushes to `main` and version tags.

Wraithlyn belongs to **Silverline Network**, under **Horizon Forge Studios**, and uses a black, white, and silver visual identity.

## Contributing and security

Read [CONTRIBUTING.md](CONTRIBUTING.md) before making changes and [SECURITY.md](SECURITY.md) before reporting a vulnerability.
