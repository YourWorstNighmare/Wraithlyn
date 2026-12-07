import { EmbedBuilder, SlashCommandBuilder } from "discord.js";

export const data = new SlashCommandBuilder()
  .setName("help")
  .setDescription("Show Wraithlyn's available commands.");

export async function execute(interaction) {
  const commands = [...interaction.client.commands.values()]
    .sort((a, b) => a.data.name.localeCompare(b.data.name));

  const description = commands.length > 0
    ? commands.map((command) => `**/${command.data.name}** — ${command.data.description}`).join("\n")
    : "No commands are currently loaded.";

  const embed = new EmbedBuilder()
    .setTitle("Wraithlyn Help")
    .setDescription(description)
    .setFooter({ text: `${commands.length} command(s) available` });

  await interaction.reply({ embeds: [embed], ephemeral: true });
}
