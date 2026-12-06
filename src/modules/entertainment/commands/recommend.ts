import { randomInt, randomUUID } from "node:crypto";
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, escapeMarkdown, MessageFlags, SlashCommandBuilder, StringSelectMenuBuilder, type AutocompleteInteraction, type ButtonInteraction, type ChatInputCommandInteraction, type StringSelectMenuInteraction } from "discord.js";
import type { Command } from "../../../discord/command.js";
import { createEmbed, embedMessage } from "../../../helpers/create-embed.js";
import { titleLabel } from "../../watchlist/components.js";
import type { WatchlistServices } from "../../watchlist/watchlist.js";
import { renderTitleReply } from "../embeds/title-embed.js";
import { genreMatches, parseRecommendationFilters, recommendationGenres } from "../services/recommendation-filters.js";
import type { EntertainmentServices, MediaType, TitleSummary } from "../services/title-search.js";

export const recommendationPrefix = "cino:recommend:";

type RecommendationServices = Pick<EntertainmentServices, "getRecommendationCandidates" | "findLetterboxdUrl">
  & Pick<WatchlistServices, "getTitleDetails" | "watchlistStore">;

interface RecommendationSession {
  ownerId: string;
  mediaType: MediaType;
  titles: TitleSummary[];
  filterSummary: string | null;
  expiresAt: number;
}

const sessions = new Map<string, RecommendationSession>();
const sessionDuration = 15 * 60 * 1000;
const sessionLimit = 500;
const recommendationLimit = 15;
const titlesPerPage = 5;

function recommendationMediaType(interaction: Pick<ChatInputCommandInteraction, "options"> | Pick<AutocompleteInteraction, "options">): MediaType {
  return interaction.options.getString("type") === "tv" ? "tv" : "movie";
}

export async function autocompleteRecommendationGenre(interaction: AutocompleteInteraction): Promise<void> {
  const query = interaction.options.getFocused().trim().toLowerCase();
  const genres = recommendationGenres[recommendationMediaType(interaction)];
  await interaction.respond(genres
    .filter((genre) => genre.name.toLowerCase().includes(query) || genreMatches(genre, query))
    .sort((left, right) => left.name.localeCompare(right.name))
    .map(({ name }) => ({ name, value: name.toLowerCase() })));
}

function renderRecommendationPage(key: string, session: RecommendationSession, page: number) {
  const pageCount = Math.ceil(session.titles.length / titlesPerPage);
  const offset = page * titlesPerPage;
  const entries = session.titles.slice(offset, offset + titlesPerPage).map((title, index) => ({
    number: offset + index + 1,
    label: titleLabel(title),
    id: title.id,
  }));
  const isMovie = session.mediaType === "movie";
  const rows = entries.map(({ number, label }) => `**${number}.** ${escapeMarkdown(label.slice(0, 160))}`).join("\n");
  const embed = createEmbed(isMovie ? "🎬 Movie recommendations" : "📺 TV show recommendations")
    .setDescription(session.filterSummary ? `🔎 ${session.filterSummary}\n\n${rows}` : rows)
    .setFooter({ text: `Page ${page + 1} of ${pageCount} • ${session.titles.length} ${session.titles.length === 1 ? "title" : "titles"}` });

  const picker = new StringSelectMenuBuilder()
    .setCustomId(`${recommendationPrefix}${key}`)
    .setPlaceholder(isMovie ? "Choose a movie" : "Choose a TV show")
    .addOptions(entries.map(({ number, label, id }) => ({ label: `${number}. ${label}`.slice(0, 100), value: id.toString() })));
  const components: (ActionRowBuilder<StringSelectMenuBuilder> | ActionRowBuilder<ButtonBuilder>)[] = [
    new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(picker),
  ];
  if (pageCount > 1) {
    const prefix = `${recommendationPrefix}${key}:`;
    components.push(new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId(`${prefix}${Math.max(0, page - 1)}`)
        .setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(page === 0),
      new ButtonBuilder().setCustomId(`${prefix}${page + 1}`)
        .setLabel("Next").setStyle(ButtonStyle.Secondary).setDisabled(page + 1 === pageCount),
    ));
  }
  return { content: null, embeds: [embed], components, allowedMentions: { parse: [] } };
}

