import 'dotenv/config';
import { Client, Collection, REST, Routes } from 'discord.js';
import { loadConfig } from '../src/config/env.js';
import { loadCommands } from '../src/handlers/loaders/commandLoader.js';

let config;
try {
  config = loadConfig();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

const client = new Client({ intents: [] });
client.commands = new Collection();

try {
  await loadCommands(client);
  const body = [...client.commands.values()].map((command) => command.data.toJSON());

  if (body.length > 100) {
    throw new Error(`Discord allows at most 100 application commands; found ${body.length}.`);
  }

  const rest = new REST({ version: '10' }).setToken(config.token);
  const route = config.guildId
    ? Routes.applicationGuildCommands(config.clientId, config.guildId)
    : Routes.applicationCommands(config.clientId);

  await rest.put(route, { body });
  console.log(
    `Registered ${body.length} Wraithlyn command(s) ${config.guildId ? `to guild ${config.guildId}` : 'globally'}.`,
  );
} catch (error) {
  console.error('Failed to register Wraithlyn slash commands:', error);
  process.exitCode = 1;
} finally {
  await client.destroy();
}
