import { SlashCommandBuilder } from "discord.js";
import type { Command } from "../../../discord/command.js";
import { createHelpButton } from "../../help/help-button.js";

export const pingCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("ping")
    .setDescription("Check if Cino Bot is online."),
  example: "/ping",
  async execute(interaction) {
    await interaction.reply({
      content: "Pong!",
      components: [createHelpButton()],
    });
  },
};
