import "dotenv/config";

const required = ["DISCORD_TOKEN", "DISCORD_CLIENT_ID"];

export function loadConfig(env = process.env) {
  const missing = required.filter((key) => !env[key]?.trim());

  if (missing.length > 0) {
    throw new Error(`Missing required environment variable(s): ${missing.join(", ")}. Copy .env.example to .env and configure it.`);
  }

  const logLevel = (env.LOG_LEVEL || "info").toLowerCase();
  const allowedLogLevels = ["debug", "info", "warn", "error"];

  if (!allowedLogLevels.includes(logLevel)) {
    throw new Error(`LOG_LEVEL must be one of: ${allowedLogLevels.join(", ")}.`);
  }

  return Object.freeze({
    token: env.DISCORD_TOKEN.trim(),
    clientId: env.DISCORD_CLIENT_ID.trim(),
    guildId: env.DISCORD_GUILD_ID?.trim() || null,
    nodeEnv: env.NODE_ENV?.trim() || "development",
    logLevel,
  });
}
