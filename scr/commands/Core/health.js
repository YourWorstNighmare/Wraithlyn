import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { db } from '../../utils/database/wrapper.js';
import { createEmbed } from '../../utils/embeds.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { logger } from '../../utils/logger.js';

const DATABASE_CHECK_TIMEOUT_MS = 2_000;

function formatBytes(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function checkDatabase() {
  if (!db.initialized) return { status: 'not initialized', healthy: false };
  if (db.isDegraded()) return { status: 'degraded (memory fallback)', healthy: false };

  const pool = db.db?.pool;
  if (!pool || !db.isAvailable()) return { status: 'unavailable', healthy: false };

  let timeout;
  try {
    await Promise.race([
      pool.query({ text: 'SELECT 1', query_timeout: DATABASE_CHECK_TIMEOUT_MS }),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Database health check timed out')), DATABASE_CHECK_TIMEOUT_MS);
        timeout.unref?.();
      }),
    ]);
    return { status: 'connected', healthy: true };
  } catch (error) {
    logger.warn('Database health check failed:', error.message);
    return { status: 'unhealthy (probe failed)', healthy: false };
  } finally {
    clearTimeout(timeout);
  }
}

export default {
  data: new SlashCommandBuilder()
    .setName('health')
    .setDescription('Check Wraithlyn service and runtime health')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction) {
    if (!await InteractionHelper.safeDefer(interaction)) return;

    try {
      const database = await checkDatabase();
      const memory = process.memoryUsage();
      const heartbeat = Math.round(interaction.client.ws.ping);
      const healthy = database.healthy && heartbeat >= 0;
      const embed = createEmbed({
        title: 'Wraithlyn Service Health',
        description: healthy ? 'All checked services are responding.' : 'One or more checks need attention.',
        color: healthy ? 'success' : 'warning',
        fields: [
          { name: 'Status', value: healthy ? 'Healthy' : 'Degraded', inline: true },
          { name: 'Gateway heartbeat', value: `${heartbeat} ms`, inline: true },
          { name: 'Database', value: database.status, inline: true },
          { name: 'Guilds', value: String(interaction.client.guilds.cache.size), inline: true },
          { name: 'Heap', value: `${formatBytes(memory.heapUsed)} / ${formatBytes(memory.heapTotal)}`, inline: true },
          { name: 'Process memory', value: formatBytes(memory.rss), inline: true },
          { name: 'Runtime', value: `${process.version} · ${process.platform}/${process.arch}`, inline: true },
          { name: 'Uptime', value: `${Math.floor(process.uptime() / 60)} minutes`, inline: true },
        ],
      });

      await InteractionHelper.safeEditReply(interaction, { embeds: [embed] });
    } catch (error) {
      logger.error('Health command error:', error);
      await InteractionHelper.safeEditReply(interaction, {
        embeds: [createEmbed({ title: 'Health check failed', description: 'Wraithlyn could not complete its health checks.', color: 'error' })],
      });
    }
  },
};
