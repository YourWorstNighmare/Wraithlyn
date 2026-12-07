import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../src/config/env.js";

const validEnv = {
  DISCORD_TOKEN: "test-token",
  DISCORD_CLIENT_ID: "123456789",
  NODE_ENV: "test",
  LOG_LEVEL: "debug",
};

test("loadConfig returns normalized configuration", () => {
  const config = loadConfig(validEnv);
  assert.equal(config.token, "test-token");
  assert.equal(config.clientId, "123456789");
  assert.equal(config.guildId, null);
  assert.equal(config.logLevel, "debug");
  assert.equal(config.nodeEnv, "test");
  assert.equal(Object.isFrozen(config), true);
});

test("loadConfig reports missing required variables", () => {
  assert.throws(
    () => loadConfig({}),
    /DISCORD_TOKEN, DISCORD_CLIENT_ID/,
  );
});

test("loadConfig rejects unsupported log levels", () => {
  assert.throws(
    () => loadConfig({ ...validEnv, LOG_LEVEL: "verbose" }),
    /LOG_LEVEL must be one of/,
  );
});
