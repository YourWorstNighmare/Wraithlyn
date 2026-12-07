export async function routeCommand(interaction, commands, logger) {
  if (!interaction.isChatInputCommand()) return;

  const command = commands.get(interaction.commandName);
  if (!command) {
    await interaction.reply({
      content: "That command is not available right now.",
      ephemeral: true,
    });
    return;
  }

  try {
    await command.execute(interaction);
  } catch (error) {
    logger.error("Command execution failed.", {
      command: interaction.commandName,
      error: error instanceof Error ? error.message : String(error),
    });

    const response = {
      content: "Wraithlyn couldn't complete that command. Please try again later.",
      ephemeral: true,
    };

    if (interaction.deferred || interaction.replied) {
      await interaction.followUp(response).catch(() => {});
    } else {
      await interaction.reply(response).catch(() => {});
    }
  }
}
