import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from "discord.js";

export const helpButtonId = "cino:help";
export const helpPageIdPrefix = `${helpButtonId}:page:`;
export const helpCategoriesId = `${helpButtonId}:categories`;

export function createHelpButton() {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(helpButtonId)
      .setLabel("Help")
      .setStyle(ButtonStyle.Secondary),
  );
}

export function createHelpCategoryButtons(titles: readonly string[]) {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    titles.map((title, page) => new ButtonBuilder()
      .setCustomId(`${helpPageIdPrefix}${page}`)
      .setLabel(title)
      .setStyle(ButtonStyle.Primary)),
  );
}

export function createHelpPagination(page: number, total: number) {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`${helpPageIdPrefix}${page - 1}`)
      .setLabel("Previous")
      .setEmoji("◀️")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page === 0),
    new ButtonBuilder()
      .setCustomId(helpCategoriesId)
      .setLabel("Categories")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`${helpPageIdPrefix}${page + 1}`)
      .setLabel("Next")
      .setEmoji("▶️")
      .setStyle(ButtonStyle.Primary)
      .setDisabled(page === total - 1),
  );
}
