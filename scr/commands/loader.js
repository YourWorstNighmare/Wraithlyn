import { readdir } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const commandsRoot = dirname(fileURLToPath(import.meta.url));

async function getCommandFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (entry.name.startsWith("_")) continue;
    const fullPath = join(directory, entry.name);

    if (entry.isDirectory()) {
      if (entry.name === "modules") continue;
      files.push(...await getCommandFiles(fullPath));
    } else if (
      extname(entry.name) === ".js"
      && entry.name !== "loader.js"
      && entry.name !== "unixtime.js"
      && !(entry.name === "server.js" && directory.endsWith(`${join("info")}`))
    ) {
      files.push(fullPath);
    }
  }

  return files.sort();
}

export async function loadCommands() {
  const commandFiles = await getCommandFiles(commandsRoot);
  const commands = new Map();

  for (const file of commandFiles) {
    const imported = await import(pathToFileURL(file).href);
    const module = imported.default || imported;

    if (!module.data || (typeof module.execute !== "function" && typeof imported.execute !== "function")) {
      throw new Error(`Invalid command module: ${file}`);
    }

    const command = {
      data: module.data,
      execute: module.execute || imported.execute,
    };

    const name = command.data.name;
    if (commands.has(name)) {
      throw new Error(`Duplicate command name: ${name}`);
    }

    commands.set(name, command);
  }

  return commands;
}
