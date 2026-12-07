import { EmbedBuilder, SlashCommandBuilder } from "discord.js";

export const data = new SlashCommandBuilder()
  .setName("server")
  .setDescription("Show information about this Discord server.");

export async function execute(interaction) {
  if (!interaction.guild) {
    await interaction.reply({ content: "This command can only be used in a server.", ephemeral: true });
    return;
  }

  const guild = interaction.guild;
  const owner = await guild.fetchOwner();

  const embed = new EmbedBuilder()
    .setTitle(guild.name)
    .setThumbnail(guild.iconURL({ size: 256 }) ?? undefined)
    .addFields(
      { name: "Server ID", value: guild.id, inline: true },
      { name: "Owner", value: owner.user.tag, inline: true },
      { name: "Members", value: guild.memberCount.toLocaleString(), inline: true },
      { name: "Created", value: `<t:${Math.floor(guild.createdTimestamp / 1000)}:F>`, inline: true },
      { name: "Channels", value: guild.channels.cache.size.toString(), inline: true },
      { name: "Roles", value: guild.roles.cache.size.toString(), inline: true },
    );

  await interaction.reply({ embeds: [embed], ephemeral: true });
}
