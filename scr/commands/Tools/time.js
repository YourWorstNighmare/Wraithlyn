import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { successEmbed } from '../../utils/embeds.js';
import { logger } from '../../utils/logger.js';
import { replyUserError, ErrorTypes } from '../../utils/errorHandler.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
export default {
    data: new SlashCommandBuilder()
        .setName('time')
        .setDescription('Get the current time in different timezones')
        .addSubcommand(subcommand =>
            subcommand
                .setName('current')
                .setDescription('Show the current time in a timezone')
                .addStringOption(option =>
                    option.setName('timezone')
                        .setDescription('Timezone (e.g., UTC, America/New_York)')
                        .setRequired(false)
                )
        )
        .addSubcommand(subcommand =>
            subcommand
                .setName('unix')
                .setDescription('Show the current Unix timestamp')
        ),

    async execute(interaction) {
        await InteractionHelper.safeExecute(
            interaction,
            async () => {
                const subcommand = interaction.options.getSubcommand(false) || 'current';
                const now = new Date();
                const unixTimestamp = Math.floor(now.getTime() / 1000);

                if (subcommand === 'unix') {
                    const embed = successEmbed(
                        'Current Unix Timestamp',
                        `**Seconds since Unix Epoch:** \`${unixTimestamp}\`\n**Milliseconds since Unix Epoch:** \`${now.getTime()}\`\n\n**Human-readable (UTC):** ${now.toUTCString()}\n**ISO String:** ${now.toISOString()}`
                    );
                    await InteractionHelper.safeEditReply(interaction, { embeds: [embed] });
                    return;
                }

                const timezone = interaction.options.getString('timezone') || 'UTC';

                let timeString;
                try {
                    timeString = new Date().toLocaleString('en-US', {
                        timeZone: timezone,
                        weekday: 'long',
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                        timeZoneName: 'short'
                    });
                } catch (error) {
                    logger.warn(`Invalid timezone requested: ${timezone}`);
                    await replyUserError(interaction, {
                        type: ErrorTypes.VALIDATION,
                        message: 'Invalid timezone. Please use a valid timezone identifier (e.g., UTC, America/New_York, Europe/London)',
                    });
                    return;
                }

                const embed = successEmbed(
                    '🕒 Current Time',
                    `**${timezone}:** ${timeString}\n` +
                    `**Unix Timestamp:** \`${unixTimestamp}\`\n` +
                    `**ISO String:** \`${now.toISOString()}\``
                );

                await InteractionHelper.safeEditReply(interaction, { embeds: [embed] });
            },
            'Failed to get current time. Please try again.',
            {
                autoDefer: true,
                deferOptions: { flags: MessageFlags.Ephemeral }
            }
        );
    },
};
