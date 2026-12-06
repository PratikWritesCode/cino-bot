import { ActionRowBuilder, ButtonBuilder, ButtonStyle, escapeMarkdown, MessageFlags, SlashCommandBuilder, StringSelectMenuBuilder, type ButtonInteraction, type StringSelectMenuInteraction } from "discord.js";
import type { Command } from "../../../discord/command.js";
import { createEmbed, embedMessage } from "../../../helpers/create-embed.js";
import { titleLabel } from "../../watchlist/components.js";
import type { WatchlistServices } from "../../watchlist/watchlist.js";
import { renderTitleReply } from "../embeds/title-embed.js";
import type { EntertainmentServices, MediaType, TitleSummary, TrendingPeriod } from "../services/title-search.js";

export const trendingPrefix = "cino:trending:";

const chartNames = { movie: "Movies", tv: "TV shows" } as const;
const titlesPerPage = 10;

function renderTrendingPage(mediaType: MediaType, period: TrendingPeriod, titles: TitleSummary[], requestedPage: number) {
  const pageCount = Math.max(1, Math.ceil(titles.length / titlesPerPage));
  const page = Math.min(requestedPage, pageCount - 1);
  const offset = page * titlesPerPage;
  const entries = titles.slice(offset, offset + titlesPerPage).map((title, index) => ({
    rank: offset + index + 1,
    name: titleLabel(title),
    id: title.id,
  }));
  const label = chartNames[mediaType];
  const timeWindow = period === "day" ? "today" : "this week";
  const embed = createEmbed(`📈 ${label} trending on TMDB ${timeWindow}`)
    .setDescription(entries.map(({ rank, name }) => `${rank}. ${escapeMarkdown(name.slice(0, 160))}`).join("\n") || "No trending titles found.");
  const components = [];

  if (entries.length) {
    components.push(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`${trendingPrefix}${mediaType}`)
        .setPlaceholder(mediaType === "movie" ? "Choose a movie" : "Choose a TV show")
        .addOptions(entries.map(({ rank, name, id }) => ({ label: `${rank}. ${name}`.slice(0, 100), value: id.toString() }))),
    ));
  }

  if (pageCount > 1) {
    embed.setFooter({ text: `Page ${page + 1} of ${pageCount}` });
    const pagePrefix = `${trendingPrefix}${mediaType}:${period}:`;
    components.push(new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`${pagePrefix}${Math.max(0, page - 1)}`)
        .setLabel("Previous")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(page === 0),
      new ButtonBuilder()
        .setCustomId(`${pagePrefix}${page + 1}`)
        .setLabel("Next")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(page + 1 === pageCount),
    ));
  }

  return { content: null, embeds: [embed], components, allowedMentions: { parse: [] } };
}

export const trendingCommand: Command<Pick<EntertainmentServices, "getTrendingTitles">> = {
  data: new SlashCommandBuilder()
    .setName("trending")
    .setDescription("Browse the top 20 trending movies or TV shows")
    .addStringOption((option) => option
      .setName("type")
      .setDescription("Which chart to show (default: movies)")
      .addChoices({ name: "Movies", value: "movies" }, { name: "TV shows", value: "tv" }))
    .addStringOption((option) => option
      .setName("period")
      .setDescription("Which time window to show (default: this week)")
      .addChoices({ name: "Today", value: "today" }, { name: "This week", value: "week" })),
  example: "/trending",
  help: {
    instructions: [
      "Defaults to this week’s movies. Choose `type:tv` for TV shows or `period:today` for daily rankings.",
      "Browse up to 20 titles, 10 per page. Use the dropdown to open a title’s details.",
    ],
    examples: ["/trending type:tv period:today"],
  },
  async execute(interaction, { getTrendingTitles }) {
    const mediaType = interaction.options.getString("type") === "tv" ? "tv" : "movie";
    const period = interaction.options.getString("period") === "today" ? "day" : "week";

    await interaction.deferReply();
    await interaction.editReply(renderTrendingPage(mediaType, period, await getTrendingTitles(mediaType, period), 0));
  },
};

export async function handleTrendingPage(
  interaction: ButtonInteraction,
  { getTrendingTitles }: Pick<EntertainmentServices, "getTrendingTitles">,
): Promise<void> {
  const [mediaType, period, pageValue] = interaction.customId.slice(trendingPrefix.length).split(":");
  const page = Number(pageValue);
  if ((mediaType !== "movie" && mediaType !== "tv") || (period !== "day" && period !== "week")
    || !Number.isSafeInteger(page) || page < 0) {
    await interaction.reply({ ...embedMessage("⚠️ Chart page unavailable", "Run `/trending` to open the chart again."), flags: MessageFlags.Ephemeral });
    return;
  }
  if (interaction.message.interactionMetadata?.user.id !== interaction.user.id) {
    await interaction.reply({ ...embedMessage("🔒 Chart controls", "Only the person who opened this chart can turn its pages. Run `/trending` to browse."), flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.deferUpdate();
  await interaction.editReply(renderTrendingPage(mediaType, period, await getTrendingTitles(mediaType, period), page));
}

export async function handleTrendingPicker(
  interaction: StringSelectMenuInteraction,
  { getTitleDetails, watchlistStore, findLetterboxdUrl }: Pick<WatchlistServices, "getTitleDetails" | "watchlistStore">
    & Pick<EntertainmentServices, "findLetterboxdUrl">,
): Promise<void> {
  const mediaType = interaction.customId.slice(trendingPrefix.length);
  const id = Number(interaction.values[0]);
  if ((mediaType !== "movie" && mediaType !== "tv") || !Number.isSafeInteger(id) || id < 1) {
    await interaction.reply(embedMessage("⚠️ Title unavailable", "Choose another title from the chart."));
    return;
  }

  await interaction.deferReply();
  const title = await getTitleDetails(mediaType, id);
  if (!title) {
    await interaction.editReply(embedMessage("⚠️ Title unavailable", "TMDB no longer lists this title."));
    return;
  }
  await interaction.editReply(await renderTitleReply(interaction, mediaType, title, findLetterboxdUrl, Boolean(watchlistStore)));
}
