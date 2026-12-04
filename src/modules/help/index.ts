import { MessageFlags, SlashCommandBuilder, type BaseInteraction, type ButtonInteraction, type StringSelectMenuInteraction } from "discord.js";
import type { Command } from "../../discord/command.js";
import type { CommandServices } from "../../discord/command-registry.js";
import { createHelpCategoryMenu, helpButtonId, helpCategoriesId, helpMenuId, helpOverview, helpPageIdPrefix } from "./help-button.js";
import { createHelpCategoriesEmbed, createHelpEmbed, type HelpSection } from "./help-embed.js";

export type HelpSections = readonly [HelpSection, ...HelpSection[]];

type HelpServices = Pick<CommandServices, "economy" | "streaming">;

export function createHelpCommand(getSections: (services: HelpServices, interaction: BaseInteraction) => Promise<HelpSections>): Command<HelpServices> {
  return {
    data: new SlashCommandBuilder()
      .setName("help")
      .setDescription("Browse Cino Bot's commands and examples."),
    example: "/help",
    async execute(interaction, services) {
      await interaction.reply(renderHelp(await getSections(services, interaction)));
    },
  };
}

function renderHelp(sections: HelpSections, section?: HelpSection) {
  return {
    embeds: [section ? createHelpEmbed(section) : createHelpCategoriesEmbed(sections)],
    components: [createHelpCategoryMenu(sections, section?.id)],
  };
}

export async function handleHelpInteraction(
  interaction: ButtonInteraction | StringSelectMenuInteraction,
  sections: HelpSections,
): Promise<void> {
  if (interaction.isButton() && interaction.customId === helpButtonId) {
    await interaction.reply(renderHelp(sections));
    return;
  }

  const isCategoryMenu = interaction.isStringSelectMenu() && interaction.customId === helpMenuId;
  const isLegacyButton = interaction.isButton()
    && (interaction.customId === helpCategoriesId || interaction.customId.startsWith(helpPageIdPrefix));
  if (!isCategoryMenu && !isLegacyButton) {
    return;
  }
  if (interaction.message.interactionMetadata?.user.id !== interaction.user.id) {
    await interaction.reply({
      content: "Only the person who opened this guide can use its menu. Run `/help` to open your own.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (isCategoryMenu) {
    const selected = interaction.values[0];
    const section = sections.find(({ id }) => id === selected);
    if (!section && selected !== helpOverview) {
      await interaction.reply({ content: "This category is unavailable.", flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.update(renderHelp(sections, section));
    return;
  }

  if (interaction.customId === helpCategoriesId) {
    await interaction.update(renderHelp(sections));
    return;
  }
  const target = interaction.customId.slice(helpPageIdPrefix.length);
  if (/^\d+$/.test(target)) {
    await interaction.update(renderHelp(sections, sections[Math.min(Number(target), sections.length - 1)]));
  }
}
