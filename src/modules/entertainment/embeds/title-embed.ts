import { ActionRowBuilder, ButtonBuilder, ButtonStyle, escapeMarkdown, type ChatInputCommandInteraction, type InteractionEditReplyOptions } from "discord.js";
import { createEmbed } from "../../../helpers/create-embed.js";
import { createWatchlistButton } from "../../watchlist/components.js";
import { defaultWatchRegion, type LetterboxdLookup, type MediaType, type TitleResult } from "../services/title-search.js";
import { createWatchField } from "./watch-providers.js";

function createTitleEmbed(
  mediaType: MediaType,
  result: TitleResult,
  regionName: string,
  findEmoji: (name: string) => string | undefined,
) {
  const name = escapeMarkdown(result.name);
  const title = result.year ? `${name} (${result.year})` : name;
  const embed = createEmbed(title.slice(0, 256))
    .setURL(result.detailsUrl)
    .setDescription(result.overview.trim().slice(0, 2000) || "No overview available.")
    .addFields({
      name: "TMDB rating",
      value: result.rating === null ? "Unrated" : `${result.rating.toFixed(1)} / 10`,
      inline: true,
    });

  const details = result.details;
  const isMovie = mediaType === "movie";
  const footer = isMovie ? "Movie" : "TV show";
  embed.setFooter({ text: details?.watch ? `${footer} · Watch data by JustWatch` : footer });

  if (details) {
    const metadata = isMovie
      ? [{ name: "Runtime", value: details.runtimeMinutes === null ? null : `${details.runtimeMinutes} min` }]
      : [
        { name: "Seasons", value: details.seasons?.toString() },
        { name: "Episodes", value: details.episodes?.toString() },
        { name: "Status", value: details.status },
      ];
    for (const { name, value } of [{ name: isMovie ? "Released" : "First aired", value: details.date }, ...metadata]) {
      if (value) embed.addFields({ name, value: escapeMarkdown(value).slice(0, 500), inline: true });
    }

    const credits = isMovie ? { name: "Director", names: details.directors } : { name: "Created by", names: details.creators };
    for (const { name, names } of [{ name: "Genres", names: details.genres }, credits, { name: "Cast", names: details.cast }]) {
      if (names.length) embed.addFields({ name, value: names.map((entry) => escapeMarkdown(entry)).join(", ").slice(0, 500) });
    }
    embed.addFields(createWatchField(details.watch, regionName, findEmoji));
  }

  const links: string[] = [];
  if (result.imdbId) {
    const emoji = findEmoji("fc_imdb");
    links.push(`${emoji ? `${emoji} ` : ""}[IMDb](https://www.imdb.com/title/${result.imdbId}/)`);
  }
  if (result.letterboxdUrl) {
    const emoji = findEmoji("fc_letterboxd");
    links.push(`${emoji ? `${emoji} ` : ""}[Letterboxd](${result.letterboxdUrl})`);
  }
  if (links.length) {
    embed.addFields({ name: "External links", value: links.join(" · ") });
  }

  if (result.posterUrl) {
    embed.setThumbnail(result.posterUrl);
  }
  return embed;
}

export function createTitleReply(
  mediaType: MediaType,
  result: TitleResult,
  regionName: string,
  findEmoji: (name: string) => string | undefined,
  watchlistEnabled = false,
): InteractionEditReplyOptions {
  const buttons: ButtonBuilder[] = [];
  if (result.details?.trailerUrl) {
    buttons.push(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Watch Trailer").setURL(result.details.trailerUrl));
  }
  if (watchlistEnabled) {
    buttons.push(createWatchlistButton(mediaType, result.id));
  }
  return {
    embeds: [createTitleEmbed(mediaType, result, regionName, findEmoji)],
    components: buttons.length ? [new ActionRowBuilder<ButtonBuilder>().addComponents(buttons)] : [],
    allowedMentions: { parse: [] },
  };
}

export async function renderTitleReply(
  interaction: Pick<ChatInputCommandInteraction, "client" | "guild">,
  mediaType: MediaType,
  result: TitleResult,
  findLetterboxdUrl: LetterboxdLookup | undefined,
  watchlistEnabled: boolean,
): Promise<InteractionEditReplyOptions> {
  const letterboxdUrl = await findLetterboxdUrl?.(mediaType, result.id, result.imdbId);
  const applicationEmojis = interaction.client.application.emojis.cache;
  const guildEmojis = interaction.guild?.emojis.cache;
  return createTitleReply(mediaType, { ...result, letterboxdUrl }, defaultWatchRegion.name, (name) => {
    const emoji = applicationEmojis.find((emoji) => emoji.name === name)
      ?? guildEmojis?.find((emoji) => emoji.name === name && emoji.available !== false);
    return emoji?.toString();
  }, watchlistEnabled);
}
