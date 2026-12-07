import assert from 'node:assert/strict';
import test from 'node:test';
import { Collection } from 'discord.js';
import { loadCommands } from '../src/handlers/loaders/commandLoader.js';

async function loadWraithlynCommands() {
  const client = { commands: new Collection() };
  await loadCommands(client);
  return client.commands;
}

test('loads Wraithlyn commands within Discord application command limits', async () => {
  const commands = await loadWraithlynCommands();
  assert.ok(commands.size > 0);
  assert.ok(commands.size <= 100, `Discord supports at most 100 top-level commands; found ${commands.size}`);
});

test('every loaded command has serializable Discord data and an execute function', async () => {
  const commands = await loadWraithlynCommands();

  for (const [name, command] of commands) {
    assert.equal(command.data.name, name);
    assert.equal(typeof command.data.toJSON, 'function');
    assert.equal(typeof command.execute, 'function');
    assert.doesNotThrow(() => command.data.toJSON());
  }
});

test('time command includes current-time and Unix timestamp subcommands', async () => {
  const commands = await loadWraithlynCommands();
  const time = commands.get('time').data.toJSON();
  assert.deepEqual(time.options.map(({ name }) => name), ['current', 'unix']);
});
