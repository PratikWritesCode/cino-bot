import { escapeMarkdown, MessageFlags, type ButtonInteraction, type StringSelectMenuInteraction } from "discord.js";
import { embedMessage } from "../../helpers/create-embed.js";
import { renderTitleReply } from "../entertainment/embeds/title-embed.js";
import type { EntertainmentServices, MediaType } from "../entertainment/services/title-search.js";
import { isWatchlist, watchlistNames, watchlistUnavailable, type Watchlist, type WatchlistServices } from "./watchlist.js";
import { createWatchlistMenu, titleLabel, watchlistPrefix } from "./components.js";
import { renderWatchlist } from "./commands.js";
import { showMatches, watchlistActivity } from "./activity.js";

function titleReference(mediaType: string | undefined, value: string | undefined): { mediaType: MediaType; id: number } | null {
  const id = Number(value);
  return (mediaType === "movie" || mediaType === "tv") && Number.isSafeInteger(id) && id > 0
    ? { mediaType, id }
    : null;
}

function listLabels(lists: Watchlist[]) {
  return lists.map(list => `**${watchlistNames[list]}**`).join(" and ");
}

function selectedTitle(interaction: StringSelectMenuInteraction) {
  const [mediaType, id] = interaction.values[0]?.split(":") ?? [];
  return titleReference(mediaType, id);
}

export async function handleWatchlistInteraction(
  interaction: ButtonInteraction | StringSelectMenuInteraction,
  { watchlistStore, getTitleSummary, getTitleDetails, findLetterboxdUrl }: WatchlistServices & Pick<EntertainmentServices, "findLetterboxdUrl">,
): Promise<void> {
  const [action, listOrType, pageOrType, id, matchPage] = interaction.customId.slice(watchlistPrefix.length).split(":");
  const fromActivity = action === "details" && interaction.isButton();
  const visibility = fromActivity || interaction.message.flags.has(MessageFlags.Ephemeral)
    ? { flags: MessageFlags.Ephemeral as const } : {};
  if (!watchlistStore) {
    await interaction.reply({ ...embedMessage("⚠️ Watchlists unavailable", watchlistUnavailable), ...visibility });
    return;
  }

  if (action === "matches" && interaction.isButton()) {
    const title = titleReference(listOrType, pageOrType);
    const page = Number(matchPage);
    if (!title || !id || !/^\d{17,20}$/.test(id) || !Number.isSafeInteger(page) || page < 0) {
      await interaction.reply({ content: "This title is unavailable.", flags: MessageFlags.Ephemeral });
      return;
    }
    await showMatches(interaction, watchlistStore, title, id, page);
    return;
  }
  if (action === "open" && interaction.isButton()) {
    const title = titleReference(listOrType, pageOrType);
    if (!title) {
      await interaction.reply({ ...embedMessage("⚠️ Title unavailable", "Try opening the movie or TV show again."), ...visibility });
      return;
    }
    await interaction.deferReply(visibility);
    const existing = await watchlistStore.memberships(interaction.user.id, title.mediaType, title.id);
    const name = interaction.message.embeds[0]?.title;
    const label = name ? `**${name}**` : "this title";
    const notice = existing.length ? `\n\nAlready in your ${listLabels(existing)}.` : "";
    await interaction.editReply({
      ...embedMessage("📌 Save to a list", `Choose a list for ${label}.${notice}`),
      components: [createWatchlistMenu(title.mediaType, title.id, existing)],
      allowedMentions: { parse: [] },
    });
    return;
  }

  if (!fromActivity && interaction.message.interactionMetadata?.user.id !== interaction.user.id) {
    await interaction.reply({
      ...embedMessage("🔒 List controls", "Only the person who opened this menu can use its controls."),
      flags: MessageFlags.Ephemeral,
    });
    return;
  }

  if (fromActivity || (action === "view" && interaction.isStringSelectMenu())) {
    const reference = interaction.isButton() ? titleReference(listOrType, pageOrType) : selectedTitle(interaction);
    if (!reference) {
      await interaction.reply({ ...embedMessage("⚠️ Title unavailable", "Choose another title from the list."), ...visibility });
      return;
    }

    await interaction.deferReply(visibility);
    const title = await getTitleDetails(reference.mediaType, reference.id);
    if (!title) {
      await interaction.editReply(embedMessage("⚠️ Title unavailable", "TMDB no longer lists this title."));
      return;
    }
    await interaction.editReply(await renderTitleReply(interaction, reference.mediaType, title, findLetterboxdUrl, true));
    return;
  }

  if (!isWatchlist(listOrType)) {
    await interaction.reply(embedMessage("⚠️ List unavailable", "Open a watchlist again to refresh its controls."));
    return;
  }
  const list = listOrType;
  const viewerId = interaction.user.id;

  if (action === "page" && interaction.isButton()) {
    const page = Number(pageOrType);
    const userId = id ?? viewerId;
    if (!Number.isSafeInteger(page) || page < 0 || !/^\d{1,20}$/.test(userId)) {
      await interaction.reply(embedMessage("⚠️ Page unavailable", "Open the watchlist again to refresh its pages."));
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
      await interaction.reply({ ...embedMessage("🔒 Remove title", "You can only remove titles from your own lists."), flags: MessageFlags.Ephemeral });
      return;
    }

    await interaction.deferUpdate();
    const removed = await watchlistStore.remove(viewerId, list, reference.mediaType, reference.id);
    const notice = removed ? "✅ Title removed" : "ℹ️ Title already removed";
    await interaction.editReply(await renderWatchlist(watchlistStore, viewerId, list, page, viewerId, notice));
    return;
  }

  let reference = null;
  if (action === "save" && interaction.isButton()) {
    reference = titleReference(pageOrType, id);
  } else if (action === "pick" && interaction.isStringSelectMenu()) {
    reference = selectedTitle(interaction);
  }
  if (!reference) {
    await interaction.reply(embedMessage("⚠️ Title unavailable", "Try searching for the movie or TV show again."));
    return;
  }

  await interaction.deferUpdate();
  const title = await getTitleSummary(reference.mediaType, reference.id);
  const previous = await watchlistStore.save(viewerId, list, title);
  const label = `**${escapeMarkdown(titleLabel(title)).slice(0, 200)}**`;
  if (previous.includes(list)) {
    await interaction.editReply({
      ...embedMessage("ℹ️ Already saved", `${label} is already in your ${listLabels(previous)}.`),
      content: null, components: [], allowedMentions: { parse: [] },
    });
    return;
  }
  const activity = interaction.guild
    ? await watchlistActivity(interaction.guild, watchlistStore, interaction.user, list, title)
    : undefined;
  const from = previous.find(item => item !== "favourites");
  const saved = from && list !== "favourites"
    ? `Moved ${label} from **${watchlistNames[from]}** to **${watchlistNames[list]}**.`
    : `Saved ${label} to <@${viewerId}>'s **${watchlistNames[list]}**.`;
  const retained = previous.filter(item => item === "favourites" || list === "favourites");
  const notice = retained.length ? `Already in your ${listLabels(retained)}.` : undefined;
  await interaction.editReply({
    ...embedMessage("✅ Title saved", [saved, notice, activity?.note].filter(Boolean).join("\n\n")),
    content: null,
    components: activity?.components ?? [],
    allowedMentions: { parse: [] },
  });
}
