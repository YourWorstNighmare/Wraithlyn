import {
    ChannelType,
    EmbedBuilder,
    PermissionFlagsBits,
    SlashCommandBuilder,
} from 'discord.js';
import { getGuildConfig, updateGuildConfig } from '../../services/config/guildConfig.js';
import { replyUserError, ErrorTypes } from '../../utils/errorHandler.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';

const PLATFORMS = [
    { name: 'YouTube', value: 'youtube' },
    { name: 'Twitch', value: 'twitch' },
    { name: 'TikTok', value: 'tiktok' },
    { name: 'Instagram', value: 'instagram' },
    { name: 'X', value: 'x' },
    { name: 'Reddit', value: 'reddit' },
    { name: 'Kick', value: 'kick' },
];
const MAX_ALERTS_PER_GUILD = 10;

function buildSearchUrl(platform, query) {
    const q = encodeURIComponent(query.trim());
    const urls = {
        youtube: `https://www.youtube.com/results?search_query=${q}`,
        twitch: `https://www.twitch.tv/search?term=${q}`,
        tiktok: `https://www.tiktok.com/search?q=${q}`,
        instagram: `https://www.instagram.com/explore/search/keyword/?q=${q}`,
        x: `https://x.com/search?q=${q}`,
        reddit: `https://www.reddit.com/search/?q=${q}`,
        kick: `https://kick.com/search?query=${q}`,
    };
    return urls[platform];
}

function cleanXml(value = '') {
    return value
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .trim();
}

