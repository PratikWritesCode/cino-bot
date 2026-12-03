import { MessageFlags, SlashCommandBuilder, type ButtonInteraction } from "discord.js";
import type { Command } from "../../discord/command.js";
import type { EconomyServices } from "../economy/index.js";
import { createHelpCategoryButtons, createHelpPagination, helpButtonId, helpCategoriesId, helpPageIdPrefix } from "./help-button.js";
import { createHelpCategoriesEmbed, createHelpEmbed, type HelpSection } from "./help-embed.js";

export type HelpSections = readonly [HelpSection, ...HelpSection[]];

export function createHelpCommand(getSections: (includeEconomy: boolean) => HelpSections): Command<{ economy?: EconomyServices }> {
  return {
    data: new SlashCommandBuilder()
      .setName("help")
      .setDescription("Browse Cino Bot's commands and examples."),
    example: "/help",
    async execute(interaction, { economy }) {
      await interaction.reply(renderHelpCategories(getSections(economy?.guildId === interaction.guildId)));
    },
  };
}

function renderHelpCategories(sections: HelpSections) {
  return {
    embeds: [createHelpCategoriesEmbed(sections)],
    components: [createHelpCategoryButtons(sections.map(({ title }) => title))],
  };
}

function renderHelpPage(sections: HelpSections, requestedPage: number) {
  const page = Math.min(requestedPage, sections.length - 1);
  return {
    embeds: [createHelpEmbed(sections[page] ?? sections[0], page, sections.length)],
    components: [createHelpPagination(page, sections.length)],
  };
}

export async function handleHelpButton(interaction: ButtonInteraction, sections: HelpSections): Promise<void> {
  if (interaction.customId === helpButtonId) {
    await interaction.reply(renderHelpCategories(sections));
    return;
  }
  if (interaction.customId !== helpCategoriesId && !interaction.customId.startsWith(helpPageIdPrefix)) {
    return;
  }
  if (interaction.message.interactionMetadata?.user.id !== interaction.user.id) {
    await interaction.reply({
      content: "Only the person who opened this menu can use its buttons. Run `/help` to open your own.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }
  if (interaction.customId === helpCategoriesId) {
    await interaction.update(renderHelpCategories(sections));
    return;
  }
  const target = interaction.customId.slice(helpPageIdPrefix.length);
  if (/^\d+$/.test(target)) {
    await interaction.update(renderHelpPage(sections, Number(target)));
  }
}
