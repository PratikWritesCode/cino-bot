import { ActionRowBuilder, ButtonBuilder, ButtonStyle, escapeMarkdown, type InteractionEditReplyOptions } from "discord.js";
import { createEmbed } from "../../../helpers/create-embed.js";
import type { MediaType, TitleResult, WatchOptions } from "../services/title-search.js";

function formatWatchOptions(watch: WatchOptions | null): string {
  if (!watch) {
    return "Watch listings unavailable.";
  }

  const categories = [
    { label: "Subscription", names: watch.subscription },
    { label: "Free / with ads", names: watch.free },
    { label: "Rent", names: watch.rent },
    { label: "Buy", names: watch.buy },
  ];
  const rows = categories.filter(({ names }) => names.length).map(({ label, names }) => {
    const visible = names.slice(0, 4).map((name) => escapeMarkdown(name).slice(0, 45));
    const remaining = names.length - visible.length;
    return `**${label}** · ${visible.join(", ")}${remaining ? ` +${remaining} more` : ""}`;
  });
  return rows.join("\n") || "No providers listed for this region.";
}

function createTitleEmbed(mediaType: MediaType, result: TitleResult, regionName: string) {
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
    embed.addFields({ name: `Where to watch · ${regionName}`, value: formatWatchOptions(details.watch) });
  }

  if (result.posterUrl) {
    embed.setThumbnail(result.posterUrl);
  }
  return embed;
}

export function createTitleReply(mediaType: MediaType, result: TitleResult, regionName: string): InteractionEditReplyOptions {
  const buttons: ButtonBuilder[] = [];
  if (result.details?.trailerUrl) {
    buttons.push(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Watch Trailer").setURL(result.details.trailerUrl));
  }
  if (result.details?.watch?.url) {
    buttons.push(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel("Where to Watch").setURL(result.details.watch.url));
  }
  return {
    embeds: [createTitleEmbed(mediaType, result, regionName)],
    components: buttons.length ? [new ActionRowBuilder<ButtonBuilder>().addComponents(buttons)] : [],
    allowedMentions: { parse: [] },
  };
}
