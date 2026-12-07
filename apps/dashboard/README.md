# Wraithlyn dashboard

The dashboard is a small Node.js web service with an interactive browser UI. It runs as a separate process from the Discord gateway. The UI is served by the Node service; the API handles Discord OAuth, guild authorization, channel permission checks, and PostgreSQL reads/writes.

## Run locally

1. Install the repository dependencies with `npm install`.
2. Set `DASHBOARD_URL=http://localhost:3000`, `DASHBOARD_PORT=3000`, `DASHBOARD_DISCORD_CLIENT_SECRET`, and a random `DASHBOARD_SESSION_SECRET` of at least 32 characters.
3. Add `http://localhost:3000/auth/callback` to the Discord application's OAuth2 redirect URLs.
4. Set the bot token and PostgreSQL connection variables used by the bot.
5. Run `npm run dashboard` and open `http://localhost:3000`.

Sign-in requests only `identify` and `guilds`. The server filters the user's guilds to servers where they have Manage Server and Wraithlyn has a saved database record. Settings write to the existing `guilds.config` and `welcome_configs.config` JSONB fields. The browser never receives bot tokens, OAuth tokens, or database credentials.

## Run on a Node host

Run `npm run dashboard` as the service startup command. The service listens on the host's `PORT` or `SERVER_PORT` and binds to `0.0.0.0`. Configure `DASHBOARD_URL` as the public HTTPS URL, then add `${DASHBOARD_URL}/auth/callback` as an OAuth2 redirect in Discord. Set secrets in the host's environment panel. Use the same PostgreSQL database as the bot; the dashboard refuses to use in-memory fallback.

Wispbyte currently advertises free hosting for websites/backends, Node.js runtimes, and PostgreSQL, but its free compute is limited. A dashboard plus PostgreSQL and Lavalink on one 512 MB free server is not a reliable production layout. Keep each process on the existing free host that supports it, and confirm public database connectivity before connecting services across providers.
