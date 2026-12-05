import { ActionRowBuilder, ButtonBuilder, ButtonStyle, parseEmoji, StringSelectMenuBuilder } from "discord.js";
import type { HelpSection } from "./help-embed.js";

export const helpButtonId = "cino:help";
export const helpMenuId = `${helpButtonId}:menu`;
export const helpPageIdPrefix = `${helpButtonId}:page:`;
export const helpCategoriesId = `${helpButtonId}:categories`;
export const helpOverview = "overview";

export function createHelpButton() {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(helpButtonId)
      .setLabel("Help")
      .setStyle(ButtonStyle.Secondary),
  );
}

export function createHelpCategoryMenu(sections: readonly HelpSection[], selected: string | null = helpOverview) {
  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(helpMenuId)
      .setPlaceholder("Choose a command category")
      .addOptions(
        { label: "All categories", value: helpOverview, default: selected === helpOverview },
        ...sections.map(({ id, title, description, emoji }) => ({
          label: title,
          value: id,
          description,
          emoji: parseEmoji(emoji) ?? undefined,
          default: selected === id,
        })),
      ),
  );
}
