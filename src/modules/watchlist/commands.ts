import { escapeMarkdown, SlashCommandBuilder, time, TimestampStyles, type InteractionEditReplyOptions } from "discord.js";
import type { Command } from "../../discord/command.js";
import { createEmbed, embedMessage } from "../../helpers/create-embed.js";
import type { TitleSummary } from "../entertainment/services/title-search.js";
import { createTitlePicker, createWatchlistPagination, titleLabel } from "./components.js";
import { watchlistNames, watchlists, watchlistUnavailable, type Watchlist, type WatchlistServices, type WatchlistStore } from "./watchlist.js";

const titlesPerPage = 10;

function imdbWatchlistUrl(title: TitleSummary): string {
  if (title.imdbId && /^tt\d{7,}$/.test(title.imdbId)) {
    return `https://www.imdb.com/title/${title.imdbId}/`;
  }

  const url = new URL("https://www.imdb.com/find/");
  let query = "";
  // Long URL-encoded titles must still fit on a ten-title Discord page.
  for (const character of title.name) {
    const nextQuery = query + character;
    if (new URLSearchParams({ q: nextQuery }).toString().length > 145) break;
    query = nextQuery;
  }
  url.search = new URLSearchParams({ q: query, s: "tt" }).toString();
  return url.href;
}

export async function renderWatchlist(
  store: WatchlistStore,
  userId: string,
  list: Watchlist,
  requestedPage: number,
  viewerId: string,
  notice?: string,
): Promise<InteractionEditReplyOptions> {
  const titleCount = await store.count(userId, list);
  const pageCount = Math.max(1, Math.ceil(titleCount / titlesPerPage));
  const page = Math.min(requestedPage, pageCount - 1);
  const offset = page * titlesPerPage;
  const titles = await store.list(userId, list, offset, titlesPerPage);
  if (page > 0 && titles.length === 0) {
    return renderWatchlist(store, userId, list, 0, viewerId, notice);
  }
  const rows = titles.map((title, index) => {
    const label = escapeMarkdown(titleLabel(title).slice(0, 130))
      .replaceAll("[", "\\[")
      .replaceAll("]", "\\]")
      .slice(0, 150)
      .replace(/\\+$/, "");
    const type = title.mediaType === "movie" ? "Movie" : "TV show";
    const row = `**${offset + index + 1}.** [${label}](${imdbWatchlistUrl(title)}) · ${type}`;
    if (list !== "watched") return row;

    const date = title.watchedAt ? time(title.watchedAt, TimestampStyles.LongDate) : "Date unavailable";
    return `${row} · ${date}`;
  });
  const entries = rows.join("\n") || "This list is empty.";
  const components = titles.length ? [createTitlePicker("view", "View title details", titles)] : [];
  if (titles.length && userId === viewerId) {
    components.push(createTitlePicker(`remove:${list}:${page}:${viewerId}`, "Remove a title", titles));
  }
  return {
    content: null,
    embeds: [createEmbed(`📋 ${watchlistNames[list]}`)
      .setDescription(`<@${userId}>\n\n${entries}`)
      .setFooter({ text: [notice, `Page ${page + 1} of ${pageCount}`].filter(Boolean).join(" · ") })],
    components: [
      ...components,
      ...(pageCount > 1 ? [createWatchlistPagination(list, userId, page, page + 1 < pageCount)] : []),
    ],
    allowedMentions: { parse: [] },
  };
}

export const watchlistCommands: readonly Command<WatchlistServices>[] = watchlists.map((list) => ({
  data: new SlashCommandBuilder()
    .setName(list)
    .setDescription(`View a ${watchlistNames[list].toLowerCase()} list or add a title to yours.`)
    .addStringOption((option) => option
      .setName("add")
      .setDescription("Search for a movie or TV show to add.")
      .setMaxLength(200))
    .addUserOption((option) => option
      .setName("user")
      .setDescription("Whose list to view. Defaults to you.")),
  example: `/${list} add:Arrival`,
  async execute(interaction, { watchlistStore, searchCandidates }) {
    if (!watchlistStore) {
      await interaction.reply(embedMessage("⚠️ Watchlists unavailable", watchlistUnavailable));
      return;
    }

    const query = interaction.options.getString("add")?.trim();
    const target = interaction.options.getUser("user");
    if (query && target) {
      await interaction.reply(embedMessage("📋 Choose an action", "Use `user` to view a list, or `add` to save a title to your own list."));
      return;
    }

    await interaction.deferReply();
    if (!query) {
      const userId = target?.id ?? interaction.user.id;
      await interaction.editReply(await renderWatchlist(watchlistStore, userId, list, 0, interaction.user.id));
      return;
    }

    const candidates = await searchCandidates(query);
    if (!candidates.length) {
      await interaction.editReply(embedMessage("🔎 No matching titles", "Try a different movie or TV show title."));
      return;
    }

    await interaction.editReply({
      ...embedMessage("🎬 Choose a title", `Select the title to add to **${watchlistNames[list]}**.`),
      components: [createTitlePicker(`pick:${list}`, "Choose the movie or TV show", candidates)],
    });
  },
}));
