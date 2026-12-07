# Architecture

## Runtime flow

1. `src/index.js` loads environment variables and validates the Discord credentials.
2. The entry point normalizes the public `DISCORD_*` names for older feature modules, then loads the shared bot configuration.
3. PostgreSQL is initialized; development can use in-memory fallback storage when PostgreSQL is unavailable.
4. The Discord client is created with the gateway intents and partials required by the current member, message, voice, and interaction features.
5. The command, component, and event loaders discover modules under `src/` and attach them to the client.
6. Music support connects to the configured Lavalink v4 node when enabled.
7. Discord interactions and gateway events route through feature commands, handlers, and services.

## Module boundaries

- `src/commands/`: slash-command definitions and command adapters, grouped by feature.
- `src/handlers/loaders/`: discovery and registration for commands, events, and interactive components.
- `src/events/`: Discord gateway event handlers.
- `src/interactions/`: buttons, select menus, and modal handlers.
- `src/services/`: reusable business logic and integrations.
- `src/utils/database/`: database schemas, migrations, repositories, and compatibility helpers.
- `src/config/`: environment, Discord, database, music, and feature configuration.
- `scripts/`: command deployment and PostgreSQL maintenance tools.

## Persistence

PostgreSQL is the persistent store. The wrapper can fall back to process memory in development; that fallback is temporary and loses data at restart. Production configuration must provide PostgreSQL credentials. Apply schema changes with `npm run migrate` and check the recorded version with `npm run migrate:check`.

Backups use PostgreSQL client tools. Restore requires the explicit `--confirm` flag. The scheduled restore drill uses a temporary database to verify that a dump can be restored.

## Discord permissions and intents

The client enables Guilds, Guild Members, Guild Messages, Message Content, Guild Message Reactions, and Guild Voice States because current features consume those events or message contents. Server Members and Message Content are privileged intents; they must also be enabled in the Discord Developer Portal. Commands should continue to request only the permissions each feature needs.

## Music

The bot uses Riffy with Lavalink v4. Lavalink is a separate process and needs its own host, port, and password. Keep those values in environment variables; do not commit private node credentials.

## Dashboard integration

Wraithlyn Sentinel is a separate project. A future versioned API must authenticate Sentinel server-to-server, verify the requesting Discord user's current guild membership and permissions, validate every request, and expose only supported operations. The dashboard must never receive the Discord bot token or the shared service credential.

## Resource-conscious deployment

Keep gateway intents limited to those needed by enabled features, avoid unnecessary caches, paginate large queries, and bound concurrency for scheduled work. Run the bot on an always-on Node.js 24 host; a developer's desktop is not a production runtime.
