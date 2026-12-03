import { escapeMarkdown, MessageFlags, type ButtonInteraction, type StringSelectMenuInteraction } from "discord.js";
import { renderTitleReply } from "../entertainment/embeds/title-embed.js";
import type { EntertainmentServices, MediaType } from "../entertainment/services/title-search.js";
import { isWatchlist, watchlistNames, watchlistUnavailable, type WatchlistServices } from "./watchlist.js";
import { createWatchlistMenu, titleLabel, watchlistPrefix } from "./components.js";
import { renderWatchlist } from "./commands.js";

function titleReference(mediaType: string | undefined, value: string | undefined): { mediaType: MediaType; id: number } | null {
  const id = Number(value);
  return (mediaType === "movie" || mediaType === "tv") && Number.isSafeInteger(id) && id > 0
    ? { mediaType, id }
    : null;
}

function selectedTitle(interaction: StringSelectMenuInteraction) {
  const [mediaType, id] = interaction.values[0]?.split(":") ?? [];
  return titleReference(mediaType, id);
}

export async function handleWatchlistInteraction(
  interaction: ButtonInteraction | StringSelectMenuInteraction,
  { watchlistStore, getTitleSummary, getTitleDetails, findLetterboxdUrl }: WatchlistServices & Pick<EntertainmentServices, "findLetterboxdUrl">,
): Promise<void> {
  if (!watchlistStore) {
    await interaction.reply(watchlistUnavailable);
    return;
  }

  const [action, listOrType, pageOrType, id] = interaction.customId.slice(watchlistPrefix.length).split(":");
  if (action === "open" && interaction.isButton()) {
    const title = titleReference(listOrType, pageOrType);
    if (!title) {
      await interaction.reply("This title is unavailable.");
      return;
    }
    const name = interaction.message.embeds[0]?.title;
    await interaction.reply({
      content: name ? `Choose a list for **${name}**.` : "Choose a list for this title.",
      components: [createWatchlistMenu(title.mediaType, title.id)],
      allowedMentions: { parse: [] },
    });
    return;
  }

  if (interaction.message.interactionMetadata?.user.id !== interaction.user.id) {
    await interaction.reply({
      content: "Only the person who opened this menu can use its controls.",
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (action === "view" && interaction.isStringSelectMenu()) {
    const reference = selectedTitle(interaction);
    if (!reference) {
      await interaction.reply("This title is unavailable.");
      return;
    }

    await interaction.deferReply();
    const title = await getTitleDetails(reference.mediaType, reference.id);
    if (!title) {
      await interaction.editReply("This title is no longer available on TMDB.");
      return;
    }
    await interaction.editReply(await renderTitleReply(interaction, reference.mediaType, title, findLetterboxdUrl, true));
    return;
  }

  if (!isWatchlist(listOrType)) {
    await interaction.reply("This list is unavailable.");
    return;
  }
  const list = listOrType;
  const viewerId = interaction.user.id;

  if (action === "page" && interaction.isButton()) {
    const page = Number(pageOrType);
    const userId = id ?? viewerId;
    if (!Number.isSafeInteger(page) || page < 0 || !/^\d{1,20}$/.test(userId)) {
      await interaction.reply("This page is unavailable.");
      return;
    }
    await interaction.deferUpdate();
    await interaction.editReply(await renderWatchlist(watchlistStore, userId, list, page, viewerId));
    return;
  }

  if (action === "remove" && interaction.isStringSelectMenu()) {
    const reference = selectedTitle(interaction);
    const page = Number(pageOrType);
    if (id !== viewerId || !reference || !Number.isSafeInteger(page) || page < 0) {
      await interaction.reply({ content: "You can only remove titles from your own lists.", flags: MessageFlags.Ephemeral });
      return;
    }

    await interaction.deferUpdate();
    const removed = await watchlistStore.remove(viewerId, list, reference.mediaType, reference.id);
    const view = await renderWatchlist(watchlistStore, viewerId, list, page, viewerId);
    await interaction.editReply({
      ...view,
      content: removed
        ? `Removed the title from **${watchlistNames[list]}**.`
        : `This title is no longer in **${watchlistNames[list]}**.`,
    });
    return;
  }

  let reference = null;
  if (action === "save" && interaction.isButton()) {
    reference = titleReference(pageOrType, id);
  } else if (action === "pick" && interaction.isStringSelectMenu()) {
    reference = selectedTitle(interaction);
  }
  if (!reference) {
    await interaction.reply("This title is unavailable.");
    return;
  }

  await interaction.deferUpdate();
  const title = await getTitleSummary(reference.mediaType, reference.id);
  await watchlistStore.save(viewerId, list, title);
  await interaction.editReply({
    content: `Saved **${escapeMarkdown(titleLabel(title)).slice(0, 200)}** to <@${viewerId}>'s **${watchlistNames[list]}**.`,
    components: [],
    allowedMentions: { parse: [] },
  });
}