export const recommendCommand: Command<RecommendationServices> = {
  data: new SlashCommandBuilder()
    .setName("recommend")
    .setDescription("Pick a movie or TV show to watch")
    .addStringOption((option) => option.setName("type")
      .setDescription("Recommend a movie (default) or a TV show")
      .addChoices({ name: "Movie", value: "movie" }, { name: "TV show", value: "tv" }))
    .addStringOption((option) => option.setName("genre")
      .setDescription("Choose a genre for the selected type").setAutocomplete(true).setMaxLength(40))
    .addStringOption((option) => option.setName("taste")
      .setDescription("Describe your taste, e.g. Korean mystery under two hours, no horror").setMaxLength(250)),
  example: "/recommend",
  help: {
    instructions: [
      "Run with no options for random movies. Choose `type:tv` for TV shows and `genre` to narrow the list.",
      "Use `taste` for genres, original language, runtime limits, and genre exclusions like `no horror`. Describe the qualities you want, such as `sci-fi thriller`.",
      "Browse up to 15 titles, five per page. Use the dropdown for details. Film Cord skips your Watched titles when watchlists are enabled.",
    ],
    examples: ["/recommend type:tv genre:mystery", "/recommend taste:English action under two hours", "/recommend taste:sci-fi thriller"],
  },
  async execute(interaction, services) {
    const mediaType = recommendationMediaType(interaction);
    const genre = interaction.options.getString("genre")?.trim().toLowerCase() ?? "";
    const taste = interaction.options.getString("taste")?.trim() ?? "";
    const parsed = parseRecommendationFilters(mediaType, genre, taste);
    if (parsed.error !== undefined) {
      await interaction.reply({ ...embedMessage("⚠️ Check your filters", parsed.error), flags: MessageFlags.Ephemeral });
      return;
    }

    await interaction.deferReply();
    const candidates = await services.getRecommendationCandidates(mediaType, parsed.filters);
    const ownerId = interaction.user.id;
    const watched = services.watchlistStore && candidates.length
      ? new Set(await services.watchlistStore.watchedIds(ownerId, mediaType, candidates.map(({ id }) => id)))
      : new Set<number>();
    const remaining = candidates.filter(({ id }) => !watched.has(id));
    const titles: TitleSummary[] = [];
    while (titles.length < recommendationLimit && remaining.length) {
      const [title] = remaining.splice(randomInt(remaining.length), 1);
      if (title) titles.push(title);
    }
    if (!titles.length) {
      await interaction.editReply(embedMessage("🔎 No recommendations found", "Try again or broaden your filters."));
      return;
    }

    const key = randomUUID();
    const now = Date.now();
    for (const [id, saved] of sessions) {
      if (saved.expiresAt <= now) sessions.delete(id);
    }
    if (sessions.size >= sessionLimit) {
      const oldest = sessions.keys().next().value;
      if (oldest !== undefined) sessions.delete(oldest);
    }
    const filterSummary = parsed.matched.length ? `Using these filters: ${parsed.matched.join(", ")}.` : null;
    const session = { ownerId, mediaType, titles, filterSummary, expiresAt: now + sessionDuration };
    sessions.set(key, session);
    try {
      await interaction.editReply(renderRecommendationPage(key, session, 0));
    } catch (error) {
      sessions.delete(key);
      throw error;
    }
  },
};

export async function handleRecommendationInteraction(
  interaction: ButtonInteraction | StringSelectMenuInteraction,
  { getTitleDetails, findLetterboxdUrl, watchlistStore }: RecommendationServices,
): Promise<void> {
  const [key = "", pageValue] = interaction.customId.slice(recommendationPrefix.length).split(":");
  const session = sessions.get(key);
  if (!session || session.expiresAt <= Date.now()) {
    sessions.delete(key);
    await interaction.reply({ ...embedMessage("⌛ Recommendations expired", "Run `/recommend` for a new list."), flags: MessageFlags.Ephemeral });
    return;
  }

  if (interaction.isButton()) {
    if (session.ownerId !== interaction.user.id) {
      await interaction.reply({ ...embedMessage("🔒 List controls", "Only the person who requested this list can turn its pages."), flags: MessageFlags.Ephemeral });
      return;
    }
    const page = Number(pageValue);
    if (!Number.isInteger(page) || page < 0 || page * titlesPerPage >= session.titles.length) {
      await interaction.reply({ ...embedMessage("⚠️ Page unavailable", "Run `/recommend` for a new list."), flags: MessageFlags.Ephemeral });
      return;
    }
    await interaction.update(renderRecommendationPage(key, session, page));
    return;
  }

  const selected = session.titles.find(({ id }) => id.toString() === interaction.values[0]);
  if (!selected) {
    await interaction.reply({ ...embedMessage("⚠️ Title unavailable", "Choose another recommendation."), flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply();
  const title = await getTitleDetails(selected.mediaType, selected.id);
  if (!title) {
    await interaction.editReply(embedMessage("⚠️ Title unavailable", "TMDB no longer lists this title."));
    return;
  }
  await interaction.editReply(await renderTitleReply(interaction, selected.mediaType, title, findLetterboxdUrl, Boolean(watchlistStore)));
}
