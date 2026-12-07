import { EmbedBuilder, SlashCommandBuilder } from "discord.js";

export const data = new SlashCommandBuilder()
  .setName("user")
  .setDescription("Show information about a Discord user.")
  .addUserOption((option) =>
    option.setName("member").setDescription("The user to inspect.").setRequired(false),
  );

export async function execute(interaction) {
  const user = interaction.options.getUser("member") ?? interaction.user;
  const member = interaction.guild
    ? await interaction.guild.members.fetch(user.id).catch(() => null)
    : null;

  const fields = [
    { name: "User ID", value: user.id, inline: true },
    { name: "Account created", value: `<t:${Math.floor(user.createdTimestamp / 1000)}:F>`, inline: true },
  ];

  if (member) {
    fields.push(
      { name: "Joined server", value: member.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:F>` : "Unknown", inline: true },
      { name: "Highest role", value: member.roles.highest.toString(), inline: true },
    );
  }

  const embed = new EmbedBuilder()
    .setTitle(user.tag)
    .setThumbnail(user.displayAvatarURL({ size: 256 }))
    .addFields(fields);

  await interaction.reply({ embeds: [embed], ephemeral: true });
}
