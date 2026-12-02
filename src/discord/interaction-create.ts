import type { Interaction } from "discord.js";
import { economyCommands } from "../modules/economy/index.js";
import { handleHelpButton } from "../modules/help/index.js";
import { commandsByName, getHelpSections, type CommandServices } from "./command-registry.js";

export async function handleInteraction(
  interaction: Interaction,
  services: CommandServices,
): Promise<void> {
  if (!interaction.isButton() && !interaction.isChatInputCommand()) {
    return;
  }

  try {
    const economy = services.economy?.guildId === interaction.guildId ? services.economy : undefined;
    if (interaction.isButton()) {
      await handleHelpButton(interaction, getHelpSections(Boolean(economy)));
      return;
    }

    const command = commandsByName.get(interaction.commandName);
    if (command) {
      await command.execute(interaction, services);
      return;
    }

    if (economy) {
      const economyCommand = economyCommands.find(({ data }) => data.name === interaction.commandName);
      if (economyCommand) {
        await economyCommand.execute(interaction, economy);
        return;
      }
    }

    await interaction.reply("This command is currently unavailable.");
  } catch (error) {
    console.error("Interaction failed.", error instanceof Error ? error.message : "");

    const content = "Cino Bot couldn't complete that request. Try again in a moment.";
    if (interaction.replied) {
      await interaction.followUp({ content });
    } else if (interaction.deferred) {
      await interaction.editReply({ content });
    } else {
      await interaction.reply({ content });
    }
  }
}