export default {
    data: new SlashCommandBuilder()
        .setName('social')
        .setDescription('Search social platforms and manage creator alerts')
        .addSubcommand((sub) => sub
            .setName('lookup')
            .setDescription('Create a direct search on a social platform')
            .addStringOption((option) => option.setName('platform').setDescription('Platform to search').setRequired(true).addChoices(...PLATFORMS))
            .addStringOption((option) => option.setName('query').setDescription('Name, topic, or search phrase').setRequired(true).setMaxLength(150)))
        .addSubcommandGroup((group) => group
            .setName('alert')
            .setDescription('Manage YouTube channel upload alerts')
            .addSubcommand((sub) => sub
                .setName('add')
                .setDescription('Post new YouTube uploads in a channel')
                .addStringOption((option) => option.setName('channel_id').setDescription('YouTube channel ID (starts with UC)').setRequired(true).setMaxLength(24))
                .addChannelOption((option) => option.setName('destination').setDescription('Discord channel for upload alerts').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
            .addSubcommand((sub) => sub.setName('list').setDescription('List configured YouTube upload alerts'))
            .addSubcommand((sub) => sub
                .setName('remove')
                .setDescription('Remove a YouTube upload alert')
                .addStringOption((option) => option.setName('channel_id').setDescription('YouTube channel ID to stop following').setRequired(true).setMaxLength(24))))
        .setDefaultMemberPermissions(PermissionFlagsBits.SendMessages),

    category: 'utility',
    abuseProtection: { maxAttempts: 8, windowMs: 60_000 },

    async execute(interaction) {
        const group = interaction.options.getSubcommandGroup(false);
        const subcommand = interaction.options.getSubcommand();

        if (!group && subcommand === 'lookup') {
            const platform = interaction.options.getString('platform');
            const query = interaction.options.getString('query');
            const url = buildSearchUrl(platform, query);
            const platformName = PLATFORMS.find((item) => item.value === platform)?.name ?? 'Social';
            const embed = new EmbedBuilder()
                .setColor(0x5865f2)
                .setTitle(`${platformName} search`)
                .setDescription(`[Search for “${query.replace(/[\[\]<>]/g, '')}”](${url})`)
                .setFooter({ text: 'Opens the platform’s public search page.' });
            return InteractionHelper.safeReply(interaction, { embeds: [embed], ephemeral: true });
        }

        if (!group || group !== 'alert') {
            return replyUserError(interaction, { type: ErrorTypes.VALIDATION, message: 'Unknown social action.' });
        }
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
            return replyUserError(interaction, { type: ErrorTypes.PERMISSION, message: 'You need **Manage Server** to configure social alerts.' });
        }

        const client = interaction.client;
        const guildId = interaction.guildId;
        const channelId = interaction.options.getString('channel_id');
        const channelIdValid = /^UC[\w-]{22}$/.test(channelId ?? '');
        const config = await getGuildConfig(client, guildId);
        const alerts = Array.isArray(config.socialAlerts) ? config.socialAlerts : [];

        if (subcommand === 'add') {
            if (!channelIdValid) {
                return replyUserError(interaction, { type: ErrorTypes.VALIDATION, message: 'That does not look like a YouTube channel ID. It should start with `UC` and contain 24 characters.' });
            }
            if (alerts.some((alert) => alert.sourceId === channelId)) {
                return replyUserError(interaction, { type: ErrorTypes.VALIDATION, message: 'That YouTube channel is already configured here. Use `/social alert remove` first to change its destination.' });
            }
            if (alerts.length >= MAX_ALERTS_PER_GUILD) {
                return replyUserError(interaction, { type: ErrorTypes.VALIDATION, message: `This server has reached its limit of ${MAX_ALERTS_PER_GUILD} social alerts.` });
            }

            const destination = interaction.options.getChannel('destination');
            const botPermissions = destination.permissionsFor(interaction.guild.members.me);
            if (!botPermissions?.has([
                PermissionFlagsBits.ViewChannel,
                PermissionFlagsBits.SendMessages,
                PermissionFlagsBits.EmbedLinks,
            ])) {
                return replyUserError(interaction, { type: ErrorTypes.PERMISSION, message: `I need View Channel, Send Messages, and Embed Links in ${destination}.` });
            }

            alerts.push({ sourceId: channelId, destinationId: destination.id, lastItemId: null });
            await updateGuildConfig(client, guildId, { socialAlerts: alerts });
            return InteractionHelper.safeReply(interaction, {
                content: `YouTube uploads from channel \`${channelId}\` will be posted in ${destination}. The first check records the current upload so old videos are not announced.`,
                ephemeral: true,
            });
        }

        if (subcommand === 'list') {
            const description = alerts.length
                ? alerts.map((alert) => `• YouTube \`${alert.sourceId}\` → <#${alert.destinationId}>`).join('\n')
                : 'No social alerts are configured.';
            return InteractionHelper.safeReply(interaction, { embeds: [new EmbedBuilder().setColor(0x5865f2).setTitle('Social alerts').setDescription(description)], ephemeral: true });
        }

        if (subcommand === 'remove') {
            if (!channelIdValid) {
                return replyUserError(interaction, { type: ErrorTypes.VALIDATION, message: 'Enter a valid YouTube channel ID to remove.' });
            }
            const nextAlerts = alerts.filter((alert) => alert.sourceId !== channelId);
            if (nextAlerts.length === alerts.length) {
                return replyUserError(interaction, { type: ErrorTypes.VALIDATION, message: 'That YouTube channel does not have an alert configured.' });
            }
            await updateGuildConfig(client, guildId, { socialAlerts: nextAlerts });
            return InteractionHelper.safeReply(interaction, { content: `Removed the alert for \`${channelId}\`.`, ephemeral: true });
        }

        return replyUserError(interaction, { type: ErrorTypes.VALIDATION, message: 'Unknown social alert action.' });
    },
};

export async function pollSocialAlerts(client) {
    for (const guild of client.guilds.cache.values()) {
        let config;
        try {
            config = await getGuildConfig(client, guild.id);
        } catch {
            continue;
        }

        const alerts = Array.isArray(config.socialAlerts) ? config.socialAlerts : [];
        let changed = false;
        for (const alert of alerts) {
            try {
                const response = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(alert.sourceId)}`, {
                    headers: { 'user-agent': 'Wraithlyn social alerts/1.0' },
                    signal: AbortSignal.timeout(10_000),
                });
                if (!response.ok) continue;
                const xml = await response.text();
                const entry = xml.match(/<entry(?:\s[^>]*)?>([\s\S]*?)<\/entry>/i)?.[1];
                if (!entry) continue;
                const id = cleanXml(entry.match(/<yt:videoId>([\s\S]*?)<\/yt:videoId>/i)?.[1] ?? '');
                const title = cleanXml(entry.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? 'New YouTube upload');
                const author = cleanXml(entry.match(/<name>([\s\S]*?)<\/name>/i)?.[1] ?? 'YouTube creator');
                if (!id) continue;
                if (!alert.lastItemId) {
                    alert.lastItemId = id;
                    changed = true;
                    continue;
                }
                if (alert.lastItemId === id) continue;

                const destination = guild.channels.cache.get(alert.destinationId);
                if (!destination?.isTextBased()) continue;
                await destination.send({
                    embeds: [new EmbedBuilder()
                        .setColor(0xff0000)
                        .setAuthor({ name: author.slice(0, 256) })
                        .setTitle(title.slice(0, 256))
                        .setURL(`https://www.youtube.com/watch?v=${encodeURIComponent(id)}`)
                        .setDescription('A new video is available.')
                        .setTimestamp()],
                    allowedMentions: { parse: [] },
                });
                alert.lastItemId = id;
                changed = true;
            } catch {
                // One unavailable feed must not stop alerts for the remaining guilds.
            }
        }

        if (changed) {
            try {
                await updateGuildConfig(client, guild.id, { socialAlerts: alerts });
            } catch {
                // Keep polling other guilds if a write fails.
            }
        }
    }
}

let pollTimer;
export function startSocialAlertPolling(client) {
    if (pollTimer) clearInterval(pollTimer);
    void pollSocialAlerts(client);
    pollTimer = setInterval(() => void pollSocialAlerts(client), 5 * 60 * 1000);
    pollTimer.unref?.();
}
